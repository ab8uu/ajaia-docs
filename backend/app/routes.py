"""HTTP API."""

import html
import re
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.access import CurrentUser, SessionDep, load_document
from app.config import MAX_UPLOAD_BYTES, SEED_USERS
from app.content import UnsupportedFileError, html_to_markdown, import_file, sanitize_html
from app.history import record_version
from app.models import Document, DocumentShare, DocumentStar, DocumentVersion, ShareRole, User, utcnow
from app.rate_limit import client_key, login_limiter
from app.schemas import (
    DocumentCreate,
    DocumentDetail,
    DocumentLists,
    DocumentSummary,
    DocumentUpdate,
    LoginRequest,
    LoginResponse,
    MeOut,
    PasswordChange,
    Preferences,
    ProfileUpdate,
    RegisterRequest,
    RestoreRequest,
    ShareCreate,
    ShareOut,
    UserOut,
    VersionDetail,
    VersionSummary,
)
from app.security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api")


def _user_out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, name=user.name)


def _utc(value: datetime) -> datetime:
    """SQLite drops time zones on read; times are always stored in UTC, so restore it.
    Without this the browser would read the time as local time and be off by hours."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


_TAG_RE = re.compile(r"<[^>]+>")
_BLOCK_END_RE = re.compile(r"</(p|h[1-3]|li|blockquote|pre)>")


def _snippet(content: str, title: str = "", limit: int = 160) -> str:
    """Plain-text preview of the document body for the list view (without a repeated title)."""
    text = html.unescape(_TAG_RE.sub("", _BLOCK_END_RE.sub(" ", content)))
    text = " ".join(text.split())
    if title and text.lower().startswith(title.lower()):
        text = text[len(title) :].lstrip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _summary(document: Document, access: str, starred: bool = False) -> DocumentSummary:
    return DocumentSummary(
        id=document.id,
        title=document.title,
        owner=_user_out(document.owner),
        access=access,
        updated_at=_utc(document.updated_at),
        last_edited_by=_user_out(document.last_edited_by) if document.last_edited_by else None,
        starred=starred,
        snippet=_snippet(document.content, document.title),
    )


def _is_starred(session: Session, document: Document, user: User) -> bool:
    return (
        session.scalar(
            select(DocumentStar.id).where(DocumentStar.document_id == document.id, DocumentStar.user_id == user.id)
        )
        is not None
    )


def _detail(document: Document, access: str, starred: bool = False) -> DocumentDetail:
    return DocumentDetail(
        **_summary(document, access, starred).model_dump(), content=document.content, version=document.version
    )


def _version_summary(version: DocumentVersion) -> VersionSummary:
    return VersionSummary(
        id=version.id,
        title=version.title,
        author=_user_out(version.author) if version.author else None,
        reason=version.reason,
        created_at=_utc(version.created_at),
        updated_at=_utc(version.updated_at),
    )


# --- Auth -----------------------------------------------------------------

DEMO_EMAILS = {email for email, _ in SEED_USERS}


def _me_out(user: User) -> MeOut:
    try:
        preferences = Preferences.model_validate_json(user.preferences or "{}")
    except ValueError:  # stored settings from an older version: fall back to defaults
        preferences = Preferences()
    return MeOut(**_user_out(user).model_dump(), preferences=preferences, is_demo=user.email in DEMO_EMAILS)


@router.post("/auth/login", response_model=LoginResponse)
def login(body: LoginRequest, request: Request, session: SessionDep) -> LoginResponse:
    key = client_key(request)
    login_limiter.check(key)
    user = session.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        login_limiter.record_failure(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password.")
    return LoginResponse(token=create_token(user.id), user=_me_out(user))


@router.post("/auth/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, request: Request, session: SessionDep) -> LoginResponse:
    """Create an account and sign in. Shares the sign-in rate limit to slow down abuse."""
    key = client_key(request)
    login_limiter.check(key)
    if session.scalar(select(User.id).where(User.email == body.email)) is not None:
        login_limiter.record_failure(key)
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists. Sign in instead.")
    user = User(email=body.email, name=body.name, password_hash=hash_password(body.password))
    session.add(user)
    session.commit()
    return LoginResponse(token=create_token(user.id), user=_me_out(user))


@router.get("/auth/me", response_model=MeOut)
def me(user: CurrentUser) -> MeOut:
    return _me_out(user)


@router.patch("/auth/me", response_model=MeOut)
def update_me(body: ProfileUpdate, user: CurrentUser, session: SessionDep) -> MeOut:
    if body.name is not None:
        user.name = body.name
    if body.preferences is not None:
        user.preferences = body.preferences.model_dump_json()
    session.commit()
    return _me_out(user)


@router.post("/auth/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(body: PasswordChange, request: Request, user: CurrentUser, session: SessionDep) -> Response:
    if user.email in DEMO_EMAILS:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Demo accounts keep the shared password so every reviewer can sign in. "
            "Create your own account to try this.",
        )
    key = client_key(request)
    login_limiter.check(key)
    if not verify_password(body.current_password, user.password_hash):
        login_limiter.record_failure(key)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your current password is incorrect.")
    if body.current_password == body.new_password:
        raise HTTPException(422, "Choose a password different from your current one.")
    user.password_hash = hash_password(body.new_password)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/users", response_model=list[UserOut])
def list_users(user: CurrentUser, session: SessionDep) -> list[UserOut]:
    """Suggestions for the share box: the demo accounts plus people you already work with.

    Never every account: that would let anyone list all users' emails. Sharing
    still works with any registered email typed in full.
    """
    my_docs = select(Document.id).where(Document.owner_id == user.id)
    shared_with_me = select(DocumentShare.document_id).where(DocumentShare.user_id == user.id)
    collaborators = (
        select(DocumentShare.user_id)
        .where(DocumentShare.document_id.in_(my_docs))
        .union(select(Document.owner_id).where(Document.id.in_(shared_with_me)))
    )
    users = session.scalars(
        select(User)
        .where(User.id != user.id, (User.email.in_(DEMO_EMAILS)) | (User.id.in_(collaborators)))
        .order_by(User.name)
    )
    return [_user_out(u) for u in users]


# --- Documents ------------------------------------------------------------


@router.get("/documents", response_model=DocumentLists)
def list_documents(user: CurrentUser, session: SessionDep) -> DocumentLists:
    # selectinload: fetch all owners and editors in one query each, not one per document.
    people = (selectinload(Document.owner), selectinload(Document.last_edited_by))
    starred = set(session.scalars(select(DocumentStar.document_id).where(DocumentStar.user_id == user.id)))
    owned = session.scalars(
        select(Document).options(*people).where(Document.owner_id == user.id).order_by(Document.updated_at.desc())
    )
    shared = session.execute(
        select(Document, DocumentShare.role)
        .options(*people)
        .join(DocumentShare, DocumentShare.document_id == Document.id)
        .where(DocumentShare.user_id == user.id)
        .order_by(Document.updated_at.desc())
    )
    return DocumentLists(
        owned=[_summary(d, "owner", d.id in starred) for d in owned],
        shared=[_summary(d, role.value, d.id in starred) for d, role in shared],
    )


@router.post("/documents", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
def create_document(body: DocumentCreate, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    content = sanitize_html(body.content) if body.content else ""
    document = Document(owner_id=user.id, title=body.title, content=content or "<p></p>", last_edited_by_id=user.id)
    session.add(document)
    session.flush()
    record_version(session, document, user, reason="created")
    session.commit()
    return _detail(document, "owner")


@router.post("/documents/import", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
async def import_document(
    user: CurrentUser, session: SessionDep, file: Annotated[UploadFile, File()]
) -> DocumentDetail:
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "File is larger than 2 MB.")
    try:
        title, content = import_file(file.filename or "", data)
    except UnsupportedFileError as exc:
        raise HTTPException(422, str(exc)) from exc
    document = Document(owner_id=user.id, title=title, content=content, last_edited_by_id=user.id)
    session.add(document)
    session.flush()
    record_version(session, document, user, reason="imported")
    session.commit()
    return _detail(document, "owner")


@router.get("/documents/{document_id}", response_model=DocumentDetail)
def get_document(document_id: int, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    document, level = load_document(session, document_id, user)
    return _detail(document, level, _is_starred(session, document, user))


@router.patch("/documents/{document_id}", response_model=DocumentDetail)
def update_document(document_id: int, body: DocumentUpdate, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    document, level = load_document(session, document_id, user, need="edit")
    if body.base_version is not None and body.base_version != document.version:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This document was changed by someone else. Reload to see the latest version.",
        )
    if body.title is not None:
        document.title = body.title
    if body.content is not None:
        document.content = sanitize_html(body.content)
    document.version += 1
    document.updated_at = utcnow()
    document.last_edited_by_id = user.id
    session.flush()
    session.refresh(document, ["last_edited_by"])
    record_version(session, document, user)
    session.commit()
    return _detail(document, level, _is_starred(session, document, user))


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: int, user: CurrentUser, session: SessionDep) -> Response:
    document, _ = load_document(session, document_id, user, need="own")
    session.delete(document)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/documents/{document_id}/duplicate", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
def duplicate_document(document_id: int, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    """Make a private copy that the current user owns. Works for any document they can read."""
    source, _ = load_document(session, document_id, user)
    title = f"Copy of {source.title}"[:200]
    copy = Document(owner_id=user.id, title=title, content=source.content, last_edited_by_id=user.id)
    session.add(copy)
    session.flush()
    record_version(session, copy, user, reason="copied")
    session.commit()
    return _detail(copy, "owner")


# --- Stars ----------------------------------------------------------------


@router.put("/documents/{document_id}/star", status_code=status.HTTP_204_NO_CONTENT)
def star_document(document_id: int, user: CurrentUser, session: SessionDep) -> Response:
    """Pin a document to the top of your own list. Idempotent."""
    document, _ = load_document(session, document_id, user)
    if not _is_starred(session, document, user):
        session.add(DocumentStar(document_id=document.id, user_id=user.id))
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/documents/{document_id}/star", status_code=status.HTTP_204_NO_CONTENT)
def unstar_document(document_id: int, user: CurrentUser, session: SessionDep) -> Response:
    document, _ = load_document(session, document_id, user)
    star = session.scalar(
        select(DocumentStar).where(DocumentStar.document_id == document.id, DocumentStar.user_id == user.id)
    )
    if star is not None:
        session.delete(star)
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Version history ------------------------------------------------------


@router.get("/documents/{document_id}/versions", response_model=list[VersionSummary])
def list_versions(document_id: int, user: CurrentUser, session: SessionDep) -> list[VersionSummary]:
    """Newest first. Needs edit access, as in most editors: viewers see the current version only."""
    document, _ = load_document(session, document_id, user, need="edit")
    versions = session.scalars(
        select(DocumentVersion)
        .options(selectinload(DocumentVersion.author))
        .where(DocumentVersion.document_id == document.id)
        .order_by(DocumentVersion.id.desc())
    )
    return [_version_summary(v) for v in versions]


def _load_version(session: Session, document: Document, version_id: int) -> DocumentVersion:
    version = session.get(DocumentVersion, version_id)
    if version is None or version.document_id != document.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Version not found.")
    return version


@router.get("/documents/{document_id}/versions/{version_id}", response_model=VersionDetail)
def get_version(document_id: int, version_id: int, user: CurrentUser, session: SessionDep) -> VersionDetail:
    document, _ = load_document(session, document_id, user, need="edit")
    version = _load_version(session, document, version_id)
    return VersionDetail(**_version_summary(version).model_dump(), content=version.content)


@router.post("/documents/{document_id}/versions/{version_id}/restore", response_model=DocumentDetail)
def restore_version(
    document_id: int, version_id: int, body: RestoreRequest, user: CurrentUser, session: SessionDep
) -> DocumentDetail:
    """Make an old version the current one. History is kept: the restore is a new entry."""
    document, level = load_document(session, document_id, user, need="edit")
    if body.base_version is not None and body.base_version != document.version:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This document was changed by someone else. Reload to see the latest version.",
        )
    version = _load_version(session, document, version_id)
    document.title, document.content = version.title, version.content
    document.version += 1
    document.updated_at = utcnow()
    document.last_edited_by_id = user.id
    session.flush()
    session.refresh(document, ["last_edited_by"])
    record_version(session, document, user, reason="restored")
    session.commit()
    return _detail(document, level, _is_starred(session, document, user))


@router.get("/documents/{document_id}/export.md")
def export_markdown(document_id: int, user: CurrentUser, session: SessionDep) -> Response:
    document, _ = load_document(session, document_id, user)
    safe_name = "".join(c for c in document.title if c.isalnum() or c in " -_").strip() or "document"
    return Response(
        html_to_markdown(document.content),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.md"'},
    )


# --- Sharing --------------------------------------------------------------


@router.get("/documents/{document_id}/shares", response_model=list[ShareOut])
def list_shares(document_id: int, user: CurrentUser, session: SessionDep) -> list[ShareOut]:
    document, _ = load_document(session, document_id, user)
    return [ShareOut(user=_user_out(s.user), role=s.role.value) for s in document.shares]


@router.put("/documents/{document_id}/shares", response_model=ShareOut)
def share_document(document_id: int, body: ShareCreate, user: CurrentUser, session: SessionDep) -> ShareOut:
    """Grant access, or change the role of an existing grant."""
    document, _ = load_document(session, document_id, user, need="own")
    target = session.scalar(select(User).where(User.email == body.email.lower()))
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No user with email {body.email}.")
    if target.id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You already own this document.")
    share = session.scalar(
        select(DocumentShare).where(DocumentShare.document_id == document.id, DocumentShare.user_id == target.id)
    )
    if share is None:
        share = DocumentShare(document_id=document.id, user_id=target.id, role=ShareRole(body.role))
        session.add(share)
    else:
        share.role = ShareRole(body.role)
    session.commit()
    return ShareOut(user=_user_out(target), role=share.role.value)


@router.delete("/documents/{document_id}/shares/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def unshare_document(document_id: int, user_id: int, user: CurrentUser, session: SessionDep) -> Response:
    document, _ = load_document(session, document_id, user, need="own")
    share = session.scalar(
        select(DocumentShare).where(DocumentShare.document_id == document.id, DocumentShare.user_id == user_id)
    )
    if share is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This person does not have access.")
    session.delete(share)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

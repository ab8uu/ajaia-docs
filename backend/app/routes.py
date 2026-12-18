"""HTTP API."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.access import CurrentUser, SessionDep, load_document
from app.config import MAX_UPLOAD_BYTES
from app.content import UnsupportedFileError, html_to_markdown, import_file, sanitize_html
from app.models import Document, DocumentShare, ShareRole, User, utcnow
from app.rate_limit import client_key, login_limiter
from app.schemas import (
    DocumentCreate,
    DocumentDetail,
    DocumentLists,
    DocumentSummary,
    DocumentUpdate,
    LoginRequest,
    LoginResponse,
    ShareCreate,
    ShareOut,
    UserOut,
)
from app.security import create_token, verify_password

router = APIRouter(prefix="/api")


def _user_out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, name=user.name)


def _utc(value: datetime) -> datetime:
    """SQLite drops time zones on read; times are always stored in UTC, so restore it.
    Without this the browser would read the time as local time and be off by hours."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _summary(document: Document, access: str) -> DocumentSummary:
    return DocumentSummary(
        id=document.id,
        title=document.title,
        owner=_user_out(document.owner),
        access=access,
        updated_at=_utc(document.updated_at),
    )


def _detail(document: Document, access: str) -> DocumentDetail:
    return DocumentDetail(**_summary(document, access).model_dump(), content=document.content, version=document.version)


# --- Auth -----------------------------------------------------------------


@router.post("/auth/login", response_model=LoginResponse)
def login(body: LoginRequest, request: Request, session: SessionDep) -> LoginResponse:
    key = client_key(request)
    login_limiter.check(key)
    user = session.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        login_limiter.record_failure(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password.")
    return LoginResponse(token=create_token(user.id), user=_user_out(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return _user_out(user)


@router.get("/users", response_model=list[UserOut])
def list_users(user: CurrentUser, session: SessionDep) -> list[UserOut]:
    """People you can share with (everyone except yourself)."""
    users = session.scalars(select(User).where(User.id != user.id).order_by(User.name))
    return [_user_out(u) for u in users]


# --- Documents ------------------------------------------------------------


@router.get("/documents", response_model=DocumentLists)
def list_documents(user: CurrentUser, session: SessionDep) -> DocumentLists:
    # selectinload: fetch all owners in one query instead of one per document.
    owned = session.scalars(
        select(Document)
        .options(selectinload(Document.owner))
        .where(Document.owner_id == user.id)
        .order_by(Document.updated_at.desc())
    )
    shared = session.execute(
        select(Document, DocumentShare.role)
        .options(selectinload(Document.owner))
        .join(DocumentShare, DocumentShare.document_id == Document.id)
        .where(DocumentShare.user_id == user.id)
        .order_by(Document.updated_at.desc())
    )
    return DocumentLists(
        owned=[_summary(d, "owner") for d in owned],
        shared=[_summary(d, role.value) for d, role in shared],
    )


@router.post("/documents", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
def create_document(body: DocumentCreate, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    document = Document(owner_id=user.id, title=body.title, content="<p></p>")
    session.add(document)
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
    document = Document(owner_id=user.id, title=title, content=content)
    session.add(document)
    session.commit()
    return _detail(document, "owner")


@router.get("/documents/{document_id}", response_model=DocumentDetail)
def get_document(document_id: int, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    document, level = load_document(session, document_id, user)
    return _detail(document, level)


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
    session.commit()
    return _detail(document, level)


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
    copy = Document(owner_id=user.id, title=title, content=source.content)
    session.add(copy)
    session.commit()
    return _detail(copy, "owner")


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

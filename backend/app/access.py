"""Authentication dependency and the document access rules.

All permission decisions live here so they are easy to read, test and change:

    owner   read, edit, rename, delete, manage sharing
    editor  read, edit, rename
    viewer  read only
    anyone else: 404 (we do not reveal that the document exists)
"""

from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import Document, DocumentShare, User
from app.security import read_token

SessionDep = Annotated[Session, Depends(get_session)]


def get_current_user(session: SessionDep, authorization: Annotated[str | None, Header()] = None) -> User:
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Please sign in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not authorization or not authorization.lower().startswith("bearer "):
        raise unauthorized
    user_id = read_token(authorization[7:].strip())
    user = session.get(User, user_id) if user_id is not None else None
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def access_level(session: Session, document: Document, user: User) -> str | None:
    if document.owner_id == user.id:
        return "owner"
    share = session.scalar(
        select(DocumentShare).where(DocumentShare.document_id == document.id, DocumentShare.user_id == user.id)
    )
    return share.role.value if share else None


def load_document(session: Session, document_id: int, user: User, need: str = "read") -> tuple[Document, str]:
    """Fetch a document the user may access at the required level.

    `need` is one of "read", "edit" or "own".
    """
    document = session.get(Document, document_id)
    level = access_level(session, document, user) if document else None
    if document is None or level is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found.")
    if need == "edit" and level == "viewer":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You have view-only access to this document.")
    if need == "own" and level != "owner":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the owner can do this.")
    return document, level

"""Request and response shapes for the API."""

import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field, field_validator

from app.config import MAX_CONTENT_BYTES, MAX_TITLE_LENGTH

Access = Literal["owner", "editor", "viewer"]

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _check_email(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 254 or not _EMAIL_RE.match(value):
        raise ValueError("Enter a valid email address.")
    return value


Email = Annotated[str, AfterValidator(_check_email)]


class LoginRequest(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=200)


class UserOut(BaseModel):
    id: int
    email: str
    name: str


class LoginResponse(BaseModel):
    token: str
    user: UserOut


def _clean_title(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Title cannot be empty.")
    if len(value) > MAX_TITLE_LENGTH:
        raise ValueError(f"Title must be at most {MAX_TITLE_LENGTH} characters.")
    return value


class DocumentCreate(BaseModel):
    title: str = "Untitled document"

    @field_validator("title")
    @classmethod
    def check_title(cls, value: str) -> str:
        return _clean_title(value)


class DocumentUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    # The version the client last saw; omit to skip the conflict check.
    base_version: int | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, value: str | None) -> str | None:
        return None if value is None else _clean_title(value)

    @field_validator("content")
    @classmethod
    def check_content(cls, value: str | None) -> str | None:
        if value is not None and len(value.encode()) > MAX_CONTENT_BYTES:
            raise ValueError("Document is too large (limit 1 MB).")
        return value


class DocumentSummary(BaseModel):
    id: int
    title: str
    owner: UserOut
    access: Access
    updated_at: datetime


class DocumentDetail(DocumentSummary):
    content: str
    version: int


class DocumentLists(BaseModel):
    owned: list[DocumentSummary]
    shared: list[DocumentSummary]


class ShareCreate(BaseModel):
    email: Email
    role: Literal["viewer", "editor"] = "viewer"


class ShareOut(BaseModel):
    user: UserOut
    role: Literal["viewer", "editor"]

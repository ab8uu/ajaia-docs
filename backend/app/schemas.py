"""Request and response shapes for the API."""

import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field, field_validator, model_validator

from app.config import MAX_CONTENT_BYTES, MAX_TITLE_LENGTH
from app.passwords import password_problem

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


class Preferences(BaseModel):
    """Personal editor settings, stored per account so they follow the user between devices."""

    font: Literal["sans", "serif"] = "sans"
    width: Literal["normal", "wide"] = "normal"
    spellcheck: bool = True


class MeOut(UserOut):
    """The signed-in user: their own details plus private settings."""

    preferences: Preferences
    # Demo accounts are shared by every reviewer, so their password cannot be changed.
    is_demo: bool


class LoginResponse(BaseModel):
    token: str
    user: MeOut


def _clean_name(value: str) -> str:
    value = " ".join(value.split())
    if not value:
        raise ValueError("Name cannot be empty.")
    if len(value) > 100:
        raise ValueError("Name must be at most 100 characters.")
    return value


def _check_new_password(value: str) -> str:
    problem = password_problem(value)
    if problem:
        raise ValueError(problem)
    return value


class RegisterRequest(BaseModel):
    name: str
    email: Email
    password: str = Field(max_length=200)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str) -> str:
        return _clean_name(value)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _check_new_password(value)

    @model_validator(mode="after")
    def check_strength(self) -> "RegisterRequest":
        problem = password_problem(self.password, self.name, self.email)
        if problem:
            raise ValueError(problem)
        return self


class ProfileUpdate(BaseModel):
    name: str | None = None
    preferences: Preferences | None = None

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str | None) -> str | None:
        return None if value is None else _clean_name(value)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: str = Field(max_length=200)

    @field_validator("new_password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _check_new_password(value)


def _clean_title(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Title cannot be empty.")
    if len(value) > MAX_TITLE_LENGTH:
        raise ValueError(f"Title must be at most {MAX_TITLE_LENGTH} characters.")
    return value


def _check_size(value: str | None) -> str | None:
    if value is not None and len(value.encode()) > MAX_CONTENT_BYTES:
        raise ValueError("Document is too large (limit 1 MB).")
    return value


class DocumentCreate(BaseModel):
    title: str = "Untitled document"
    # Optional starting content, e.g. from a template. Sanitised like every save.
    content: str | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, value: str) -> str:
        return _clean_title(value)

    @field_validator("content")
    @classmethod
    def check_content(cls, value: str | None) -> str | None:
        return _check_size(value)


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
        return _check_size(value)


class DocumentSummary(BaseModel):
    id: int
    title: str
    owner: UserOut
    access: Access
    updated_at: datetime
    last_edited_by: UserOut | None = None
    starred: bool = False
    # Plain-text start of the document, for previews in the list.
    snippet: str = ""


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


class VersionSummary(BaseModel):
    id: int
    title: str
    author: UserOut | None
    reason: str
    created_at: datetime
    updated_at: datetime


class VersionDetail(VersionSummary):
    content: str


class RestoreRequest(BaseModel):
    base_version: int | None = None

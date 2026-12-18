"""Create tables and seed demo users plus a welcome document (idempotent)."""

from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

from app.config import DEMO_PASSWORD, SEED_USERS
from app.db import Base
from app.history import record_version
from app.models import Document, DocumentShare, ShareRole, User
from app.security import hash_password

WELCOME_HTML = (
    "<h1>Welcome to Ajaia Docs</h1>"
    "<p>This document is owned by <strong>Alice</strong> and shared with "
    "<em>Bob</em> as an editor and <u>Carol</u> as a viewer.</p>"
    "<h2>Try it</h2>"
    "<ul><li>Format text with the toolbar</li>"
    "<li>Import a .txt, .md or .docx file</li>"
    "<li>Share a document and sign in as another user</li></ul>"
    "<h2>Checklist</h2>"
    '<ul data-type="taskList">'
    '<li data-type="taskItem" data-checked="true"><p>Open this document</p></li>'
    '<li data-type="taskItem" data-checked="false"><p>Open <mark>Version history</mark> from the clock button</p></li>'
    '<li data-type="taskItem" data-checked="false"><p>Star a document to pin it to the top of your list</p></li>'
    "</ul>"
)


def _upgrade(engine) -> None:
    """Small in-place schema upgrades for databases created by earlier versions.

    `create_all` adds new tables but never new columns. With one column to add, a
    migration tool would be overkill; Alembic is the next step if the schema grows.
    """
    user_columns = {c["name"] for c in inspect(engine).get_columns("users")}
    if "preferences" not in user_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE users ADD COLUMN preferences TEXT NOT NULL DEFAULT '{}'"))
    columns = {c["name"] for c in inspect(engine).get_columns("documents")}
    if "last_edited_by_id" not in columns:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "ALTER TABLE documents ADD COLUMN last_edited_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL"
                )
            )


def init_db(engine) -> None:
    Base.metadata.create_all(engine)
    _upgrade(engine)
    with Session(engine) as session:
        if session.scalar(select(User).limit(1)) is not None:
            return
        users = [User(email=email, name=name, password_hash=hash_password(DEMO_PASSWORD)) for email, name in SEED_USERS]
        session.add_all(users)
        session.flush()
        alice, bob, carol = users
        welcome = Document(
            owner_id=alice.id, title="Welcome to Ajaia Docs", content=WELCOME_HTML, last_edited_by_id=alice.id
        )
        session.add(welcome)
        session.flush()
        record_version(session, welcome, alice, reason="created")
        session.add_all(
            [
                DocumentShare(document_id=welcome.id, user_id=bob.id, role=ShareRole.editor),
                DocumentShare(document_id=welcome.id, user_id=carol.id, role=ShareRole.viewer),
            ]
        )
        session.commit()

"""Create tables and seed demo users plus a welcome document (idempotent)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import DEMO_PASSWORD, SEED_USERS
from app.db import Base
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
)


def init_db(engine) -> None:
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        if session.scalar(select(User).limit(1)) is not None:
            return
        users = [User(email=email, name=name, password_hash=hash_password(DEMO_PASSWORD)) for email, name in SEED_USERS]
        session.add_all(users)
        session.flush()
        alice, bob, carol = users
        welcome = Document(owner_id=alice.id, title="Welcome to Ajaia Docs", content=WELCOME_HTML)
        session.add(welcome)
        session.flush()
        session.add_all(
            [
                DocumentShare(document_id=welcome.id, user_id=bob.id, role=ShareRole.editor),
                DocumentShare(document_id=welcome.id, user_id=carol.id, role=ShareRole.viewer),
            ]
        )
        session.commit()

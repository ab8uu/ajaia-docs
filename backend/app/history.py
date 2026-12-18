"""Version history: when to take a snapshot, and how many to keep."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Document, DocumentVersion, User, utcnow

# Saves by the same person within this window update one snapshot.
GROUP_WINDOW = timedelta(minutes=10)
# Oldest snapshots beyond this are removed, so history cannot grow without limit.
MAX_VERSIONS = 50


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def record_version(session: Session, document: Document, author: User | None, reason: str = "edit") -> None:
    """Snapshot the document's current state. Call after changing it, before commit."""
    now = utcnow()
    latest = session.scalar(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document.id)
        .order_by(DocumentVersion.id.desc())
        .limit(1)
    )
    author_id = author.id if author else None
    if (
        reason == "edit"
        and latest is not None
        and latest.reason == "edit"
        and latest.author_id == author_id
        and now - _aware(latest.updated_at) < GROUP_WINDOW
    ):
        latest.title, latest.content, latest.updated_at = document.title, document.content, now
        return
    session.add(
        DocumentVersion(
            document_id=document.id,
            author_id=author_id,
            title=document.title,
            content=document.content,
            reason=reason,
            created_at=now,
            updated_at=now,
        )
    )
    session.flush()
    old_ids = session.scalars(
        select(DocumentVersion.id)
        .where(DocumentVersion.document_id == document.id)
        .order_by(DocumentVersion.id.desc())
        .offset(MAX_VERSIONS)
    ).all()
    for old in old_ids:
        session.delete(session.get(DocumentVersion, old))

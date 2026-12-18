"""Version history, stars, templates, "last edited by" and rich formatting."""

from datetime import timedelta

from sqlalchemy import create_engine, inspect, text

from app import history
from app.content import html_to_markdown, sanitize_html
from app.db import SessionLocal
from app.models import DocumentVersion
from app.seed import init_db


def _share(client, headers, doc_id, email, role):
    response = client.put(f"/api/documents/{doc_id}/shares", json={"email": email, "role": role}, headers=headers)
    assert response.status_code == 200, response.text


def _save(client, headers, doc_id, **changes):
    current = client.get(f"/api/documents/{doc_id}", headers=headers).json()
    response = client.patch(
        f"/api/documents/{doc_id}", json={**changes, "base_version": current["version"]}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_create_from_template_content_is_sanitised(client, login):
    alice = login("alice")
    doc = client.post(
        "/api/documents",
        json={"title": "Meeting notes", "content": "<h1>Agenda</h1><script>alert(1)</script><p>Item</p>"},
        headers=alice,
    ).json()
    assert doc["title"] == "Meeting notes"
    assert doc["content"] == "<h1>Agenda</h1><p>Item</p>"


def test_quick_autosaves_are_grouped_into_one_version(client, login):
    alice = login("alice")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    for text_ in ("a", "ab", "abc"):
        _save(client, alice, doc["id"], content=f"<p>{text_}</p>")
    versions = client.get(f"/api/documents/{doc['id']}/versions", headers=alice).json()
    # One "created" entry, then all three quick saves merged into one "edit" entry.
    assert [v["reason"] for v in versions] == ["edit", "created"]
    latest = client.get(f"/api/documents/{doc['id']}/versions/{versions[0]['id']}", headers=alice).json()
    assert latest["content"] == "<p>abc</p>"
    assert latest["author"]["email"] == "alice@ajaia.test"


def test_a_different_editor_or_a_later_session_starts_a_new_version(client, login, monkeypatch):
    alice, bob = login("alice"), login("bob")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    _share(client, alice, doc["id"], "bob@ajaia.test", "editor")
    _save(client, alice, doc["id"], content="<p>Alice</p>")
    _save(client, bob, doc["id"], content="<p>Bob</p>")
    monkeypatch.setattr(history, "GROUP_WINDOW", timedelta(0))
    _save(client, bob, doc["id"], content="<p>Bob again</p>")
    versions = client.get(f"/api/documents/{doc['id']}/versions", headers=alice).json()
    assert [v["author"]["name"] for v in versions] == ["Bob Martin", "Bob Martin", "Alice Khan", "Alice Khan"]


def test_restore_brings_back_old_content_and_keeps_history(client, login):
    alice = login("alice")
    doc = client.post("/api/documents", json={"title": "Plan"}, headers=alice).json()
    created = client.get(f"/api/documents/{doc['id']}/versions", headers=alice).json()[0]
    after_edit = _save(client, alice, doc["id"], title="Plan v2", content="<p>Rewritten</p>")

    restored = client.post(
        f"/api/documents/{doc['id']}/versions/{created['id']}/restore",
        json={"base_version": after_edit["version"]},
        headers=alice,
    )
    assert restored.status_code == 200
    assert restored.json()["title"] == "Plan"
    assert restored.json()["content"] == "<p></p>"
    assert restored.json()["version"] == after_edit["version"] + 1
    reasons = [v["reason"] for v in client.get(f"/api/documents/{doc['id']}/versions", headers=alice).json()]
    assert reasons == ["restored", "edit", "created"]

    stale = client.post(
        f"/api/documents/{doc['id']}/versions/{created['id']}/restore",
        json={"base_version": after_edit["version"]},
        headers=alice,
    )
    assert stale.status_code == 409


def test_history_needs_edit_access_and_versions_belong_to_their_document(client, login):
    alice, carol, bob = login("alice"), login("carol"), login("bob")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    _share(client, alice, doc["id"], "carol@ajaia.test", "viewer")
    assert client.get(f"/api/documents/{doc['id']}/versions", headers=carol).status_code == 403
    assert client.get(f"/api/documents/{doc['id']}/versions", headers=bob).status_code == 404

    other = client.post("/api/documents", json={}, headers=alice).json()
    other_version = client.get(f"/api/documents/{other['id']}/versions", headers=alice).json()[0]
    response = client.get(f"/api/documents/{doc['id']}/versions/{other_version['id']}", headers=alice)
    assert response.status_code == 404


def test_history_is_capped(client, login, monkeypatch):
    monkeypatch.setattr(history, "GROUP_WINDOW", timedelta(0))
    monkeypatch.setattr(history, "MAX_VERSIONS", 3)
    alice = login("alice")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    for i in range(5):
        _save(client, alice, doc["id"], content=f"<p>{i}</p>")
    versions = client.get(f"/api/documents/{doc['id']}/versions", headers=alice).json()
    assert len(versions) == 3
    newest = client.get(f"/api/documents/{doc['id']}/versions/{versions[0]['id']}", headers=alice).json()
    assert newest["content"] == "<p>4</p>"


def test_deleting_a_document_deletes_its_history_and_stars(client, login):
    alice = login("alice")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    client.put(f"/api/documents/{doc['id']}/star", headers=alice)
    assert client.delete(f"/api/documents/{doc['id']}", headers=alice).status_code == 204
    with SessionLocal() as session:
        assert session.query(DocumentVersion).filter_by(document_id=doc["id"]).count() == 0


def test_stars_are_personal_and_idempotent(client, login):
    alice, bob = login("alice"), login("bob")
    welcome = client.get("/api/documents", headers=alice).json()["owned"][0]
    assert welcome["starred"] is False
    for _ in range(2):
        assert client.put(f"/api/documents/{welcome['id']}/star", headers=alice).status_code == 204
    assert client.get("/api/documents", headers=alice).json()["owned"][0]["starred"] is True
    assert client.get(f"/api/documents/{welcome['id']}", headers=alice).json()["starred"] is True
    # Bob shares the document but not Alice's star.
    assert client.get("/api/documents", headers=bob).json()["shared"][0]["starred"] is False
    assert client.delete(f"/api/documents/{welcome['id']}/star", headers=alice).status_code == 204
    assert client.get("/api/documents", headers=alice).json()["owned"][0]["starred"] is False
    # Cannot star what you cannot see.
    private = client.post("/api/documents", json={}, headers=alice).json()
    assert client.put(f"/api/documents/{private['id']}/star", headers=bob).status_code == 404


def test_list_shows_who_edited_last_and_a_snippet(client, login):
    alice, bob = login("alice"), login("bob")
    welcome = client.get("/api/documents", headers=bob).json()["shared"][0]
    _save(client, bob, welcome["id"], content="<h1>Hello</h1><p>World &amp; more</p>")
    listed = client.get("/api/documents", headers=alice).json()["owned"][0]
    assert listed["last_edited_by"]["name"] == "Bob Martin"
    assert listed["snippet"] == "Hello World & more"
    # A leading heading that repeats the title is left out of the preview.
    _save(client, alice, welcome["id"], content="<h1>Welcome to Ajaia Docs</h1><p>Body</p>")
    assert client.get("/api/documents", headers=alice).json()["owned"][0]["snippet"] == "Body"


def test_rich_formatting_is_kept_and_unsafe_parts_removed():
    kept = (
        '<p style="text-align:center">Centred</p>'
        "<p><mark>Highlighted</mark></p>"
        '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Done</p></li></ul>'
    )
    assert sanitize_html(kept) == kept
    link = sanitize_html('<a href="https://ajaia.ai" onclick="x()">site</a>')
    assert 'href="https://ajaia.ai"' in link and "onclick" not in link and "noopener" in link
    assert "javascript" not in sanitize_html('<a href="javascript:alert(1)">x</a>')
    assert sanitize_html('<p style="color: red; text-align: right">x</p>') == '<p style="text-align:right">x</p>'


def test_checklists_export_to_markdown():
    markdown = html_to_markdown(
        '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Done</p></li>'
        '<li data-type="taskItem" data-checked="false"><p>Todo</p></li></ul>'
    )
    assert markdown == "- [x] Done\n- [ ] Todo\n"
    assert html_to_markdown("<ul><li><p>One</p></li><li><p>Two</p></li></ul>") == "- One\n- Two\n"


def test_old_database_is_upgraded_in_place(tmp_path):
    """A database from the previous release (no last_edited_by_id, no history tables) still works."""
    engine = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR(254), name VARCHAR(100),"
                " password_hash VARCHAR(200))"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE documents (id INTEGER PRIMARY KEY, owner_id INTEGER, title VARCHAR(200), content TEXT,"
                " version INTEGER, created_at DATETIME, updated_at DATETIME)"
            )
        )
        conn.execute(text("INSERT INTO users VALUES (1, 'a@b.co', 'A', 'x')"))
    init_db(engine)
    inspector = inspect(engine)
    assert "last_edited_by_id" in {c["name"] for c in inspector.get_columns("documents")}
    assert {"document_versions", "document_stars"} <= set(inspector.get_table_names())
    init_db(engine)  # running again is harmless

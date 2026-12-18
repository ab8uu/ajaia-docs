import io

from docx import Document as DocxDocument


def test_create_rename_edit_and_reopen(client, login):
    alice = login("alice")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    assert doc["title"] == "Untitled document"

    html = "<h1>Title</h1><p><strong>b</strong> <em>i</em> <u>u</u></p><ol><li>one</li></ol>"
    client.patch(f"/api/documents/{doc['id']}", json={"title": "Notes", "content": html}, headers=alice)

    reopened = client.get(f"/api/documents/{doc['id']}", headers=alice).json()
    assert reopened["title"] == "Notes"
    assert reopened["content"] == html  # formatting survives the round trip


def test_saved_html_is_sanitised(client, login):
    alice = login("alice")
    doc_id = client.post("/api/documents", json={}, headers=alice).json()["id"]
    dirty = '<p onclick="steal()">Hi<script>alert(1)</script><img src=x onerror=alert(1)></p>'
    saved = client.patch(f"/api/documents/{doc_id}", json={"content": dirty}, headers=alice).json()
    assert saved["content"] == "<p>Hi</p>"


def test_title_validation(client, login):
    alice = login("alice")
    assert client.post("/api/documents", json={"title": "   "}, headers=alice).status_code == 422
    assert client.post("/api/documents", json={"title": "x" * 201}, headers=alice).status_code == 422


def test_import_markdown_creates_formatted_document(client, login):
    alice = login("alice")
    files = {"file": ("meeting notes.md", b"# Agenda\n\n- **Budget**\n- Hiring\n", "text/markdown")}
    doc = client.post("/api/documents/import", files=files, headers=alice).json()
    assert doc["title"] == "meeting notes"
    assert "<h1>Agenda</h1>" in doc["content"]
    assert "<strong>Budget</strong>" in doc["content"]


def test_import_docx(client, login):
    buffer = io.BytesIO()
    word = DocxDocument()
    word.add_heading("Quarterly plan", level=1)
    word.add_paragraph("Ship the editor.")
    word.save(buffer)

    files = {"file": ("plan.docx", buffer.getvalue(), "application/octet-stream")}
    doc = client.post("/api/documents/import", files=files, headers=login("alice")).json()
    assert "<h1>Quarterly plan</h1>" in doc["content"]
    assert "Ship the editor." in doc["content"]


def test_import_rejects_unsupported_and_empty_files(client, login):
    alice = login("alice")
    pdf = client.post("/api/documents/import", files={"file": ("a.pdf", b"%PDF", "application/pdf")}, headers=alice)
    assert pdf.status_code == 422
    assert ".txt, .md, .docx" in pdf.json()["detail"]
    empty = client.post("/api/documents/import", files={"file": ("a.txt", b"", "text/plain")}, headers=alice)
    assert empty.status_code == 422


def test_export_markdown(client, login):
    alice = login("alice")
    doc_id = client.post("/api/documents", json={"title": "Export me"}, headers=alice).json()["id"]
    client.patch(f"/api/documents/{doc_id}", json={"content": "<h2>Hi</h2><ul><li>a</li></ul>"}, headers=alice)
    response = client.get(f"/api/documents/{doc_id}/export.md", headers=alice)
    assert response.status_code == 200
    assert "## Hi" in response.text
    assert "- a" in response.text

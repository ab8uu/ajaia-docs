"""The sharing model is the riskiest logic in the app, so it is tested end to end
through the HTTP API: owner, editor, viewer and stranger each get exactly the
access they should."""


def _create(client, headers, title="Plan"):
    response = client.post("/api/documents", json={"title": title}, headers=headers)
    assert response.status_code == 201
    return response.json()["id"]


def test_owner_shares_and_access_is_enforced(client, login):
    alice, bob, carol = login("alice"), login("bob"), login("carol")
    doc_id = _create(client, alice)

    # Before sharing, Bob cannot even tell the document exists.
    assert client.get(f"/api/documents/{doc_id}", headers=bob).status_code == 404

    assert (
        client.put(
            f"/api/documents/{doc_id}/shares", json={"email": "bob@ajaia.test", "role": "editor"}, headers=alice
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"/api/documents/{doc_id}/shares", json={"email": "carol@ajaia.test", "role": "viewer"}, headers=alice
        ).status_code
        == 200
    )

    # Editor can edit; the change persists for everyone.
    response = client.patch(f"/api/documents/{doc_id}", json={"content": "<p><strong>Hi</strong></p>"}, headers=bob)
    assert response.status_code == 200
    assert response.json()["access"] == "editor"
    assert client.get(f"/api/documents/{doc_id}", headers=alice).json()["content"] == "<p><strong>Hi</strong></p>"

    # Viewer can read but not write.
    assert client.get(f"/api/documents/{doc_id}", headers=carol).json()["access"] == "viewer"
    assert client.patch(f"/api/documents/{doc_id}", json={"title": "Nope"}, headers=carol).status_code == 403

    # Only the owner manages sharing or deletes.
    assert (
        client.put(
            f"/api/documents/{doc_id}/shares", json={"email": "carol@ajaia.test", "role": "editor"}, headers=bob
        ).status_code
        == 403
    )
    assert client.delete(f"/api/documents/{doc_id}", headers=bob).status_code == 403


def test_documents_list_separates_owned_and_shared(client, login):
    alice, bob = login("alice"), login("bob")
    doc_id = _create(client, alice, "Roadmap")
    client.put(f"/api/documents/{doc_id}/shares", json={"email": "bob@ajaia.test"}, headers=alice)

    bob_lists = client.get("/api/documents", headers=bob).json()
    assert doc_id not in [d["id"] for d in bob_lists["owned"]]
    shared = {d["id"]: d for d in bob_lists["shared"]}
    assert shared[doc_id]["access"] == "viewer"
    assert shared[doc_id]["owner"]["email"] == "alice@ajaia.test"


def test_revoking_access_removes_document(client, login):
    alice, bob = login("alice"), login("bob")
    doc_id = _create(client, alice)
    share = client.put(f"/api/documents/{doc_id}/shares", json={"email": "bob@ajaia.test"}, headers=alice)
    bob_id = share.json()["user"]["id"]

    assert client.delete(f"/api/documents/{doc_id}/shares/{bob_id}", headers=alice).status_code == 204
    assert client.get(f"/api/documents/{doc_id}", headers=bob).status_code == 404


def test_sharing_with_unknown_user_or_self_fails_clearly(client, login):
    alice = login("alice")
    doc_id = _create(client, alice)
    unknown = client.put(f"/api/documents/{doc_id}/shares", json={"email": "nobody@ajaia.test"}, headers=alice)
    assert unknown.status_code == 404
    assert "nobody@ajaia.test" in unknown.json()["detail"]
    assert (
        client.put(f"/api/documents/{doc_id}/shares", json={"email": "alice@ajaia.test"}, headers=alice).status_code
        == 400
    )


def test_requests_without_valid_token_are_rejected(client):
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/documents", headers={"Authorization": "Bearer 1.9999999999.forged"}).status_code == 401


def test_stale_save_is_rejected_instead_of_overwriting(client, login):
    """Two editors open the same version; the second save must not clobber the first."""
    alice, bob = login("alice"), login("bob")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    client.put(f"/api/documents/{doc['id']}/shares", json={"email": "bob@ajaia.test", "role": "editor"}, headers=alice)

    first = client.patch(
        f"/api/documents/{doc['id']}", json={"content": "<p>Alice</p>", "base_version": doc["version"]}, headers=alice
    )
    assert first.status_code == 200
    stale = client.patch(
        f"/api/documents/{doc['id']}", json={"content": "<p>Bob</p>", "base_version": doc["version"]}, headers=bob
    )
    assert stale.status_code == 409
    assert client.get(f"/api/documents/{doc['id']}", headers=alice).json()["content"] == "<p>Alice</p>"


def test_successful_logins_are_not_rate_limited(client, login):
    for _ in range(15):
        login("alice")


def test_failed_logins_are_rate_limited(client):
    for _ in range(10):
        client.post("/api/auth/login", json={"email": "alice@ajaia.test", "password": "wrong"})
    blocked = client.post("/api/auth/login", json={"email": "alice@ajaia.test", "password": "wrong"})
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_every_response_has_a_request_id(client):
    response = client.get("/api/health")
    assert response.headers["X-Request-ID"]

"""Accounts and settings: sign-up, profile name, password change, preferences."""

from sqlalchemy import create_engine, inspect, text

from app.seed import init_db


def _register(client, email="dana@example.com", password="correct horse", name="Dana Lee"):
    return client.post("/api/auth/register", json={"name": name, "email": email, "password": password})


def test_register_signs_in_and_new_user_can_be_shared_with(client, login):
    response = _register(client, email="  Dana@Example.com ")
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == "dana@example.com"
    assert body["user"]["is_demo"] is False
    dana = {"Authorization": f"Bearer {body['token']}"}
    assert client.get("/api/documents", headers=dana).json() == {"owned": [], "shared": []}

    alice = login("alice")
    doc = client.post("/api/documents", json={}, headers=alice).json()
    shared = client.put(
        f"/api/documents/{doc['id']}/shares", json={"email": "dana@example.com", "role": "viewer"}, headers=alice
    )
    assert shared.status_code == 200
    assert client.get("/api/documents", headers=dana).json()["shared"][0]["id"] == doc["id"]


def test_register_validation(client):
    assert _register(client).status_code == 201
    duplicate = _register(client, email="DANA@example.com")
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.json()["detail"]
    assert _register(client, email="eve@example.com", password="short").status_code == 422
    assert _register(client, email="eve@example.com", name="   ").status_code == 422
    assert _register(client, email="not-an-email").status_code == 422


def test_update_name_and_preferences(client, login):
    bob = login("bob")
    me = client.get("/api/auth/me", headers=bob).json()
    assert me["preferences"] == {"font": "sans", "width": "normal", "spellcheck": True}
    assert me["is_demo"] is True

    updated = client.patch(
        "/api/auth/me",
        json={"name": "  Robert   Martin ", "preferences": {"font": "serif", "width": "wide", "spellcheck": False}},
        headers=bob,
    ).json()
    assert updated["name"] == "Robert Martin"
    assert updated["preferences"] == {"font": "serif", "width": "wide", "spellcheck": False}
    # Saved, and the new name shows to others (the welcome doc lists Bob as a collaborator).
    assert client.get("/api/auth/me", headers=bob).json()["preferences"]["font"] == "serif"
    alice = login("alice")
    shares = client.get("/api/documents/1/shares", headers=alice).json()
    assert "Robert Martin" in {s["user"]["name"] for s in shares}

    assert client.patch("/api/auth/me", json={"name": ""}, headers=bob).status_code == 422
    assert client.patch("/api/auth/me", json={"preferences": {"font": "comic"}}, headers=bob).status_code == 422


def test_preferences_are_private(client, login):
    alice = login("alice")
    users = client.get("/api/users", headers=alice).json()
    assert all("preferences" not in u for u in users)


def test_change_password(client):
    token = _register(client).json()["token"]
    dana = {"Authorization": f"Bearer {token}"}
    wrong = client.post(
        "/api/auth/password", json={"current_password": "nope", "new_password": "new password 1"}, headers=dana
    )
    assert wrong.status_code == 400
    same = client.post(
        "/api/auth/password",
        json={"current_password": "correct horse", "new_password": "correct horse"},
        headers=dana,
    )
    assert same.status_code == 422
    weak = client.post(
        "/api/auth/password", json={"current_password": "correct horse", "new_password": "short"}, headers=dana
    )
    assert weak.status_code == 422

    ok = client.post(
        "/api/auth/password",
        json={"current_password": "correct horse", "new_password": "new password 1"},
        headers=dana,
    )
    assert ok.status_code == 204
    old = client.post("/api/auth/login", json={"email": "dana@example.com", "password": "correct horse"})
    assert old.status_code == 401
    new = client.post("/api/auth/login", json={"email": "dana@example.com", "password": "new password 1"})
    assert new.status_code == 200


def test_demo_account_password_cannot_change(client, login):
    response = client.post(
        "/api/auth/password",
        json={"current_password": "demo1234", "new_password": "something new"},
        headers=login("alice"),
    )
    assert response.status_code == 403
    assert "Demo accounts" in response.json()["detail"]


def test_old_users_table_gets_preferences_column(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR(254), name VARCHAR(100),"
                " password_hash VARCHAR(200))"
            )
        )
        conn.execute(text("INSERT INTO users VALUES (1, 'a@b.co', 'A', 'x')"))
    init_db(engine)
    assert "preferences" in {c["name"] for c in inspect(engine).get_columns("users")}
    with engine.connect() as conn:
        assert conn.execute(text("SELECT preferences FROM users WHERE id = 1")).scalar() == "{}"


def test_share_suggestions_do_not_list_every_account(client, login):
    alice = login("alice")
    _register(client, email="zed@example.com", name="Zed Stranger")
    names = {u["name"] for u in client.get("/api/users", headers=alice).json()}
    assert names == {"Bob Martin", "Carol Diaz"}  # demo accounts only, not the stranger

    # Once Alice works with Zed, Zed is suggested to her.
    doc = client.post("/api/documents", json={}, headers=alice).json()
    client.put(f"/api/documents/{doc['id']}/shares", json={"email": "zed@example.com"}, headers=alice)
    names = {u["name"] for u in client.get("/api/users", headers=alice).json()}
    assert "Zed Stranger" in names

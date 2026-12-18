"""Remove everything the walkthrough recording (or a live test run) created on the live app.

Keeps only the seeded welcome document and clears demo users' stars:
    python video/cleanup.py [base_url]
"""

import json
import sys
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://ajaia-docs-ten-jet.vercel.app"


def call(method, path, token=None, body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, method=method, data=data, headers=headers)  # noqa: S310
    with urllib.request.urlopen(request) as response:  # noqa: S310
        text = response.read()
        return json.loads(text) if text else None


deleted = 0
for who in ("alice", "bob", "carol"):
    token = call("POST", "/api/auth/login", body={"email": f"{who}@ajaia.test", "password": "demo1234"})["token"]
    lists = call("GET", "/api/documents", token)
    welcome_id = min((d["id"] for d in lists["owned"] if d["title"] == "Welcome to Ajaia Docs"), default=None)
    for doc in lists["owned"]:
        if doc["id"] != welcome_id or who != "alice":
            call("DELETE", f"/api/documents/{doc['id']}", token)
            deleted += 1
    for doc in lists["owned"] + lists["shared"]:
        if doc["starred"] and doc["id"] == welcome_id:
            call("DELETE", f"/api/documents/{doc['id']}/star", token)
print(f"Deleted {deleted} documents; only the welcome document remains.")

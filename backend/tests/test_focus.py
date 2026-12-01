"""专注自习：番茄落库、积分、汇总与隔离。"""

from datetime import date


def _pet(client) -> dict:
    response = client.get("/api/pet")
    assert response.status_code == 200, response.text
    return response.json()


def test_focus_session_awards_points(client):
    _pet(client)  # 先打开一次精灵，把启程礼包锁定为 0
    created = client.post("/api/focus/sessions", json={"minutes": 25})
    assert created.status_code == 201, created.text

    body = created.json()
    assert body["minutes"] == 25
    assert body["kind"] == "focus"
    assert body["awarded"] == 15
    assert _pet(client)["points"] == 15


def test_focus_minutes_are_bounded(client):
    assert client.post("/api/focus/sessions", json={"minutes": 3}).status_code == 422
    assert client.post("/api/focus/sessions", json={"minutes": 200}).status_code == 422


def test_focus_summary_counts_today(client):
    client.post("/api/focus/sessions", json={"minutes": 25})
    client.post("/api/focus/sessions", json={"minutes": 15})

    summary = client.get("/api/focus/summary").json()
    assert summary["today_minutes"] == 40
    assert summary["today_sessions"] == 2
    assert summary["week_minutes"] == 40
    assert summary["total_minutes"] == 40
    assert summary["streak_days"] == 1


def test_focus_task_must_belong_to_user(client, other_client):
    today = date.today().isoformat()
    theirs = other_client.post(
        "/api/tasks", json={"title": "别人的任务", "due_date": today}
    ).json()

    response = client.post(
        "/api/focus/sessions", json={"minutes": 25, "task_id": theirs["id"]}
    )
    assert response.status_code == 404


def test_focus_is_isolated_between_accounts(client, other_client):
    client.post("/api/focus/sessions", json={"minutes": 25})
    summary = other_client.get("/api/focus/summary").json()
    assert summary["today_minutes"] == 0


def test_backup_keeps_focus_sessions(client, other_client):
    client.post("/api/focus/sessions", json={"minutes": 25})
    exported = client.get("/api/backup/export")
    assert exported.status_code == 200

    imported = other_client.post(
        "/api/backup/import",
        files={"file": ("backup.zip", exported.content, "application/zip")},
    )
    assert imported.status_code == 200, imported.text

    summary = other_client.get("/api/focus/summary").json()
    assert summary["today_minutes"] == 25


def test_room_create_and_join(client, other_client):
    created = client.post("/api/focus/rooms", json={"title": "高数自习"})
    assert created.status_code == 201, created.text
    body = created.json()
    assert len(body["code"]) == 6
    assert body["title"] == "高数自习"
    assert body["members"][0]["is_owner"] is True

    joined = other_client.post(f"/api/focus/rooms/{body['code']}/join")
    assert joined.status_code == 200, joined.text
    names = {member["username"] for member in joined.json()["members"]}
    assert names == {"tester", "roommate"}


def test_heartbeat_updates_status(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    other_client.post(f"/api/focus/rooms/{code}/join")

    beat = other_client.post(
        f"/api/focus/rooms/{code}/heartbeat", json={"status": "focus"}
    )
    assert beat.status_code == 200, beat.text
    member = next(
        row for row in beat.json()["members"] if row["username"] == "roommate"
    )
    assert member["status"] == "focus"


def test_unknown_code_is_404(client):
    assert client.post("/api/focus/rooms/NOPE00/join").status_code == 404
    assert client.get("/api/focus/rooms/NOPE00").status_code == 404


def test_only_owner_can_close(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]

    assert other_client.delete(f"/api/focus/rooms/{code}").status_code == 403
    assert client.delete(f"/api/focus/rooms/{code}").status_code == 204
    assert client.post(f"/api/focus/rooms/{code}/join").status_code == 404


def test_room_shows_member_minutes(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    client.post("/api/focus/sessions", json={"minutes": 25})

    room = client.get(f"/api/focus/rooms/{code}").json()
    assert room["members"][0]["minutes_today"] == 25


def test_chat_requires_joining(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]

    blocked = other_client.post(
        f"/api/focus/rooms/{code}/messages", json={"content": "在吗"}
    )
    assert blocked.status_code == 403

    other_client.post(f"/api/focus/rooms/{code}/join")
    ok = other_client.post(
        f"/api/focus/rooms/{code}/messages", json={"content": "在吗"}
    )
    assert ok.status_code == 201, ok.text
    assert ok.json()["username"] == "roommate"
    assert ok.json()["content"] == "在吗"


def test_chat_lists_in_order_and_supports_after_id(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    client.post(f"/api/focus/rooms/{code}/join")
    client.post(f"/api/focus/rooms/{code}/messages", json={"content": "第一句"})

    other_client.post(f"/api/focus/rooms/{code}/join")
    other_client.post(
        f"/api/focus/rooms/{code}/messages", json={"content": "第二句"}
    )

    rows = client.get(f"/api/focus/rooms/{code}/messages").json()
    assert [row["content"] for row in rows] == ["第一句", "第二句"]

    after = client.get(
        f"/api/focus/rooms/{code}/messages?after_id={rows[0]['id']}"
    ).json()
    assert [row["content"] for row in after] == ["第二句"]


def test_chat_is_scoped_to_its_room(client):
    first = client.post("/api/focus/rooms", json={}).json()["code"]
    second = client.post("/api/focus/rooms", json={}).json()["code"]

    client.post(f"/api/focus/rooms/{first}/messages", json={"content": "A 的话"})

    assert client.get(f"/api/focus/rooms/{second}/messages").json() == []


def test_chat_rejects_blank_content(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    response = client.post(
        f"/api/focus/rooms/{code}/messages", json={"content": "   "}
    )
    assert response.status_code == 422


PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def test_room_upload_image_and_download(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    other_client.post(f"/api/focus/rooms/{code}/join")

    uploaded = client.post(
        f"/api/focus/rooms/{code}/messages/upload",
        files={"file": ("notes.png", PNG_BYTES, "image/png")},
    )
    assert uploaded.status_code == 201, uploaded.text
    body = uploaded.json()
    assert body["kind"] == "image"
    assert body["file_name"] == "notes.png"
    assert body["file_size"] == len(PNG_BYTES)

    # 同房间的另一个人既能看见消息，也能把附件取下来
    rows = other_client.get(f"/api/focus/rooms/{code}/messages").json()
    assert [row["kind"] for row in rows] == ["image"]

    got = other_client.get(
        f"/api/focus/rooms/{code}/messages/{body['id']}/file"
    )
    assert got.status_code == 200
    assert got.content == PNG_BYTES
    assert got.headers["content-type"].startswith("image/png")


def test_room_upload_document_is_file_kind(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    uploaded = client.post(
        f"/api/focus/rooms/{code}/messages/upload",
        files={"file": ("资料.docx", b"PK\x03\x04dummy", "application/octet-stream")},
    )
    assert uploaded.status_code == 201, uploaded.text
    assert uploaded.json()["kind"] == "file"
    assert uploaded.json()["file_name"] == "资料.docx"


def test_room_upload_rejects_unknown_type(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    response = client.post(
        f"/api/focus/rooms/{code}/messages/upload",
        files={"file": ("virus.exe", b"MZ", "application/octet-stream")},
    )
    assert response.status_code == 400


def test_room_upload_requires_membership(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    blocked = other_client.post(
        f"/api/focus/rooms/{code}/messages/upload",
        files={"file": ("a.png", PNG_BYTES, "image/png")},
    )
    assert blocked.status_code == 403


def test_room_download_requires_membership(client, other_client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    message_id = client.post(
        f"/api/focus/rooms/{code}/messages/upload",
        files={"file": ("a.png", PNG_BYTES, "image/png")},
    ).json()["id"]

    blocked = other_client.get(
        f"/api/focus/rooms/{code}/messages/{message_id}/file"
    )
    assert blocked.status_code == 403


def test_room_upload_rejects_oversized_image(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    too_big = PNG_BYTES + b"0" * (5 * 1024 * 1024)
    response = client.post(
        f"/api/focus/rooms/{code}/messages/upload",
        files={"file": ("big.png", too_big, "image/png")},
    )
    assert response.status_code == 413


def test_last_room_follows_join(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    assert client.get("/api/focus/last-room").json()["code"] == code

    other = client.post("/api/focus/rooms", json={}).json()["code"]
    client.delete(f"/api/focus/rooms/{code}")
    client.post(f"/api/focus/rooms/{other}/join")
    assert client.get("/api/focus/last-room").json()["code"] == other


def test_last_room_is_per_account(client, other_client):
    client.post("/api/focus/rooms", json={})
    assert other_client.get("/api/focus/last-room").json()["code"] is None


def test_last_room_disappears_when_room_closed(client):
    code = client.post("/api/focus/rooms", json={}).json()["code"]
    client.delete(f"/api/focus/rooms/{code}")
    assert client.get("/api/focus/last-room").json()["code"] is None

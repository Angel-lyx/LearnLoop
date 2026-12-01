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

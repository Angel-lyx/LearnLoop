"""学期年报：数字汇总、学科之最、空数据与隔离。"""

from datetime import date


def test_empty_account_gets_zeros(client):
    body = client.get("/api/stats/wrapped").json()
    assert body["empty"] is True
    assert body["materials"] == 0
    assert body["annotated_pages"] == 0
    assert body["mistakes"] == 0
    assert body["tasks_done"] == 0
    assert body["active_days"] == 0
    assert body["top_subject"] is None
    assert body["weak_subject"] is None
    assert body["range"]["start"] <= body["range"]["end"]


def test_counts_cover_existing_data(client, subject):
    today = date.today().isoformat()

    upload = client.post(
        f"/api/subjects/{subject['id']}/materials",
        files={"file": ("note.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    assert upload.status_code == 201, upload.text
    material_id = upload.json()["id"]
    client.put(
        f"/api/materials/{material_id}/annotations/1", json={"payload": "[]"}
    )
    client.put(
        f"/api/materials/{material_id}/annotations/2", json={"payload": "[]"}
    )

    task = client.post(
        "/api/tasks", json={"title": "复习极限", "due_date": today}
    ).json()
    client.patch(f"/api/tasks/{task['id']}", json={"done": True})

    mistake = client.post(
        f"/api/subjects/{subject['id']}/mistakes",
        json={"question": "求极限", "answer": "1"},
    ).json()
    client.patch(f"/api/mistakes/{mistake['id']}", json={"status": "mastered"})

    body = client.get("/api/stats/wrapped").json()
    assert body["empty"] is False
    assert body["materials"] == 1
    assert body["annotated_pages"] == 2
    assert body["mistakes"] == 1
    assert body["mastered"] == 1
    assert body["tasks_done"] == 1
    assert body["active_days"] >= 1
    assert body["longest_streak"] >= 1
    assert body["top_subject"]["name"] == "高等数学"
    assert body["weak_subject"] is None


def test_weak_subject_counts_unmastered(client, subject):
    for question in ["错题一", "错题二"]:
        client.post(
            f"/api/subjects/{subject['id']}/mistakes",
            json={"question": question, "answer": ""},
        )

    body = client.get("/api/stats/wrapped").json()
    assert body["weak_subject"] == {"name": "高等数学", "unmastered": 2}


def test_custom_range_excludes_outside_rows(client, subject):
    client.post(
        f"/api/subjects/{subject['id']}/mistakes",
        json={"question": "求导", "answer": "2x"},
    )

    future = client.get(
        "/api/stats/wrapped?start=2030-01-01&end=2030-01-31"
    ).json()
    assert future["mistakes"] == 0
    assert future["empty"] is True


def test_stats_are_isolated(client, other_client, subject):
    client.post(
        f"/api/subjects/{subject['id']}/mistakes",
        json={"question": "求积分", "answer": "x"},
    )
    assert client.get("/api/stats/wrapped").json()["mistakes"] == 1
    assert other_client.get("/api/stats/wrapped").json()["mistakes"] == 0


def test_galaxy_builds_nodes_and_links(client, subject):
    client.post(
        f"/api/subjects/{subject['id']}/materials",
        files={"file": ("note.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    client.post(
        f"/api/subjects/{subject['id']}/mistakes",
        json={"question": "求极限", "answer": "1"},
    )

    body = client.get("/api/stats/galaxy").json()
    kinds = [node["type"] for node in body["nodes"]]
    assert kinds.count("subject") == 1
    assert kinds.count("material") == 1
    assert kinds.count("mistake") == 1
    assert len(body["links"]) == 2
    assert all(link["source"].startswith("s") for link in body["links"])


def test_galaxy_is_empty_for_new_account(client):
    body = client.get("/api/stats/galaxy").json()
    assert body == {"nodes": [], "links": []}


def test_calendar_separates_done_and_planned(client, subject):
    task = client.post(
        "/api/tasks", json={"title": "计划中的任务", "due_date": "2030-01-05"}
    ).json()
    client.post(
        "/api/subjects/{}/exams".format(subject["id"]),
        json={"title": "高数期末", "exam_date": "2030-01-10"},
    )

    body = client.get("/api/stats/calendar?month=2030-01").json()
    assert body["month"] == "2030-01"

    day = body["days"]["2030-01-05"]
    assert day["tasks_planned"] == 1
    assert day["tasks_done"] == 0
    assert any(
        item["type"] == "task" and item["title"] == "计划中的任务" and not item["done"]
        for item in day["entries"]
    )
    task_entry = next(item for item in day["entries"] if item["type"] == "task")
    assert task_entry["id"] == task["id"]

    client.patch(f"/api/tasks/{task['id']}", json={"done": True})
    updated = client.get("/api/stats/calendar?month=2030-01").json()
    assert updated["days"]["2030-01-05"]["tasks_done"] == 1

    exam_day = updated["days"]["2030-01-10"]
    assert exam_day["exams"][0]["title"] == "高数期末"


def test_calendar_counts_focus_minutes(client):
    client.post("/api/focus/sessions", json={"minutes": 25})

    today = date.today().isoformat()
    body = client.get(f"/api/stats/calendar?month={today[:7]}").json()
    assert body["days"][today]["focus_minutes"] == 25


def test_calendar_rejects_bad_month(client):
    assert client.get("/api/stats/calendar?month=2030-13").status_code == 422
    assert client.get("/api/stats/calendar?month=abc").status_code == 422


def test_calendar_is_isolated(client, other_client, subject):
    client.post(
        "/api/tasks", json={"title": "我的任务", "due_date": "2030-02-03"}
    )
    assert other_client.get("/api/stats/calendar?month=2030-02").json()["days"] == {}

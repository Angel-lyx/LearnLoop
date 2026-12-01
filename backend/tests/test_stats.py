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

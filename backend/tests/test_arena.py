"""错题闯关：抽题、计分、封顶、隔离。"""

from datetime import date


def _pet(client) -> dict:
    response = client.get("/api/pet")
    assert response.status_code == 200, response.text
    return response.json()


def _mistake(client, subject_id: int, **overrides) -> dict:
    payload = {
        "question": "求极限 lim(x->0) sin(x)/x",
        "answer": "1",
        "knowledge_points": ["极限", "等价无穷小"],
    }
    payload.update(overrides)
    response = client.post(f"/api/subjects/{subject_id}/mistakes", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_questions_expand_variants(client, subject):
    _mistake(
        client,
        subject["id"],
        variants=[
            {"question": "变式甲", "answer": "答案甲"},
            {"question": "变式乙", "answer": "答案乙"},
        ],
    )

    questions = client.get("/api/arena/questions").json()
    # 题目顺序被打乱，按集合比较
    assert {item["question"] for item in questions} == {"变式甲", "变式乙"}
    assert questions[0]["knowledge_points"] == ["极限", "等价无穷小"]


def test_questions_fall_back_to_original(client, subject):
    _mistake(client, subject["id"], question="原题：求导", answer="2x")

    questions = client.get("/api/arena/questions").json()
    assert len(questions) == 1
    assert questions[0]["question"] == "原题：求导"


def test_questions_skip_mastered_and_limit_count(client, subject):
    _mistake(client, subject["id"], question="未掌握一")
    _mistake(client, subject["id"], question="未掌握二")
    mastered = _mistake(client, subject["id"], question="已掌握")
    client.patch(f"/api/mistakes/{mastered['id']}", json={"status": "mastered"})

    all_questions = client.get("/api/arena/questions").json()
    assert {item["question"] for item in all_questions} == {"未掌握一", "未掌握二"}

    # 题目顺序被打乱，只断言数量
    limited = client.get("/api/arena/questions?count=1").json()
    assert len(limited) == 1


def test_questions_are_isolated(client, other_client, subject):
    _mistake(client, subject["id"], question="我的题")
    assert other_client.get("/api/arena/questions").json() == []


def test_run_awards_xp(client):
    _pet(client)  # 锁定启程礼包为 0
    response = client.post(
        "/api/arena/runs",
        json={"correct": 5, "total": 10, "best_combo": 3, "duration_ms": 45_000},
    )
    assert response.status_code == 201, response.text

    body = response.json()
    assert body["xp"] == 10
    assert body["awarded"] == 10
    assert _pet(client)["points"] == 10


def test_run_xp_is_capped(client):
    response = client.post(
        "/api/arena/runs", json={"correct": 30, "total": 40, "best_combo": 12}
    )
    assert response.status_code == 201, response.text
    assert response.json()["xp"] == 40


def test_run_rejects_impossible_scores(client):
    response = client.post(
        "/api/arena/runs", json={"correct": 11, "total": 10, "best_combo": 1}
    )
    assert response.status_code == 422


def test_run_leaves_a_point_entry(client):
    _pet(client)
    client.post("/api/arena/runs", json={"correct": 3, "total": 5, "best_combo": 2})

    ledger = client.get("/api/pet/ledger").json()
    assert any(entry["rule"] == "arena" and entry["points"] == 6 for entry in ledger)


def test_backup_keeps_arena_runs(client, other_client):
    client.post("/api/arena/runs", json={"correct": 4, "total": 8, "best_combo": 2})
    exported = client.get("/api/backup/export")
    assert exported.status_code == 200

    imported = other_client.post(
        "/api/backup/import",
        files={"file": ("backup.zip", exported.content, "application/zip")},
    )
    assert imported.status_code == 200, imported.text

    ledger = other_client.get("/api/pet/ledger").json()
    assert any(entry["rule"] == "arena" for entry in ledger)
    assert date.today().isoformat() == ledger[0]["day"]

"""游乐场：配对题目、异类题目与隔离。"""


def _mistake(client, subject_id: int, question: str, points: list[str]) -> dict:
    response = client.post(
        f"/api/subjects/{subject_id}/mistakes",
        json={"question": question, "answer": "", "knowledge_points": points},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_pairs_use_single_point_mistakes(client, subject):
    _mistake(client, subject["id"], "求极限", ["极限"])
    _mistake(client, subject["id"], "求导", ["导数"])
    # 两个知识点的错题有歧义，不参与配对
    _mistake(client, subject["id"], "综合题", ["极限", "导数"])

    pairs = client.get("/api/arcade/pairs").json()
    assert {pair["term"] for pair in pairs} == {"极限", "导数"}
    assert all(pair["hint"] for pair in pairs)


def test_pairs_skip_mastered(client, subject):
    mastered = _mistake(client, subject["id"], "已掌握", ["极限"])
    client.patch(f"/api/mistakes/{mastered['id']}", json={"status": "mastered"})

    assert client.get("/api/arcade/pairs").json() == []


def test_odd_rounds_have_four_cards(client, subject):
    other = client.post("/api/subjects", json={"name": "大学物理"}).json()
    for index in range(3):
        _mistake(client, subject["id"], f"高数题 {index}", [f"高数点 {index}"])
        _mistake(client, other["id"], f"物理题 {index}", [f"物理点 {index}"])

    rounds = client.get("/api/arcade/odd").json()
    assert len(rounds) >= 1
    for item in rounds:
        keys = {card["key"] for card in item["cards"]}
        assert len(item["cards"]) == 4
        assert item["answer_key"] in keys
        assert all(card["text"] for card in item["cards"])


def test_odd_needs_at_least_two_subjects(client, subject):
    for index in range(3):
        _mistake(client, subject["id"], f"题 {index}", [f"点 {index}"])

    assert client.get("/api/arcade/odd").json() == []


def test_arcade_is_isolated(client, other_client, subject):
    _mistake(client, subject["id"], "求极限", ["极限"])
    assert len(client.get("/api/arcade/pairs").json()) == 1
    assert other_client.get("/api/arcade/pairs").json() == []

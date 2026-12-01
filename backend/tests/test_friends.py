"""好友：找人、发申请、同意、私聊与越权。"""


def _friends(client) -> dict:
    response = client.get("/api/friends")
    assert response.status_code == 200, response.text
    return response.json()


def test_search_finds_user_and_marks_self(client, other_client):
    hits = client.get("/api/friends/search?q=tester").json()
    assert [hit["relation"] for hit in hits] == ["self"]

    hits = client.get("/api/friends/search?q=roommate").json()
    assert hits and hits[0]["relation"] == "none"

    assert client.get("/api/friends/search?q=没这个人").json() == []


def test_request_accept_and_become_friends(client, other_client):
    sent = client.post("/api/friends/requests", json={"username": "roommate"})
    assert sent.status_code == 201, sent.text

    incoming = _friends(other_client)["requests"]
    assert [item["username"] for item in incoming] == ["tester"]

    accepted = other_client.post(
        f"/api/friends/requests/{incoming[0]['id']}/accept"
    )
    assert accepted.status_code == 204

    assert [item["username"] for item in _friends(client)["friends"]] == ["roommate"]
    assert [item["username"] for item in _friends(other_client)["friends"]] == ["tester"]


def test_cannot_add_self_or_unknown(client):
    assert client.post("/api/friends/requests", json={"username": "tester"}).status_code == 400
    assert client.post("/api/friends/requests", json={"username": "nobody"}).status_code == 404


def test_duplicate_request_is_conflict(client, other_client):
    client.post("/api/friends/requests", json={"username": "roommate"})
    again = client.post("/api/friends/requests", json={"username": "roommate"})
    assert again.status_code == 409


def test_mutual_request_becomes_friend(client, other_client):
    client.post("/api/friends/requests", json={"username": "roommate"})
    back = other_client.post("/api/friends/requests", json={"username": "tester"})
    assert back.status_code == 201, back.text

    assert [item["username"] for item in _friends(client)["friends"]] == ["roommate"]
    assert _friends(other_client)["requests"] == []


def test_message_requires_friendship(client, other_client):
    blocked = client.post("/api/friends/1/messages", json={"content": "在吗"})
    assert blocked.status_code in (403, 404)

    other_id = other_client.get("/api/auth/me").json()["user"]["id"]
    assert client.post(f"/api/friends/{other_id}/messages", json={"content": "在吗"}).status_code == 403


def test_chat_and_unread(client, other_client):
    tester_id = client.get("/api/auth/me").json()["user"]["id"]
    roommate_id = other_client.get("/api/auth/me").json()["user"]["id"]
    client.post("/api/friends/requests", json={"username": "roommate"})
    request_id = _friends(other_client)["requests"][0]["id"]
    other_client.post(f"/api/friends/requests/{request_id}/accept")

    sent = other_client.post(
        f"/api/friends/{tester_id}/messages", json={"content": "先做哪科"}
    )
    assert sent.status_code == 201, sent.text

    overview = _friends(client)
    assert overview["friends"][0]["unread"] == 1
    assert overview["friends"][0]["last_message"] == "先做哪科"

    rows = client.get(f"/api/friends/{roommate_id}/messages").json()
    assert [row["content"] for row in rows] == ["先做哪科"]

    # 看过了，未读清零
    assert _friends(client)["friends"][0]["unread"] == 0

    mine = client.post(
        f"/api/friends/{roommate_id}/messages", json={"content": "高数"}
    )
    assert mine.status_code == 201
    assert _friends(other_client)["friends"][0]["unread"] == 1


def test_reject_removes_request(client, other_client):
    client.post("/api/friends/requests", json={"username": "roommate"})
    request_id = _friends(other_client)["requests"][0]["id"]

    assert other_client.delete(f"/api/friends/requests/{request_id}").status_code == 204
    assert _friends(other_client)["requests"] == []


def test_remove_friend_blocks_chat(client, other_client):
    other_id = other_client.get("/api/auth/me").json()["user"]["id"]
    client.post("/api/friends/requests", json={"username": "roommate"})
    request_id = _friends(other_client)["requests"][0]["id"]
    other_client.post(f"/api/friends/requests/{request_id}/accept")

    assert client.delete(f"/api/friends/{other_id}").status_code == 204
    assert _friends(client)["friends"] == []
    assert client.post(f"/api/friends/{other_id}/messages", json={"content": "喂"}).status_code == 403


def test_only_receiver_can_accept(client, other_client):
    client.post("/api/friends/requests", json={"username": "roommate"})
    request_id = _friends(other_client)["requests"][0]["id"]

    # 发起方不能替对方同意
    assert client.post(f"/api/friends/requests/{request_id}/accept").status_code == 404

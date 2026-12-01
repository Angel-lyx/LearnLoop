"""AI 学习搭子：无 Key 兜底、正常回复、限频与入参校验。"""


def test_without_key_returns_guidance(client):
    response = client.post("/api/ai/buddy", json={"message": "今天学什么"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "fallback"
    assert "设置" in body["reply"]


def test_with_key_uses_model(client, fake_llm):
    response = client.post("/api/ai/buddy", json={"message": "我该先做哪件事"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "ai"
    assert body["reply"] == fake_llm.transcribed


def test_second_message_is_rate_limited(client, fake_llm):
    first = client.post("/api/ai/buddy", json={"message": "在吗"})
    assert first.status_code == 200

    second = client.post("/api/ai/buddy", json={"message": "在吗在吗"})
    assert second.status_code == 429


def test_empty_message_is_rejected(client):
    assert client.post("/api/ai/buddy", json={"message": "   "}).status_code == 422


def test_history_is_capped(client, fake_llm):
    history = [{"role": "user", "content": f"第 {index} 句"} for index in range(9)]
    response = client.post(
        "/api/ai/buddy", json={"message": "接着说", "history": history}
    )
    assert response.status_code == 422


def test_persona_field_is_ignored(client, fake_llm):
    """前端已经删掉人设切换，老客户端再传 persona 也不该报错。"""
    response = client.post(
        "/api/ai/buddy", json={"message": "你好", "persona": "roast"}
    )
    assert response.status_code == 200, response.text
    assert response.json()["source"] == "ai"

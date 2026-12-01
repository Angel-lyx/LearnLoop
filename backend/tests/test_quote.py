from datetime import date, timedelta

import pytest

from app.routers import quote as quote_router


@pytest.fixture(name="freeze_day")
def freeze_day_fixture(monkeypatch):
    """把「今天」固定住：否则测试跨零点跑会飘，也不方便断言「换天就换句」。"""

    def _freeze(day: date) -> None:
        monkeypatch.setattr(quote_router, "today_local", lambda: day)

    return _freeze


@pytest.fixture(name="with_key")
def with_key_fixture(client):
    def _save(key: str = "sk-test-1234567890") -> None:
        response = client.put("/api/settings/ai", json={"api_key": key})
        assert response.status_code == 200, response.text

    return _save


def test_quote_requires_login(anon_client):
    response = anon_client.get("/api/quote/today")
    assert response.status_code == 401


def test_ai_quote_is_generated_only_once_per_day(client, fake_llm, freeze_day, with_key):
    freeze_day(date(2026, 3, 2))
    with_key()

    first = client.get("/api/quote/today")
    assert first.status_code == 200
    body = first.json()
    assert body["day"] == "2026-03-02"
    assert body["source"] == "ai"
    assert body["text"] == fake_llm.quote_data["text"]

    # 同一个账号同一天再进侧栏：命中数据库缓存，不再消耗 token
    again = client.get("/api/quote/today").json()
    assert again == body
    assert len(fake_llm.calls) == 1


def test_next_day_asks_for_a_different_quote(client, fake_llm, freeze_day, with_key):
    freeze_day(date(2026, 3, 2))
    with_key()
    first = client.get("/api/quote/today").json()

    fake_llm.quote_data = {"text": "换个角度：先睡一觉再学。"}
    freeze_day(date(2026, 3, 3))
    second = client.get("/api/quote/today").json()

    assert second["day"] == "2026-03-03"
    assert second["text"] != first["text"]
    # 昨天的句子作为「不要重复」的提示传给模型
    assert "昨天用的是这一句" in fake_llm.calls[-1][1]


def test_falls_back_to_builtin_quotes_without_key(client, freeze_day):
    freeze_day(date(2026, 3, 2))
    day = date(2026, 3, 2)

    body = client.get("/api/quote/today").json()
    assert body["source"] == "fallback"
    assert body["text"] == quote_router.fallback_quote(day)

    # 同一天刷新多少次都是同一句
    assert client.get("/api/quote/today").json()["text"] == body["text"]


def test_falls_back_when_llm_fails_and_retries_next_time(
    client, fake_llm, freeze_day, with_key
):
    freeze_day(date(2026, 3, 2))
    with_key()
    fake_llm.fail_quote = True

    failed = client.get("/api/quote/today")
    # 侧栏是锦上添花的功能，大模型挂了也要正常返回
    assert failed.status_code == 200
    assert failed.json()["source"] == "fallback"

    # 失败的结果不落库：Key 修好后当天就能用上 AI 写的句子
    fake_llm.fail_quote = False
    recovered = client.get("/api/quote/today").json()
    assert recovered["source"] == "ai"


def test_empty_ai_text_falls_back(client, fake_llm, freeze_day, with_key):
    freeze_day(date(2026, 3, 2))
    with_key()
    fake_llm.quote_data = {"text": "   "}

    assert client.get("/api/quote/today").json()["source"] == "fallback"


def test_ai_text_is_normalized_to_one_line(client, fake_llm, freeze_day, with_key):
    freeze_day(date(2026, 3, 2))
    with_key()
    fake_llm.quote_data = {"text": "「今天先做最小\n的一件事。」"}

    assert client.get("/api/quote/today").json()["text"] == "今天先做最小 的一件事。"


def test_fallback_quotes_never_repeat_within_a_cycle(client, freeze_day):
    """没配 Key 时也必须「每天不一样」，否则这条功能就没意义了。"""
    start = date(2026, 3, 1)
    texts = []
    for offset in range(len(quote_router.FALLBACK_QUOTES)):
        freeze_day(start + timedelta(days=offset))
        texts.append(client.get("/api/quote/today").json()["text"])

    assert len(set(texts)) == len(quote_router.FALLBACK_QUOTES)


def test_each_account_has_its_own_quote(client, other_client, fake_llm, freeze_day, with_key):
    freeze_day(date(2026, 3, 2))
    with_key()

    mine = client.get("/api/quote/today").json()
    fake_llm.quote_data = {"text": "室友看到的那一句。"}
    theirs = other_client.get("/api/quote/today").json()

    assert theirs["text"] == "室友看到的那一句。"
    assert theirs["text"] != mine["text"]
    # 室友的请求没有覆盖我的缓存
    assert client.get("/api/quote/today").json()["text"] == mine["text"]

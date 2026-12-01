from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from ..auth import get_current_user
from ..db import get_session
from ..models import DailyQuote, User
from ..schemas import DailyQuoteRead
from ..services.deps import get_llm_optional
from ..services.llm import QUOTE_SYSTEM, LLMClient, LLMError

router = APIRouter(prefix="/api/quote", tags=["quote"])

# 按北京时间换句。用固定偏移而不是 ZoneInfo：Windows 上没装 tzdata 时 ZoneInfo 会直接抛错，
# 而国内不实行夏令时，UTC+8 已经够用。
CHINA_TZ = timezone(timedelta(hours=8))

# 没有配置 Key、或大模型暂时不可用时的兜底句子。按日期取，保证同一天刷新不会变。
FALLBACK_QUOTES = [
    "今天的任务看着多，其实只需要从最小的一件开始。",
    "记不住的公式不用怕，写三遍手会比脑子先记住。",
    "状态不好就先做十分钟，剩下的交给惯性。",
    "计划偶尔落后一点没关系，重要的是还在往前。",
    "你不需要一次学完所有东西，今天只学今天这份。",
    "错题本来就是要错的，不然它不会出现在你眼前。",
    "休息也是学习的一部分，脑子需要时间整理。",
    "复习到厌烦的时候，先换个学科，再回来。",
    "进度慢不等于走错路，按自己的节奏来。",
    "每天弄懂一个概念，一学期就是一百多个。",
    "焦虑的时候先动手，动手之后焦虑会小一些。",
    "背不下来就先读懂，读懂之后背起来会轻很多。",
    "今天能坐下来翻开书，就已经比昨天多走了一步。",
    "把最难的那道题放在前面，后面的题会显得轻松。",
    "睡够了再学，比熬夜多刷两页更划算。",
    "笔记是给自己看的，怎么方便怎么记。",
    "一天里总有高效的时候，把难的安排在那个时候。",
    "别人的进度只是参考，不是标准。",
    "卡住的时候把题目念出声，往往就通了。",
    "保研是长跑，今天跑一公里也算数。",
    "允许自己有学不进去的日子，明天再补上。",
    "你已经在路上了，慢一点也是向前。",
    "学完一小节就站起来走走，脑子会感谢你。",
    "今天的任务做完就打勾，看得见的进度最提气。",
]


def today_local() -> date:
    return datetime.now(CHINA_TZ).date()


def fallback_quote(day: date) -> str:
    """同一天恒定、相邻两天不同：按日期序数取模，不用随机数。"""
    return FALLBACK_QUOTES[day.toordinal() % len(FALLBACK_QUOTES)]


def _cached_quote(session: Session, user_id: int, day: date) -> DailyQuote | None:
    return session.exec(
        select(DailyQuote).where(DailyQuote.user_id == user_id, DailyQuote.day == day)
    ).first()


def _yesterday_text(session: Session, user_id: int, day: date) -> str:
    previous = _cached_quote(session, user_id, day - timedelta(days=1))
    return previous.text if previous else ""


async def _generate(llm: LLMClient, session: Session, user_id: int, day: date) -> str:
    """让模型写一句；返回空字符串表示这次不适合用 AI 的结果。"""
    yesterday = _yesterday_text(session, user_id, day)
    prompt = f"今天是 {day.isoformat()}（周{'一二三四五六日'[day.weekday()]}）。"
    if yesterday:
        prompt += f"昨天用的是这一句，请换一个角度：{yesterday}"
    prompt += "给一句今天的话。"

    try:
        data = await llm.chat_json(QUOTE_SYSTEM, prompt, max_tokens=200, timeout=30)
    except LLMError:
        return ""

    text = str(data.get("text") or "").strip()
    # 模型偶尔会加引号或换行，这里统一成一行短句
    text = " ".join(text.replace("「", "").replace("」", "").split())
    return text[:120]


@router.get("/today", response_model=DailyQuoteRead)
async def read_today_quote(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
    llm: LLMClient | None = Depends(get_llm_optional),
) -> DailyQuoteRead:
    day = today_local()

    cached = _cached_quote(session, user.id, day)
    if cached is not None:
        return DailyQuoteRead(day=day, text=cached.text, source=cached.source)

    if llm is None:
        return DailyQuoteRead(day=day, text=fallback_quote(day), source="fallback")

    text = await _generate(llm, session, user.id, day)
    if not text:
        return DailyQuoteRead(day=day, text=fallback_quote(day), source="fallback")

    session.add(DailyQuote(user_id=user.id, day=day, text=text, source="ai"))
    try:
        session.commit()
    except IntegrityError:
        # 两个标签页同时打开时可能一起写；已经有记录就复用先写进去的那句
        session.rollback()
        raced = _cached_quote(session, user.id, day)
        if raced is not None:
            return DailyQuoteRead(day=day, text=raced.text, source=raced.source)
        raise

    return DailyQuoteRead(day=day, text=text, source="ai")

from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query, status
from sqlmodel import Session, select

from ..auth import get_current_user, owned
from ..db import get_session
from ..models import FocusSession, Task, User
from ..schemas_focus import FocusCreate, FocusRead, FocusSummary
from ..services.pet import award_safe

router = APIRouter(prefix="/api/focus", tags=["focus"])

# 完成一个番茄的积分，与产品说明 §3.2 一致
FOCUS_POINTS = 15


@router.post(
    "/sessions", response_model=FocusRead, status_code=status.HTTP_201_CREATED
)
def create_session(
    payload: FocusCreate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    if payload.task_id is not None:
        owned(session, Task, payload.task_id, user, "任务不存在")

    record = FocusSession(
        user_id=user.id,
        minutes=payload.minutes,
        task_id=payload.task_id,
    )
    session.add(record)
    session.flush()

    awarded = award_safe(
        session, user.id, "focus", str(record.id), amount=FOCUS_POINTS
    )

    session.commit()
    session.refresh(record)
    return {
        "id": record.id,
        "minutes": record.minutes,
        "kind": record.kind,
        "day": record.day,
        "awarded": awarded,
    }


@router.get("/summary", response_model=FocusSummary)
def read_summary(
    days: int = Query(default=7, ge=1, le=60),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    today = date.today()
    start = today - timedelta(days=days - 1)

    rows = session.exec(
        select(FocusSession).where(
            FocusSession.user_id == user.id,
            FocusSession.kind == "focus",
            FocusSession.completed == True,  # noqa: E712
        )
    ).all()

    studied_days = {row.day for row in rows}
    streak = 0
    cursor = today
    while cursor in studied_days:
        streak += 1
        cursor -= timedelta(days=1)

    return {
        "today_minutes": sum(row.minutes for row in rows if row.day == today),
        "week_minutes": sum(row.minutes for row in rows if row.day >= start),
        "today_sessions": sum(1 for row in rows if row.day == today),
        "total_minutes": sum(row.minutes for row in rows),
        "streak_days": streak,
    }

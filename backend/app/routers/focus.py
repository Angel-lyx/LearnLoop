from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlmodel import Session, select

from ..auth import get_current_user, owned
from ..db import get_session
from ..models import (
    FocusMember,
    FocusRoom,
    FocusSession,
    RoomMessage,
    Task,
    User,
    utcnow,
)
from ..schemas_focus import FocusCreate, FocusRead, FocusSummary
from ..schemas_room import (
    RoomCreate,
    RoomHeartbeat,
    RoomMessageCreate,
    RoomMessageRead,
    RoomRead,
)
from ..services.pet import award_safe

router = APIRouter(prefix="/api/focus", tags=["focus"])

# 完成一个番茄的积分，与产品说明 §3.2 一致
FOCUS_POINTS = 15

# 邀请码去掉了容易看错的 I/O/0/1
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 6
ONLINE_SECONDS = 90


def _naive(moment: datetime) -> datetime:
    """SQLite 取回的时间没有时区，统一按 UTC 朴素时间比较。"""
    return moment.replace(tzinfo=None) if moment.tzinfo else moment


def _new_code(session: Session) -> str:
    import random

    for _ in range(10):
        code = "".join(random.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        exists = session.exec(select(FocusRoom).where(FocusRoom.code == code)).first()
        if exists is None:
            return code
    raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "邀请码生成失败，请重试")


def _room_or_404(session: Session, code: str) -> FocusRoom:
    room = session.exec(
        select(FocusRoom).where(FocusRoom.code == code.strip().upper())
    ).first()
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "自习室不存在，邀请码可能有误")
    return room


def _touch_member(
    session: Session, room: FocusRoom, user_id: int, status_value: str
) -> FocusMember:
    member = session.exec(
        select(FocusMember).where(
            FocusMember.room_id == room.id, FocusMember.user_id == user_id
        )
    ).first()
    if member is None:
        member = FocusMember(room_id=room.id, user_id=user_id)
        session.add(member)
    member.status = status_value
    member.last_seen_at = utcnow()
    session.add(member)
    return member


def _room_payload(session: Session, room: FocusRoom) -> dict:
    today = date.today()
    members = session.exec(
        select(FocusMember).where(FocusMember.room_id == room.id)
    ).all()

    cutoff = _naive(utcnow()) - timedelta(seconds=ONLINE_SECONDS)
    online = [row for row in members if _naive(row.last_seen_at) >= cutoff]

    payload_members = []
    for member in online:
        user = session.get(User, member.user_id)
        if user is None:
            continue
        minutes = sum(
            row.minutes
            for row in session.exec(
                select(FocusSession).where(
                    FocusSession.user_id == member.user_id,
                    FocusSession.day == today,
                    FocusSession.kind == "focus",
                )
            ).all()
        )
        payload_members.append(
            {
                "username": user.username,
                "status": member.status,
                "minutes_today": minutes,
                "is_owner": member.user_id == room.owner_id,
            }
        )

    return {
        "code": room.code,
        "title": room.title,
        "closed": room.closed,
        "members": payload_members,
    }


@router.post("/rooms", response_model=RoomRead, status_code=status.HTTP_201_CREATED)
def create_room(
    payload: RoomCreate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    room = FocusRoom(
        owner_id=user.id, code=_new_code(session), title=payload.title.strip() or "自习室"
    )
    session.add(room)
    session.flush()
    _touch_member(session, room, user.id, "idle")
    session.commit()
    session.refresh(room)
    return _room_payload(session, room)


@router.post("/rooms/{code}/join", response_model=RoomRead)
def join_room(
    code: str,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    room = _room_or_404(session, code)
    if room.closed:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "这个自习室已经关闭")
    _touch_member(session, room, user.id, "idle")
    session.commit()
    return _room_payload(session, room)


@router.post("/rooms/{code}/heartbeat", response_model=RoomRead)
def heartbeat(
    code: str,
    payload: RoomHeartbeat,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    room = _room_or_404(session, code)
    if room.closed:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "这个自习室已经关闭")
    _touch_member(session, room, user.id, payload.status)
    session.commit()
    return _room_payload(session, room)


@router.get("/rooms/{code}", response_model=RoomRead)
def read_room(
    code: str,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    room = _room_or_404(session, code)
    return _room_payload(session, room)


@router.delete("/rooms/{code}", status_code=status.HTTP_204_NO_CONTENT)
def close_room(
    code: str,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> None:
    room = _room_or_404(session, code)
    if room.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "只有创建者能关闭自习室")
    room.closed = True
    session.add(room)
    session.commit()


@router.post(
    "/rooms/{code}/messages",
    response_model=RoomMessageRead,
    status_code=status.HTTP_201_CREATED,
)
def send_message(
    code: str,
    payload: RoomMessageCreate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    room = _room_or_404(session, code)
    if room.closed:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "这个自习室已经关闭")

    member = session.exec(
        select(FocusMember).where(
            FocusMember.room_id == room.id, FocusMember.user_id == user.id
        )
    ).first()
    if member is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "先加入这个自习室才能发言"
        )

    content = payload.content.strip()
    if not content:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "说点什么吧")

    message = RoomMessage(room_id=room.id, user_id=user.id, content=content)
    session.add(message)
    session.commit()
    session.refresh(message)
    return {
        "id": message.id,
        "username": user.username,
        "content": message.content,
        "created_at": message.created_at,
    }


@router.get("/rooms/{code}/messages", response_model=list[RoomMessageRead])
def list_messages(
    code: str,
    after_id: int | None = Query(default=None, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    room = _room_or_404(session, code)

    statement = select(RoomMessage).where(RoomMessage.room_id == room.id)
    if after_id:
        statement = statement.where(RoomMessage.id > after_id)

    rows = session.exec(statement.order_by(RoomMessage.id).limit(limit)).all()
    if not rows:
        return []

    users = {
        row.id: row
        for row in session.exec(
            select(User).where(User.id.in_({item.user_id for item in rows}))
        ).all()
    }
    return [
        {
            "id": row.id,
            "username": users[row.user_id].username if row.user_id in users else "同学",
            "content": row.content,
            "created_at": row.created_at,
        }
        for row in rows
    ]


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

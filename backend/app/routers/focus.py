from datetime import date, datetime, timedelta
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlmodel import Session, select

from ..auth import get_current_user, get_setting, owned, save_setting
from ..config import settings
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
# 上次待过的自习室，存成账号设置，换设备/换网址也能找回来
LAST_ROOM_KEY = "focus_last_room"

# 自习室可以发的附件：图片走缩略图展示，文档走下载卡片
ROOM_IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
ROOM_FILE_EXT = {".pdf", ".doc", ".docx", ".ppt", ".pptx", ".txt", ".md", ".csv", ".zip"}
ROOM_IMAGE_MAX = 5 * 1024 * 1024
ROOM_FILE_MAX = 20 * 1024 * 1024

# 下载时的 Content-Type，缺省按二进制流处理
ROOM_MEDIA_TYPE = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".zip": "application/zip",
}


def _room_member(session: Session, room: FocusRoom, user: User) -> FocusMember:
    """必须是房间成员才能发消息、看附件。"""
    member = session.exec(
        select(FocusMember).where(
            FocusMember.room_id == room.id, FocusMember.user_id == user.id
        )
    ).first()
    if member is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "先加入这个自习室才能发言")
    return member


def _message_payload(row: RoomMessage, username: str) -> dict:
    return {
        "id": row.id,
        "username": username,
        "content": row.content,
        "kind": row.kind or "text",
        "file_name": row.file_name,
        "file_size": row.file_size,
        "created_at": row.created_at,
    }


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
    save_setting(session, user.id, LAST_ROOM_KEY, room.code)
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
    # 记在账号上而不是浏览器里：换设备、换网址（隧道地址每次不同）都能回到同一个房间
    save_setting(session, user.id, LAST_ROOM_KEY, room.code)
    session.commit()
    return _room_payload(session, room)


@router.get("/last-room")
def read_last_room(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    """上次待过的自习室。房间没了或已关闭就返回空，前端会清掉本地记录。"""
    code = get_setting(session, user.id, LAST_ROOM_KEY)
    if not code:
        return {"code": None, "title": None}

    room = session.exec(select(FocusRoom).where(FocusRoom.code == code)).first()
    if room is None or room.closed:
        return {"code": None, "title": None}

    member = session.exec(
        select(FocusMember).where(
            FocusMember.room_id == room.id, FocusMember.user_id == user.id
        )
    ).first()
    if member is None:
        return {"code": None, "title": None}

    return {"code": room.code, "title": room.title}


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
    return _message_payload(message, user.username)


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
        _message_payload(row, users[row.user_id].username if row.user_id in users else "同学")
        for row in rows
    ]


@router.post(
    "/rooms/{code}/messages/upload",
    response_model=RoomMessageRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_room_file(
    code: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    """自习室发图片或文档。图片单独限制 5MB，其它文档 20MB。"""
    room = _room_or_404(session, code)
    if room.closed:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "这个自习室已经关闭")
    _room_member(session, room, user)

    filename = (file.filename or "unnamed").strip() or "unnamed"
    suffix = Path(filename).suffix.lower()
    if suffix in ROOM_IMAGE_EXT:
        kind = "image"
        limit = ROOM_IMAGE_MAX
    elif suffix in ROOM_FILE_EXT:
        kind = "file"
        limit = ROOM_FILE_MAX
    else:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"不支持的文件类型：{suffix or '无扩展名'}",
        )

    data = await file.read()
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "文件是空的")
    if len(data) > limit:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"文件超过 {limit // (1024 * 1024)} MB 上限",
        )

    uploads_dir = settings.uploads_dir
    uploads_dir.mkdir(parents=True, exist_ok=True)
    storage_name = f"room-{uuid4().hex}{suffix}"
    (uploads_dir / storage_name).write_bytes(data)

    message = RoomMessage(
        room_id=room.id,
        user_id=user.id,
        content=filename[:200],
        kind=kind,
        file_name=filename[:200],
        file_size=len(data),
        storage_name=storage_name,
    )
    session.add(message)
    session.commit()
    session.refresh(message)
    return _message_payload(message, user.username)


@router.get("/rooms/{code}/messages/{message_id}/file")
def download_room_file(
    code: str,
    message_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> FileResponse:
    """下载自习室里的附件。只有房间成员能取。"""
    room = _room_or_404(session, code)
    _room_member(session, room, user)

    message = session.get(RoomMessage, message_id)
    if message is None or message.room_id != room.id or not message.storage_name:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "附件不存在")

    path = settings.uploads_dir / message.storage_name
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "附件已被清理")

    suffix = Path(message.storage_name).suffix.lower()
    return FileResponse(
        path,
        media_type=ROOM_MEDIA_TYPE.get(suffix, "application/octet-stream"),
        filename=message.file_name or "附件",
    )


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

"""好友：按用户名找人、发申请、同意后一对一私聊。"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlmodel import Session, select

from ..auth import get_current_user
from ..db import get_session
from ..models import DirectMessage, Friendship, User, utcnow
from ..schemas_friends import (
    DirectMessageCreate,
    DirectMessageRead,
    FriendRequestCreate,
    FriendRequestRead,
    FriendSearchHit,
    FriendSummary,
    FriendsOverview,
)

router = APIRouter(prefix="/api/friends", tags=["friends"])

MAX_SEARCH = 10


def _find_user(session: Session, username: str) -> User | None:
    return session.exec(select(User).where(User.username == username)).first()


def _pair(session: Session, a: int, b: int) -> Friendship | None:
    """查两个人之间的那条关系记录，不管是谁发给谁的。"""
    return session.exec(
        select(Friendship).where(
            or_(
                (Friendship.user_id == a) & (Friendship.friend_id == b),
                (Friendship.user_id == b) & (Friendship.friend_id == a),
            )
        )
    ).first()


def _require_friend(session: Session, me: int, other: int) -> None:
    row = _pair(session, me, other)
    if row is None or row.status != "accepted":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "还不是好友")


def _message_payload(row: DirectMessage, username: str) -> dict:
    return {
        "id": row.id,
        "from_id": row.from_id,
        "to_id": row.to_id,
        "username": username,
        "content": row.content,
        "created_at": row.created_at,
    }


@router.get("", response_model=FriendsOverview)
def overview(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    rows = session.exec(
        select(Friendship).where(
            or_(Friendship.user_id == user.id, Friendship.friend_id == user.id)
        )
    ).all()

    accepted = [row for row in rows if row.status == "accepted"]
    pending = [row for row in rows if row.status == "pending" and row.friend_id == user.id]

    people: dict[int, User] = {}
    ids = {row.user_id for row in accepted} | {row.friend_id for row in accepted}
    ids |= {row.user_id for row in pending}
    ids.discard(user.id)
    if ids:
        for person in session.exec(select(User).where(User.id.in_(ids))).all():
            people[person.id] = person

    friends: list[dict] = []
    for row in accepted:
        other_id = row.friend_id if row.user_id == user.id else row.user_id
        person = people.get(other_id)
        if person is None:
            continue

        unread = session.exec(
            select(DirectMessage).where(
                DirectMessage.from_id == other_id,
                DirectMessage.to_id == user.id,
                DirectMessage.read_at == None,  # noqa: E711
            )
        ).all()
        last = session.exec(
            select(DirectMessage)
            .where(
                or_(
                    (DirectMessage.from_id == user.id) & (DirectMessage.to_id == other_id),
                    (DirectMessage.from_id == other_id) & (DirectMessage.to_id == user.id),
                )
            )
            .order_by(DirectMessage.id.desc())
            .limit(1)
        ).first()

        friends.append(
            {
                "user_id": other_id,
                "username": person.username,
                "unread": len(unread),
                "last_message": last.content if last else None,
                "last_at": last.created_at if last else None,
            }
        )

    friends.sort(key=lambda item: item["last_at"] or datetime.min, reverse=True)

    requests: list[dict] = []
    for row in pending:
        person = people.get(row.user_id)
        if person is None:
            continue
        requests.append(
            {
                "id": row.id,
                "user_id": person.id,
                "username": person.username,
                "created_at": row.created_at,
            }
        )

    return {"friends": friends, "requests": requests}


@router.get("/search", response_model=list[FriendSearchHit])
def search(
    q: str = Query(min_length=1, max_length=32),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    """按用户名精确找人。搜不到就是没人叫这个名字，不做模糊匹配。"""
    name = q.strip()
    rows = session.exec(
        select(User).where(User.username.contains(name)).limit(MAX_SEARCH)
    ).all()

    hits: list[dict] = []
    for person in rows:
        if person.id == user.id:
            relation = "self"
        else:
            pair = _pair(session, user.id, person.id)
            if pair is None:
                relation = "none"
            elif pair.status == "accepted":
                relation = "friend"
            elif pair.user_id == user.id:
                relation = "sent"
            else:
                relation = "received"
        hits.append(
            {"user_id": person.id, "username": person.username, "relation": relation}
        )
    return hits


@router.post("/requests", response_model=FriendRequestRead, status_code=status.HTTP_201_CREATED)
def send_request(
    payload: FriendRequestCreate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    target = _find_user(session, payload.username.strip())
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "没有这个用户")
    if target.id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "不能加自己")

    pair = _pair(session, user.id, target.id)
    if pair is not None:
        if pair.status == "accepted":
            raise HTTPException(status.HTTP_409_CONFLICT, "已经是好友了")
        if pair.user_id == user.id:
            raise HTTPException(status.HTTP_409_CONFLICT, "申请已经发出去了")
        # 对方先前发过申请，这里直接当成互相同意
        pair.status = "accepted"
        pair.updated_at = utcnow()
        session.add(pair)
        session.commit()
        return {
            "id": pair.id,
            "user_id": target.id,
            "username": target.username,
            "created_at": pair.created_at,
        }

    row = Friendship(user_id=user.id, friend_id=target.id)
    session.add(row)
    session.commit()
    session.refresh(row)
    return {
        "id": row.id,
        "user_id": target.id,
        "username": target.username,
        "created_at": row.created_at,
    }


@router.post("/requests/{request_id}/accept", status_code=status.HTTP_204_NO_CONTENT)
def accept_request(
    request_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> None:
    row = session.get(Friendship, request_id)
    if row is None or row.friend_id != user.id or row.status != "pending":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "没有这条申请")
    row.status = "accepted"
    row.updated_at = utcnow()
    session.add(row)
    session.commit()


@router.delete("/requests/{request_id}", status_code=status.HTTP_204_NO_CONTENT)
def reject_request(
    request_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> None:
    row = session.get(Friendship, request_id)
    if row is None or row.friend_id != user.id or row.status != "pending":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "没有这条申请")
    session.delete(row)
    session.commit()


@router.delete("/{friend_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_friend(
    friend_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> None:
    row = _pair(session, user.id, friend_id)
    if row is None or row.status != "accepted":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "还不是好友")
    session.delete(row)
    session.commit()


@router.get("/{friend_id}/messages", response_model=list[DirectMessageRead])
def list_messages(
    friend_id: int,
    after_id: int | None = Query(default=None, ge=0),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    _require_friend(session, user.id, friend_id)

    statement = select(DirectMessage).where(
        or_(
            (DirectMessage.from_id == user.id) & (DirectMessage.to_id == friend_id),
            (DirectMessage.from_id == friend_id) & (DirectMessage.to_id == user.id),
        )
    )
    if after_id:
        statement = statement.where(DirectMessage.id > after_id)
    rows = session.exec(statement.order_by(DirectMessage.id).limit(100)).all()

    # 打开聊天就把对方发来的未读清掉
    dirty = False
    for row in rows:
        if row.to_id == user.id and row.read_at is None:
            row.read_at = utcnow()
            session.add(row)
            dirty = True
    if dirty:
        session.commit()

    other = session.get(User, friend_id)
    name = other.username if other else "同学"
    return [
        _message_payload(row, user.username if row.from_id == user.id else name)
        for row in rows
    ]


@router.post(
    "/{friend_id}/messages",
    response_model=DirectMessageRead,
    status_code=status.HTTP_201_CREATED,
)
def send_message(
    friend_id: int,
    payload: DirectMessageCreate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    _require_friend(session, user.id, friend_id)

    row = DirectMessage(from_id=user.id, to_id=friend_id, content=payload.content)
    session.add(row)
    session.commit()
    session.refresh(row)
    return _message_payload(row, user.username)

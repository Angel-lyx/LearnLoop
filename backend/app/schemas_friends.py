from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class FriendSummary(BaseModel):
    user_id: int
    username: str
    unread: int = 0
    last_message: str | None = None
    last_at: datetime | None = None


class FriendRequestRead(BaseModel):
    id: int
    user_id: int
    username: str
    created_at: datetime


class FriendsOverview(BaseModel):
    friends: list[FriendSummary]
    requests: list[FriendRequestRead]


class FriendSearchHit(BaseModel):
    user_id: int
    username: str
    relation: Literal["self", "friend", "sent", "received", "none"]


class FriendRequestCreate(BaseModel):
    username: str = Field(min_length=1, max_length=32)

    @field_validator("username")
    @classmethod
    def _strip(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("要填用户名")
        return cleaned


class DirectMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=500)

    @field_validator("content")
    @classmethod
    def _strip(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("说点什么吧")
        return cleaned


class DirectMessageRead(BaseModel):
    id: int
    from_id: int
    to_id: int
    username: str
    content: str
    created_at: datetime

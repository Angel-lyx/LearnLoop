from datetime import datetime

from pydantic import BaseModel, Field


class RoomCreate(BaseModel):
    title: str = Field(default="自习室", max_length=60)


class RoomHeartbeat(BaseModel):
    status: str = Field(default="idle", pattern="^(focus|break|idle)$")


class RoomMemberRead(BaseModel):
    username: str
    status: str
    minutes_today: int
    is_owner: bool


class RoomRead(BaseModel):
    code: str
    title: str
    closed: bool
    members: list[RoomMemberRead]


class RoomMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=500)


class RoomMessageRead(BaseModel):
    id: int
    username: str
    content: str
    kind: str = "text"
    file_name: str | None = None
    file_size: int | None = None
    created_at: datetime

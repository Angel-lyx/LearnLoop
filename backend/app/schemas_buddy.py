from typing import Literal

from pydantic import BaseModel, Field, field_validator


class BuddyMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=500)


class BuddyRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    persona: Literal["senior", "roast", "robot"] = "senior"
    history: list[BuddyMessage] = Field(default_factory=list, max_length=8)

    @field_validator("message")
    @classmethod
    def _strip(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("说点什么吧")
        return cleaned


class BuddyReply(BaseModel):
    reply: str
    source: Literal["ai", "fallback"]

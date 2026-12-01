from datetime import date

from pydantic import BaseModel, Field


class FocusCreate(BaseModel):
    minutes: int = Field(ge=5, le=120)
    task_id: int | None = None


class FocusRead(BaseModel):
    id: int
    minutes: int
    kind: str
    day: date
    awarded: int


class FocusSummary(BaseModel):
    today_minutes: int
    week_minutes: int
    today_sessions: int
    total_minutes: int
    streak_days: int

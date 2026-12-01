from datetime import date, datetime

from pydantic import BaseModel


class PetCheckin(BaseModel):
    """打卡日期由前端传，用来容忍跨零点与客户端时区。"""

    day: date | None = None


class PetLookItem(BaseModel):
    id: str
    name: str
    unlock: int
    unlocked: bool


class PetLookUpdate(BaseModel):
    """换装：字段传 null 表示脱掉；不传则保持不变。"""

    outfit: str | None = None
    backdrop: str | None = None


class PetEvolutionItem(BaseModel):
    """一档进化：阈值、名字，以及达成时间（还没到就是 null）。"""

    tier: int
    name: str
    threshold: int
    reached_at: datetime | None = None


class PetRead(BaseModel):
    points: int
    tier: int
    tier_name: str
    next_threshold: int | None
    progress: float
    today_points: int
    daily_cap: int
    can_checkin: bool
    checked_in_today: bool
    streak_days: int
    stardust: int
    wing_lights: int
    outfit: str | None = None
    backdrop: str | None = None
    outfits: list[PetLookItem] = []
    backdrops: list[PetLookItem] = []


class PointEntryRead(BaseModel):
    rule: str
    ref_id: str
    points: int
    day: date
    created_at: datetime

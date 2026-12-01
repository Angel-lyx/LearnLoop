from pydantic import BaseModel, Field


class ArenaQuestion(BaseModel):
    key: str
    mistake_id: int
    question: str
    answer: str
    knowledge_points: list[str]


class ArenaRunCreate(BaseModel):
    correct: int = Field(ge=0, le=50)
    total: int = Field(ge=0, le=50)
    best_combo: int = Field(default=0, ge=0, le=50)
    duration_ms: int = Field(default=0, ge=0, le=3_600_000)


class ArenaRunRead(BaseModel):
    id: int
    correct: int
    total: int
    best_combo: int
    xp: int
    awarded: int

import json
import random

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlmodel import Session, select

from ..auth import get_current_user, owned
from ..db import get_session
from ..models import ArenaRun, Mistake, Subject, User
from ..schemas_arena import ArenaQuestion, ArenaRunCreate, ArenaRunRead
from ..services.pet import award_safe

router = APIRouter(prefix="/api/arena", tags=["arena"])

# 一局最多拿 40 分：答对一道 2 分，答满 20 道封顶
XP_PER_CORRECT = 2
XP_CAP = 40


def _points_of(mistake: Mistake) -> list[str]:
    try:
        parsed = json.loads(mistake.knowledge_points or "[]")
    except json.JSONDecodeError:
        return []
    return [str(item) for item in parsed] if isinstance(parsed, list) else []


def _variants_of(mistake: Mistake) -> list[dict]:
    try:
        parsed = json.loads(mistake.variants or "[]")
    except json.JSONDecodeError:
        return []
    return [item for item in parsed if isinstance(item, dict)] if isinstance(parsed, list) else []


@router.get("/questions", response_model=list[ArenaQuestion])
def list_questions(
    subject_id: int | None = None,
    count: int = Query(default=10, ge=1, le=30),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    statement = select(Mistake).where(
        Mistake.user_id == user.id, Mistake.status != "mastered"
    )
    if subject_id is not None:
        owned(session, Subject, subject_id, user, "学科不存在")
        statement = statement.where(Mistake.subject_id == subject_id)

    items: list[dict] = []
    for mistake in session.exec(statement).all():
        points = _points_of(mistake)
        variants = _variants_of(mistake)

        expanded = 0
        for index, variant in enumerate(variants):
            question = str(variant.get("question") or "").strip()
            if not question:
                continue
            expanded += 1
            items.append(
                {
                    "key": f"{mistake.id}-{index}",
                    "mistake_id": mistake.id,
                    "question": question,
                    "answer": str(variant.get("answer") or "").strip(),
                    "knowledge_points": points,
                }
            )

        # 没有变式题的错题用原题补位，保证刚录入的错题也能开一局
        if expanded == 0 and mistake.question.strip():
            items.append(
                {
                    "key": f"{mistake.id}-0",
                    "mistake_id": mistake.id,
                    "question": mistake.question.strip(),
                    "answer": mistake.answer.strip(),
                    "knowledge_points": points,
                }
            )

    random.shuffle(items)
    return items[:count]


@router.post(
    "/runs", response_model=ArenaRunRead, status_code=status.HTTP_201_CREATED
)
def save_run(
    payload: ArenaRunCreate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    if payload.correct > payload.total:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "答对数不能超过总题数"
        )

    xp = min(XP_CAP, payload.correct * XP_PER_CORRECT)
    run = ArenaRun(
        user_id=user.id,
        correct=payload.correct,
        total=payload.total,
        best_combo=payload.best_combo,
        duration_ms=payload.duration_ms,
        xp=xp,
    )
    session.add(run)
    session.flush()

    awarded = award_safe(session, user.id, "arena", str(run.id), amount=xp)

    session.commit()
    session.refresh(run)
    return {
        "id": run.id,
        "correct": run.correct,
        "total": run.total,
        "best_combo": run.best_combo,
        "xp": run.xp,
        "awarded": awarded,
    }

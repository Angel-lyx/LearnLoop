import json
import random

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, select

from ..auth import get_current_user
from ..db import get_session
from ..models import Mistake, User

router = APIRouter(prefix="/api/arcade", tags=["arcade"])

MAX_PAIRS = 8
MAX_ROUNDS = 10


def _points_of(mistake: Mistake) -> list[str]:
    try:
        parsed = json.loads(mistake.knowledge_points or "[]")
    except json.JSONDecodeError:
        return []
    return [str(item).strip() for item in parsed if str(item).strip()] if isinstance(parsed, list) else []


def _label(mistake: Mistake) -> str:
    points = _points_of(mistake)
    return points[0] if points else (mistake.question.strip()[:30] or "错题")


@router.get("/pairs")
def pairs(
    count: int = Query(default=MAX_PAIRS, ge=2, le=MAX_PAIRS),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    """知识配对：一个知识点配一道带着它的错题。只取幂等、无歧义的单知识点错题。"""
    mistakes = session.exec(
        select(Mistake).where(
            Mistake.user_id == user.id, Mistake.status != "mastered"
        )
    ).all()

    seen: dict[str, dict] = {}
    for mistake in mistakes:
        points = _points_of(mistake)
        if len(points) != 1 or points[0] in seen:
            continue
        if not mistake.question.strip():
            continue
        seen[points[0]] = {
            "key": f"m{mistake.id}",
            "term": points[0],
            "hint": mistake.question.strip()[:40],
        }
        if len(seen) >= count:
            break

    return list(seen.values())


@router.get("/odd")
def odd(
    rounds: int = Query(default=MAX_ROUNDS, ge=1, le=MAX_ROUNDS),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    """找出异类：三张卡来自同一学科，一张来自别的学科。"""
    mistakes = session.exec(
        select(Mistake).where(
            Mistake.user_id == user.id, Mistake.status != "mastered"
        )
    ).all()

    groups: dict[int, list[Mistake]] = {}
    for mistake in mistakes:
        groups.setdefault(mistake.subject_id, []).append(mistake)

    result: list[dict] = []
    for subject_id, group in groups.items():
        if len(group) < 3:
            continue
        others = [
            row
            for other_id, rows in groups.items()
            if other_id != subject_id
            for row in rows
        ]
        if not others:
            continue

        for _ in range(3):
            if len(result) >= rounds:
                break
            three = random.sample(group, 3)
            outsider = random.choice(others)
            cards = [
                {"key": f"m{row.id}", "text": _label(row)} for row in three
            ] + [{"key": f"m{outsider.id}", "text": _label(outsider)}]
            random.shuffle(cards)
            result.append({"cards": cards, "answer_key": f"m{outsider.id}"})

        if len(result) >= rounds:
            break

    return result

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlmodel import Session, select

from ..auth import get_current_user
from ..db import get_session
from ..models import PointEntry, User, utcnow
from ..schemas_pet import (
    PetCheckin,
    PetEvolutionItem,
    PetLookUpdate,
    PetRead,
    PointEntryRead,
)
from ..services import pet as pet_service
from ..services import pet_looks

router = APIRouter(prefix="/api/pet", tags=["pet"])

# 允许补昨天的卡：跨零点、客户端时区与服务器不一致时都用得上
CHECKIN_GRACE_DAYS = 1


def _studied_today(session: Session, user_id: int, day: date) -> bool:
    return (
        session.exec(
            select(PointEntry.id).where(
                PointEntry.user_id == user_id,
                PointEntry.rule == "task",
                PointEntry.day == day,
            )
        ).first()
        is not None
    )


def _payload(session: Session, user: User) -> dict:
    pet = pet_service.get_or_create_pet(session, user.id)
    today = date.today()
    stardust = pet_service.stardust_for(pet.points)
    looks = pet_looks.catalog(pet.points)
    return {
        "points": pet.points,
        "tier": pet.tier,
        "tier_name": pet_service.tier_name(pet.tier),
        "next_threshold": pet_service.next_threshold(pet.tier),
        "progress": pet_service.progress_of(pet.points, pet.tier),
        "today_points": pet_service.day_total(session, user.id, today),
        "daily_cap": pet_service.DAILY_CAP,
        "can_checkin": pet.last_checkin_on != today
        and _studied_today(session, user.id, today),
        "checked_in_today": pet.last_checkin_on == today,
        "streak_days": pet.streak_days,
        "stardust": stardust,
        "wing_lights": pet_service.wing_lights(stardust),
        "outfit": pet.outfit,
        "backdrop": pet.backdrop,
        "outfits": looks["outfit"],
        "backdrops": looks["backdrop"],
    }


@router.get("", response_model=PetRead)
def read_pet(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    # 启程礼包在这里惰性发放：只发一次，没历史的新账号会留一条 0 分流水作标记
    pet_service.grant_welcome(session, user.id)
    payload = _payload(session, user)
    session.commit()
    return payload


@router.post("/checkin", response_model=PetRead)
def do_checkin(
    payload: PetCheckin | None = None,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    today = date.today()
    day = (payload.day if payload else None) or today
    if day > today or (today - day).days > CHECKIN_GRACE_DAYS:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "只能打今天或昨天的卡"
        )

    pet_service.grant_welcome(session, user.id)
    ok, message = pet_service.checkin(session, user.id, day)
    if not ok:
        raise HTTPException(status.HTTP_409_CONFLICT, message)

    result = _payload(session, user)
    session.commit()
    return result


@router.put("/look", response_model=PetRead)
def update_look(
    payload: PetLookUpdate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    """换装。只写 UserPet 的两个字段；解锁状态每次按积分现算。"""
    pet = pet_service.get_or_create_pet(session, user.id)

    if payload.outfit is not None:
        if not pet_looks.is_known("outfit", payload.outfit):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "没有这件衣服")
        if not pet_looks.is_unlocked(pet.points, "outfit", payload.outfit):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "积分还不够，再攒攒")
        pet.outfit = payload.outfit
    if "outfit" in payload.model_fields_set and payload.outfit is None:
        pet.outfit = None

    if payload.backdrop is not None:
        if not pet_looks.is_known("backdrop", payload.backdrop):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "没有这个背景")
        if not pet_looks.is_unlocked(pet.points, "backdrop", payload.backdrop):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "积分还不够，再攒攒")
        pet.backdrop = payload.backdrop
    if "backdrop" in payload.model_fields_set and payload.backdrop is None:
        pet.backdrop = None

    pet.updated_at = utcnow()
    session.add(pet)
    result = _payload(session, user)
    session.commit()
    return result


@router.get("/evolution", response_model=list[PetEvolutionItem])
def read_evolution(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    """五档进化路线，附带每档达成时间（从积分流水反推）。"""
    return pet_service.evolution(session, user.id)


@router.get("/ledger", response_model=list[PointEntryRead])
def read_ledger(
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    rows = session.exec(
        select(PointEntry)
        .where(PointEntry.user_id == user.id, PointEntry.points > 0)
        .order_by(PointEntry.created_at.desc(), PointEntry.id.desc())
        .limit(limit)
    ).all()
    return [
        {
            "rule": row.rule,
            "ref_id": row.ref_id,
            "points": row.points,
            "day": row.day,
            "created_at": row.created_at,
        }
        for row in rows
    ]

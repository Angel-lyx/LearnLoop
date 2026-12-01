"""学习精灵的积分规则与结算。

约定：

- 所有加分都在服务端完成，前端只读结果，改本地存储刷不了分
- 积分只增不减；单日有上限，上限是防刷，不是惩罚
- 每条流水由（账号, 规则, 引用）唯一确定，同一件事一生只发一次
"""

import logging
from datetime import date, timedelta

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from ..models import Annotation, Mistake, PointEntry, Task, UserPet, utcnow

logger = logging.getLogger(__name__)

# 五档阈值（含起点），与产品说明 §3.4 一致
TIERS = (0, 800, 1850, 3300, 5100)
TIER_NAMES = ("种子", "幼苗", "小精灵", "进阶形态", "羽化")

# 单日有效积分上限：超出不发放、不扣分，次日恢复
DAILY_CAP = 200

# 各行为单次分值
POINTS = {
    "task": 20,
    "mistake": 15,
    "annotation": 3,
    "map": 20,
    "exam": 10,
    "plan": 30,
    "course": 5,
    "bonus": 5,
    "checkin": 10,
    "streak7": 30,
    "focus": 15,
    "arena": 0,  # 按答对题数动态计算，调用时显式传 amount
}

# 同一份资料的批注积分封顶，避免一页页刷
ANNOTATION_MATERIAL_CAP = 30

# 启程礼包：老用户按历史折算，封顶 300
WELCOME_CAP = 300
WELCOME_REF = "v1"

# 羽化之后积分转为星尘，每满 1000 点亮光翼上一道纹路
STARDUST_PER_LIGHT = 1000
WING_MAX_LIGHTS = 6


def stardust_for(points: int) -> int:
    return max(points - TIERS[-1], 0)


def wing_lights(stardust: int) -> int:
    return min(WING_MAX_LIGHTS, stardust // STARDUST_PER_LIGHT)


def tier_for(points: int) -> int:
    return 1 + sum(1 for threshold in TIERS[1:] if points >= threshold)


def tier_name(tier: int) -> str:
    return TIER_NAMES[min(max(tier, 1), len(TIER_NAMES)) - 1]


def next_threshold(tier: int) -> int | None:
    return TIERS[tier] if tier < len(TIERS) else None


def progress_of(points: int, tier: int) -> float:
    """当前档位内的进度，0–1；满级恒为 1。"""
    if tier >= len(TIERS):
        return 1.0
    low, high = TIERS[tier - 1], TIERS[tier]
    if high <= low:
        return 1.0
    return round(min(max((points - low) / (high - low), 0.0), 1.0), 4)


def get_or_create_pet(session: Session, user_id: int) -> UserPet:
    pet = session.get(UserPet, user_id)
    if pet is not None:
        return pet
    try:
        # 两个标签页同时首次打开时可能一起建；冲突就让先写入的那条生效
        with session.begin_nested():
            pet = UserPet(user_id=user_id)
            session.add(pet)
            session.flush()
    except IntegrityError:
        pet = session.get(UserPet, user_id)
        if pet is None:  # pragma: no cover - 约束失效时才会走到
            raise
    return pet


def day_total(session: Session, user_id: int, day: date) -> int:
    total = session.exec(
        select(func.coalesce(func.sum(PointEntry.points), 0)).where(
            PointEntry.user_id == user_id, PointEntry.day == day
        )
    ).one()
    return int(total or 0)


def _entry_exists(session: Session, user_id: int, rule: str, ref_id: str) -> bool:
    return (
        session.exec(
            select(PointEntry.id).where(
                PointEntry.user_id == user_id,
                PointEntry.rule == rule,
                PointEntry.ref_id == ref_id,
            )
        ).first()
        is not None
    )


def award(
    session: Session,
    user_id: int,
    rule: str,
    ref_id: str,
    *,
    amount: int | None = None,
    day: date | None = None,
    allow_zero: bool = False,
) -> int:
    """发一笔积分，返回实际到账数（0 表示已发过、被单日上限截断或金额为 0）。

    allow_zero 用于「启程礼包」这类需要留一条 0 分流水做已发放标记的场景。
    """
    points = POINTS.get(rule, 0) if amount is None else amount
    if points < 0:
        return 0
    day = day or date.today()

    if _entry_exists(session, user_id, rule, ref_id):
        return 0

    credit = min(points, max(DAILY_CAP - day_total(session, user_id, day), 0))
    if credit == 0 and not (allow_zero and points == 0):
        return 0

    pet = get_or_create_pet(session, user_id)
    entry = PointEntry(
        user_id=user_id, rule=rule, ref_id=ref_id, points=credit, day=day
    )
    try:
        with session.begin_nested():
            session.add(entry)
            session.flush()
    except IntegrityError:
        # 并发下另一个请求先写了同一条流水，视为已发过
        return 0

    pet.points = pet.points + credit
    pet.tier = tier_for(pet.points)
    pet.updated_at = utcnow()
    session.add(pet)
    return credit


def award_safe(
    session: Session,
    user_id: int,
    rule: str,
    ref_id: str,
    *,
    amount: int | None = None,
    day: date | None = None,
) -> int:
    """埋点专用：发分失败只记日志，绝不让主操作（勾任务、存批注）跟着失败。"""
    try:
        return award(session, user_id, rule, ref_id, amount=amount, day=day)
    except Exception:  # noqa: BLE001  积分是附加能力，不能影响主链路
        logger.exception("发放积分失败：rule=%s ref=%s", rule, ref_id)
        return 0


def award_annotation(
    session: Session, user_id: int, material_id: int, page: int
) -> int:
    """批注按页计分，同一页只算一次，单份资料封顶 30 分。"""
    prefix = f"{material_id}:"
    used = session.exec(
        select(func.coalesce(func.sum(PointEntry.points), 0)).where(
            PointEntry.user_id == user_id,
            PointEntry.rule == "annotation",
            PointEntry.ref_id.like(f"{prefix}%"),
        )
    ).one()
    room = ANNOTATION_MATERIAL_CAP - int(used or 0)
    if room <= 0:
        return 0
    return award_safe(
        session,
        user_id,
        "annotation",
        f"{prefix}{page}",
        amount=min(POINTS["annotation"], room),
    )


def grant_welcome(session: Session, user_id: int) -> int:
    """启程礼包：只发一次，按已有学习痕迹折算并封顶 300 分。

    新账号没有历史，会留下一条 0 分流水作标记，避免以后数据变多又补发一次。
    """
    done = session.exec(
        select(func.count())
        .select_from(Task)
        .where(Task.user_id == user_id, Task.done == True)  # noqa: E712
    ).one()
    mastered = session.exec(
        select(func.count())
        .select_from(Mistake)
        .where(Mistake.user_id == user_id, Mistake.status == "mastered")
    ).one()
    pages = session.exec(
        select(func.count())
        .select_from(Annotation)
        .where(Annotation.user_id == user_id)
    ).one()

    amount = min(
        WELCOME_CAP, int(done or 0) * 2 + int(mastered or 0) * 5 + int(pages or 0)
    )
    return award(
        session, user_id, "welcome", WELCOME_REF, amount=amount, allow_zero=True
    )


def streak_days(session: Session, user_id: int, day: date) -> int:
    """从 day 往前数，连续有积分流水的天数。"""
    days = set(
        session.exec(
            select(PointEntry.day).where(PointEntry.user_id == user_id).distinct()
        ).all()
    )
    count = 0
    cursor = day
    while cursor in days:
        count += 1
        cursor -= timedelta(days=1)
    return count


def checkin(session: Session, user_id: int, day: date) -> tuple[bool, str]:
    """打卡。必须先完成至少一个任务，且一天只能打一次。"""
    pet = get_or_create_pet(session, user_id)
    if pet.last_checkin_on == day:
        return False, "今天已经打过卡了"

    studied = session.exec(
        select(PointEntry.id).where(
            PointEntry.user_id == user_id,
            PointEntry.rule == "task",
            PointEntry.day == day,
        )
    ).first()
    if studied is None:
        return False, "今天还没有完成任何任务，先勾掉一个再来打卡"

    award_safe(session, user_id, "checkin", day.isoformat(), day=day)

    pet.last_checkin_on = day
    pet.streak_days = streak_days(session, user_id, day)
    pet.updated_at = utcnow()
    session.add(pet)

    if pet.streak_days and pet.streak_days % 7 == 0:
        award_safe(session, user_id, "streak7", day.isoformat(), day=day)

    return True, "打卡成功"

def evolution(session: Session, user_id: int) -> list[dict]:
    """从积分流水反推每一档达成的日期。

    不额外建表：按 created_at 顺序累加 points，第一次跨过阈值的那笔流水
    的时间就是「进化时间」。老用户也能立刻看到完整历史。
    """
    rows = session.exec(
        select(PointEntry)
        .where(PointEntry.user_id == user_id, PointEntry.points > 0)
        .order_by(PointEntry.created_at, PointEntry.id)
    ).all()

    total = 0
    reached: dict[int, object] = {}
    pending = list(enumerate(TIERS[1:], start=2))  # (档位, 阈值)
    pending_index = 0

    for row in rows:
        total += row.points
        while pending_index < len(pending) and total >= pending[pending_index][1]:
            tier, _ = pending[pending_index]
            reached[tier] = row.created_at
            pending_index += 1

    return [
        {
            "tier": index + 1,
            "name": TIER_NAMES[index],
            "threshold": TIERS[index],
            "reached_at": reached.get(index + 1),
        }
        for index in range(len(TIERS))
    ]

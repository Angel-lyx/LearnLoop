"""精灵外观：衣服与背景的解锁规则。

积分只增不减，所以「解锁」不需要落库——每次按当前积分算就行；
数据库里只记用户当前穿着哪一件（UserPet.outfit / backdrop）。
"""

from typing import Literal

LookKind = Literal["outfit", "backdrop"]

OUTFITS: tuple[dict, ...] = (
    {"id": "scarf", "name": "毛线围巾", "unlock": 60},
    {"id": "cape", "name": "小披风", "unlock": 240},
    {"id": "hoodie", "name": "连帽衫", "unlock": 600},
)

BACKDROPS: tuple[dict, ...] = (
    {"id": "desk", "name": "书桌晨光", "unlock": 120},
    {"id": "night", "name": "夜灯星空", "unlock": 360},
    {"id": "sakura", "name": "樱花午后", "unlock": 900},
)

_CATALOG: dict[str, tuple[dict, ...]] = {"outfit": OUTFITS, "backdrop": BACKDROPS}


def items(kind: LookKind) -> tuple[dict, ...]:
    return _CATALOG[kind]


def catalog(points: int) -> dict[str, list[dict]]:
    """把目录连同「是否已解锁」一起给出，前端直接照着渲染。"""
    return {
        kind: [
            {
                "id": item["id"],
                "name": item["name"],
                "unlock": item["unlock"],
                "unlocked": points >= item["unlock"],
            }
            for item in items(kind)
        ]
        for kind in ("outfit", "backdrop")
    }


def is_known(kind: LookKind, item_id: str) -> bool:
    return any(item["id"] == item_id for item in items(kind))


def is_unlocked(points: int, kind: LookKind, item_id: str) -> bool:
    for item in items(kind):
        if item["id"] == item_id:
            return points >= item["unlock"]
    return False

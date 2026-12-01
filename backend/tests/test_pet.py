"""学习精灵：积分发放、幂等、单日上限、打卡与隔离。"""

from datetime import date, timedelta

from app.services.pet import stardust_for, tier_for, wing_lights

TODAY = date.today().isoformat()


def _pet(client) -> dict:
    response = client.get("/api/pet")
    assert response.status_code == 200, response.text
    return response.json()


def _create_task(client, title: str = "复习极限") -> dict:
    response = client.post(
        "/api/tasks", json={"title": title, "due_date": TODAY}
    )
    assert response.status_code == 201, response.text
    return response.json()


def _complete_task(client, title: str = "复习极限") -> dict:
    task = _create_task(client, title)
    updated = client.patch(f"/api/tasks/{task['id']}", json={"done": True})
    assert updated.status_code == 200, updated.text
    return task


def test_new_account_starts_as_seed(client):
    pet = _pet(client)
    assert pet["points"] == 0
    assert pet["tier"] == 1
    assert pet["tier_name"] == "种子"
    assert pet["progress"] == 0.0
    assert pet["can_checkin"] is False
    assert pet["checked_in_today"] is False
    assert pet["stardust"] == 0
    assert pet["wing_lights"] == 0


def test_completing_task_awards_points(client):
    _pet(client)  # 先打开一次，把启程礼包锁定为 0
    _complete_task(client)
    pet = _pet(client)
    assert pet["points"] == 20
    assert pet["today_points"] == 20
    assert pet["can_checkin"] is True


def test_reopening_task_does_not_farm_points(client):
    _pet(client)
    task = _complete_task(client)
    client.patch(f"/api/tasks/{task['id']}", json={"done": False})
    client.patch(f"/api/tasks/{task['id']}", json={"done": True})
    assert _pet(client)["points"] == 20


def test_checkin_requires_a_completed_task(client):
    _pet(client)

    blocked = client.post("/api/pet/checkin", json={})
    assert blocked.status_code == 409
    assert _pet(client)["points"] == 0

    _complete_task(client)
    ok = client.post("/api/pet/checkin", json={})
    assert ok.status_code == 200, ok.text
    assert ok.json()["points"] == 30
    assert ok.json()["checked_in_today"] is True
    assert ok.json()["can_checkin"] is False

    again = client.post("/api/pet/checkin", json={})
    assert again.status_code == 409
    assert _pet(client)["points"] == 30


def test_checkin_rejects_far_future_day(client):
    _pet(client)
    _complete_task(client)
    future = (date.today() + timedelta(days=3)).isoformat()
    response = client.post("/api/pet/checkin", json={"day": future})
    assert response.status_code == 422


def test_daily_cap_stops_at_200(client):
    _pet(client)
    for index in range(11):
        _complete_task(client, f"任务 {index}")

    pet = _pet(client)
    assert pet["today_points"] == 200
    assert pet["points"] == 200


def test_mastering_mistake_awards_once(client, subject):
    _pet(client)
    created = client.post(
        f"/api/subjects/{subject['id']}/mistakes",
        json={"question": "求极限 lim(x->0) sin(x)/x", "answer": "1"},
    )
    assert created.status_code == 201, created.text
    mistake_id = created.json()["id"]

    client.patch(f"/api/mistakes/{mistake_id}", json={"status": "mastered"})
    client.patch(f"/api/mistakes/{mistake_id}", json={"status": "unmastered"})
    client.patch(f"/api/mistakes/{mistake_id}", json={"status": "mastered"})

    assert _pet(client)["points"] == 15


def test_annotation_points_are_capped_per_material(client, subject):
    _pet(client)
    upload = client.post(
        f"/api/subjects/{subject['id']}/materials",
        files={"file": ("note.pdf", b"%PDF-1.4 test", "application/pdf")},
    )
    assert upload.status_code == 201, upload.text
    material_id = upload.json()["id"]

    for page in range(1, 13):
        saved = client.put(
            f"/api/materials/{material_id}/annotations/{page}", json={"payload": "[]"}
        )
        assert saved.status_code == 200, saved.text

    # 每页 3 分，单份资料封顶 30 分：第 11、12 页不再加分
    assert _pet(client)["points"] == 30


def test_creating_map_awards_points_once(client, subject):
    _pet(client)
    created = client.post(
        f"/api/subjects/{subject['id']}/maps", json={"title": "极限导图"}
    )
    assert created.status_code == 201, created.text
    client.patch(f"/api/maps/{created.json()['id']}", json={"title": "改名"})
    assert _pet(client)["points"] == 20


def test_course_and_bonus_award_points(client):
    _pet(client)
    course = client.post(
        "/api/research/courses",
        json={"name": "高等数学", "credits": 4, "score": 90},
    )
    assert course.status_code == 201, course.text
    bonus = client.post(
        "/api/research/bonus",
        json={"dimension": "智", "title": "校级竞赛", "score": 3},
    )
    assert bonus.status_code == 201, bonus.text
    assert _pet(client)["points"] == 10


def test_plan_awards_once_per_exam(client, subject):
    _pet(client)
    exam = client.post(
        f"/api/subjects/{subject['id']}/exams",
        json={
            "title": "高数期末",
            "exam_date": (date.today() + timedelta(days=10)).isoformat(),
        },
    )
    assert exam.status_code == 201, exam.text
    exam_id = exam.json()["id"]

    first = client.post(f"/api/exams/{exam_id}/plan")
    assert first.status_code == 200, first.text
    second = client.post(f"/api/exams/{exam_id}/plan")
    assert second.status_code == 200, second.text

    # 录入考试 10 分 + 生成计划 30 分，重复生成不重复发
    assert _pet(client)["points"] == 40


def test_points_are_isolated_between_accounts(client, other_client):
    _pet(client)
    _complete_task(client)
    assert _pet(client)["points"] == 20
    assert _pet(other_client)["points"] == 0


def test_backup_keeps_pet_and_ledger(client, other_client):
    _pet(client)
    _complete_task(client)
    exported = client.get("/api/backup/export")
    assert exported.status_code == 200

    imported = other_client.post(
        "/api/backup/import",
        files={"file": ("backup.zip", exported.content, "application/zip")},
    )
    assert imported.status_code == 200, imported.text
    assert _pet(other_client)["points"] == 20


def test_welcome_bundle_grants_once_for_existing_data(client):
    _complete_task(client)
    first = _pet(client)
    # 任务 20 分 + 启程礼包按 1 个已完成任务折算 2 分
    assert first["points"] == 22

    second = _pet(client)
    assert second["points"] == 22


def test_ledger_hides_zero_point_marker(client):
    _pet(client)  # 新账号的启程礼包是 0 分，只留标记，不该出现在明细里
    response = client.get("/api/pet/ledger")
    assert response.status_code == 200
    assert response.json() == []


def test_tier_thresholds():
    assert tier_for(0) == 1
    assert tier_for(799) == 1
    assert tier_for(800) == 2
    assert tier_for(1849) == 2
    assert tier_for(1850) == 3
    assert tier_for(3299) == 3
    assert tier_for(3300) == 4
    assert tier_for(5099) == 4
    assert tier_for(5100) == 5
    assert tier_for(99_999) == 5


def test_stardust_starts_after_feathered():
    assert stardust_for(0) == 0
    assert stardust_for(5099) == 0
    assert stardust_for(5100) == 0
    assert stardust_for(6200) == 1100


def test_wing_lights_every_thousand_capped_at_six():
    assert wing_lights(0) == 0
    assert wing_lights(999) == 0
    assert wing_lights(1000) == 1
    assert wing_lights(5999) == 5
    assert wing_lights(6000) == 6
    assert wing_lights(99_999) == 6

def test_look_catalog_marks_unlocked_by_points(client):
    pet = _pet(client)
    assert [item["id"] for item in pet["outfits"]] == ["scarf", "cape", "hoodie"]
    assert all(item["unlocked"] is False for item in pet["outfits"])
    assert all(item["unlocked"] is False for item in pet["backdrops"])
    assert pet["outfit"] is None
    assert pet["backdrop"] is None


def test_cannot_wear_locked_look(client):
    response = client.put("/api/pet/look", json={"outfit": "scarf"})
    assert response.status_code == 403


def test_unknown_look_is_404(client):
    response = client.put("/api/pet/look", json={"outfit": "tuxedo"})
    assert response.status_code == 404


def test_wear_and_remove_look_after_unlock(client):
    # 攒够 60 分（每完成一个任务 20 分）
    for index in range(3):
        _complete_task(client, f"任务{index}")
    pet = _pet(client)
    assert pet["points"] >= 60
    assert next(item for item in pet["outfits"] if item["id"] == "scarf")["unlocked"] is True

    worn = client.put("/api/pet/look", json={"outfit": "scarf"})
    assert worn.status_code == 200, worn.text
    assert worn.json()["outfit"] == "scarf"
    assert _pet(client)["outfit"] == "scarf"

    # 只传 backdrop 不改 outfit
    other = client.put("/api/pet/look", json={"backdrop": None})
    assert other.status_code == 200
    assert other.json()["outfit"] == "scarf"

    removed = client.put("/api/pet/look", json={"outfit": None})
    assert removed.status_code == 200
    assert removed.json()["outfit"] is None


def test_evolution_lists_five_tiers(client):
    rows = client.get("/api/pet/evolution").json()
    assert [row["tier"] for row in rows] == [1, 2, 3, 4, 5]
    assert [row["name"] for row in rows] == ["种子", "幼苗", "小精灵", "进阶形态", "羽化"]
    assert [row["threshold"] for row in rows] == [0, 800, 1850, 3300, 5100]
    assert all(row["reached_at"] is None for row in rows)


def test_evolution_records_reached_time(client):
    from datetime import date, timedelta

    from app.db import get_session
    from app.models import PointEntry, UserPet

    _pet(client)
    user_id = client.get("/api/auth/me").json()["user"]["id"]
    session = next(client.app.dependency_overrides[get_session]())
    try:
        row = session.get(UserPet, user_id)
        row.points = 900
        session.add(row)
        # 两天各记一笔，累计 900 分，跨过 800 的阈值
        session.add(
            PointEntry(
                user_id=user_id,
                rule="evo-a",
                ref_id="a",
                points=500,
                day=date.today() - timedelta(days=2),
            )
        )
        session.add(
            PointEntry(
                user_id=user_id,
                rule="evo-b",
                ref_id="b",
                points=400,
                day=date.today() - timedelta(days=1),
            )
        )
        session.commit()
    finally:
        session.close()

    rows = client.get("/api/pet/evolution").json()
    assert rows[0]["reached_at"] is None
    assert rows[1]["reached_at"] is not None
    assert rows[2]["reached_at"] is None

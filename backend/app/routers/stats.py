"""学期年报：把散落在各表里的学习痕迹汇总成一组数字。

只读聚合，不落缓存表；所有统计都按 user_id 过滤，跨账号不会串。
"""

from collections import Counter
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlmodel import Session, select

from ..auth import get_current_user
from ..db import get_session
from ..models import (
    Annotation,
    Exam,
    FocusSession,
    Material,
    Mistake,
    Subject,
    Task,
    User,
)

router = APIRouter(prefix="/api/stats", tags=["stats"])

NIGHT_START_HOUR = 23
NIGHT_END_HOUR = 3


def semester_start(day: date) -> date:
    """按国内学期估算起点：9 月开学，2 月春季学期。"""
    if day.month >= 8:
        return date(day.year, 9, 1)
    if day.month >= 2:
        return date(day.year, 2, 1)
    return date(day.year - 1, 9, 1)


def _in_range(moment: datetime | None, start: date, end: date) -> bool:
    return moment is not None and start <= moment.date() <= end


def _streak(days: set[date]) -> int:
    best = 0
    run = 0
    previous: date | None = None
    for day in sorted(days):
        run = run + 1 if previous and (day - previous).days == 1 else 1
        best = max(best, run)
        previous = day
    return best


def _night_ratio(moments: list[datetime]) -> float:
    if not moments:
        return 0.0
    night = sum(
        1
        for moment in moments
        if moment.hour >= NIGHT_START_HOUR or moment.hour < NIGHT_END_HOUR
    )
    return round(night / len(moments), 3)


@router.get("/calendar")
def calendar(
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    """按月给出「做过什么」与「计划做什么」，前端按日期填格子。"""
    today = date.today()
    if month:
        year, month_number = (int(part) for part in month.split("-"))
        if not 1 <= month_number <= 12:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "月份不合法")
        start = date(year, month_number, 1)
    else:
        start = today.replace(day=1)

    end = (start + timedelta(days=32)).replace(day=1) - timedelta(days=1)

    days: dict[str, dict] = {}

    def slot(day: date) -> dict:
        key = day.isoformat()
        if key not in days:
            days[key] = {
                "date": key,
                "tasks_done": 0,
                "tasks_planned": 0,
                "annotations": 0,
                "mistakes": 0,
                "focus_minutes": 0,
                "exams": [],
                "entries": [],
            }
        return days[key]

    for task in session.exec(select(Task).where(Task.user_id == user.id)).all():
        if start <= task.due_date <= end:
            entry = slot(task.due_date)
            if task.done:
                entry["tasks_done"] += 1
            entry["tasks_planned"] += 1
            entry["entries"].append(
                {"type": "task", "id": task.id, "title": task.title, "done": task.done}
            )

    for annotation in session.exec(
        select(Annotation).where(Annotation.user_id == user.id)
    ).all():
        day = annotation.updated_at.date()
        if start <= day <= end:
            slot(day)["annotations"] += 1

    for mistake in session.exec(
        select(Mistake).where(Mistake.user_id == user.id)
    ).all():
        day = mistake.created_at.date()
        if start <= day <= end:
            entry = slot(day)
            entry["mistakes"] += 1
            entry["entries"].append(
                {"type": "mistake", "title": mistake.question.strip()[:40] or "错题"}
            )

    for focus in session.exec(
        select(FocusSession).where(
            FocusSession.user_id == user.id, FocusSession.kind == "focus"
        )
    ).all():
        if start <= focus.day <= end:
            slot(focus.day)["focus_minutes"] += focus.minutes

    for exam in session.exec(select(Exam).where(Exam.user_id == user.id)).all():
        if start <= exam.exam_date <= end:
            entry = slot(exam.exam_date)
            entry["exams"].append(
                {"title": exam.title, "subject_id": exam.subject_id}
            )
            entry["entries"].append(
                {"type": "exam", "id": exam.id, "title": exam.title}
            )

    # 批注与专注是累积量，聚合成一条，避免一天几十条把面板刷爆
    for entry in days.values():
        if entry["annotations"]:
            entry["entries"].append(
                {"type": "annotation", "count": entry["annotations"]}
            )
        if entry["focus_minutes"]:
            entry["entries"].append(
                {"type": "focus", "minutes": entry["focus_minutes"]}
            )
        order = {"exam": 0, "task": 1, "mistake": 2, "annotation": 3, "focus": 4}
        entry["entries"].sort(key=lambda item: order.get(item["type"], 9))

    return {
        "month": start.strftime("%Y-%m"),
        "today": today.isoformat(),
        "start": start.isoformat(),
        "end": end.isoformat(),
        "days": days,
    }


@router.get("/galaxy")
def galaxy(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    """学科星系的节点与连线：学科是恒星，资料与错题是环绕它的卫星。"""
    subjects = session.exec(
        select(Subject).where(Subject.user_id == user.id)
    ).all()
    materials = session.exec(
        select(Material).where(Material.user_id == user.id)
    ).all()
    mistakes = session.exec(
        select(Mistake).where(Mistake.user_id == user.id)
    ).all()

    by_subject: Counter[int] = Counter(row.subject_id for row in materials)
    nodes: list[dict] = []
    links: list[dict] = []

    for subject in subjects:
        nodes.append(
            {
                "id": f"s{subject.id}",
                "type": "subject",
                "label": subject.name,
                "subject_id": subject.id,
                "size": 18 + min(by_subject[subject.id], 6) * 3,
                "color": subject.color,
            }
        )

    # 节点太多时只保留学科层，避免低端机卡顿
    if len(subjects) + len(materials) + len(mistakes) > 150:
        return {"nodes": nodes, "links": links}

    for material in materials:
        nodes.append(
            {
                "id": f"m{material.id}",
                "type": "material",
                "label": material.title,
                "subject_id": material.subject_id,
                "size": 6 + min(material.page_count, 20) / 4,
                "color": "#8FA9D6",
            }
        )
        links.append(
            {"source": f"s{material.subject_id}", "target": f"m{material.id}"}
        )

    for mistake in mistakes:
        nodes.append(
            {
                "id": f"x{mistake.id}",
                "type": "mistake",
                "label": mistake.question[:40] or "错题",
                "subject_id": mistake.subject_id,
                "size": 5,
                "color": "#D08A7A" if mistake.status != "mastered" else "#B9C4B0",
            }
        )
        links.append(
            {"source": f"s{mistake.subject_id}", "target": f"x{mistake.id}"}
        )

    return {"nodes": nodes, "links": links}


@router.get("/wrapped")
def wrapped(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    end_day = end or date.today()
    start_day = start or semester_start(end_day)

    materials = [
        row
        for row in session.exec(select(Material).where(Material.user_id == user.id)).all()
        if _in_range(row.created_at, start_day, end_day)
    ]
    material_subject = {row.id: row.subject_id for row in materials}

    annotations = [
        row
        for row in session.exec(
            select(Annotation).where(Annotation.user_id == user.id)
        ).all()
        if _in_range(row.updated_at, start_day, end_day)
    ]

    mistakes = [
        row
        for row in session.exec(select(Mistake).where(Mistake.user_id == user.id)).all()
        if _in_range(row.created_at, start_day, end_day)
    ]

    tasks = [
        row
        for row in session.exec(select(Task).where(Task.user_id == user.id)).all()
        if _in_range(row.created_at, start_day, end_day)
    ]
    exams = [
        row
        for row in session.exec(select(Exam).where(Exam.user_id == user.id)).all()
        if _in_range(row.created_at, start_day, end_day)
    ]

    subjects = {
        row.id: row
        for row in session.exec(select(Subject).where(Subject.user_id == user.id)).all()
    }

    # 学科得分：完成任务 ×3 + 已掌握错题 ×2 + 批注页 ×1
    scores: Counter[int] = Counter()
    for task in tasks:
        if task.done and task.subject_id is not None:
            scores[task.subject_id] += 3
    for mistake in mistakes:
        if mistake.status == "mastered":
            scores[mistake.subject_id] += 2
    for annotation in annotations:
        subject_id = material_subject.get(annotation.material_id)
        if subject_id is not None:
            scores[subject_id] += 1

    top_subject = None
    if scores:
        subject_id, score = scores.most_common(1)[0]
        subject = subjects.get(subject_id)
        if subject is not None:
            top_subject = {"name": subject.name, "score": score}

    unmastered: Counter[int] = Counter()
    for mistake in mistakes:
        if mistake.status != "mastered":
            unmastered[mistake.subject_id] += 1

    weak_subject = None
    if unmastered:
        subject_id, count = unmastered.most_common(1)[0]
        subject = subjects.get(subject_id)
        if subject is not None:
            weak_subject = {"name": subject.name, "unmastered": count}

    moments = (
        [row.updated_at for row in annotations]
        + [row.created_at for row in mistakes]
        + [row.created_at for row in tasks]
        + [row.created_at for row in materials]
        + [row.created_at for row in exams]
    )
    active_days = {moment.date() for moment in moments}

    pages = sum(row.page_count for row in materials)
    mastered = sum(1 for row in mistakes if row.status == "mastered")
    done = sum(1 for row in tasks if row.done)

    return {
        "range": {"start": start_day.isoformat(), "end": end_day.isoformat()},
        "materials": len(materials),
        "pages": pages,
        "annotated_pages": len(annotations),
        "mistakes": len(mistakes),
        "mastered": mastered,
        "tasks_done": done,
        "active_days": len(active_days),
        "longest_streak": _streak(active_days),
        "night_ratio": _night_ratio(moments),
        "top_subject": top_subject,
        "weak_subject": weak_subject,
        "empty": not moments and done == 0,
    }

from datetime import date, datetime, timezone

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(SQLModel, table=True):
    """账号。所有业务数据都通过 user_id 归属到某个账号。"""

    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(index=True, unique=True, min_length=3, max_length=40)
    password_hash: str = Field(max_length=255)
    created_at: datetime = Field(default_factory=utcnow)
    last_login_at: datetime | None = Field(default=None)


class UserSession(SQLModel, table=True):
    """登录会话。只保存令牌的哈希，数据库泄露也拿不到可用 Cookie。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    token_hash: str = Field(index=True, unique=True, max_length=64)
    created_at: datetime = Field(default_factory=utcnow)
    expires_at: datetime


class Subject(SQLModel, table=True):
    """学科。所有资料、错题、导图、考试都挂在学科下面。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    name: str = Field(index=True, min_length=1, max_length=50)
    color: str = Field(default="#4F7CFF", max_length=20)
    icon: str = Field(default="book", max_length=32)
    archived: bool = Field(default=False)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Material(SQLModel, table=True):
    """资料。原始文件落盘，数据库只保存元信息。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    subject_id: int = Field(index=True, foreign_key="subject.id")
    title: str = Field(max_length=200)
    filename: str = Field(max_length=200)
    kind: str = Field(max_length=16)
    size: int = Field(default=0, ge=0)
    storage_name: str = Field(max_length=120)
    page_count: int = Field(default=1, ge=1)
    created_at: datetime = Field(default_factory=utcnow)


class Annotation(SQLModel, table=True):
    """某个资料某一页的批注快照（fabric.js 序列化后的 JSON）。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    material_id: int = Field(index=True, foreign_key="material.id")
    page: int = Field(ge=1)
    payload: str = Field(default="[]")
    updated_at: datetime = Field(default_factory=utcnow)


class Setting(SQLModel, table=True):
    """按账号隔离的键值配置，例如用户自己填写的 API Key。"""

    user_id: int = Field(primary_key=True, foreign_key="user.id")
    key: str = Field(primary_key=True, max_length=64)
    value: str = Field(default="", max_length=500)
    updated_at: datetime = Field(default_factory=utcnow)


class Mistake(SQLModel, table=True):
    """错题。AI 生成的分析与变式题以 JSON 文本保存，便于前端直接渲染。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    subject_id: int = Field(index=True, foreign_key="subject.id")
    question: str = Field(default="")
    answer: str = Field(default="")
    error_analysis: str = Field(default="")
    solution: str = Field(default="")
    knowledge_points: str = Field(default="[]")  # JSON array
    variants: str = Field(default="[]")  # JSON array of {question, answer}
    status: str = Field(default="unmastered", max_length=16)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Exam(SQLModel, table=True):
    """考试。复习计划以它为中心倒排。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    subject_id: int = Field(index=True, foreign_key="subject.id")
    title: str = Field(max_length=120)
    exam_date: date
    scope: str = Field(default="", max_length=2000)
    created_at: datetime = Field(default_factory=utcnow)


class Task(SQLModel, table=True):
    """每日任务。source=plan 由复习计划生成，manual 为手动添加，ai 为联网生成。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    subject_id: int | None = Field(default=None, index=True, foreign_key="subject.id")
    exam_id: int | None = Field(default=None, index=True, foreign_key="exam.id")
    title: str = Field(max_length=200)
    detail: str = Field(default="", max_length=600)
    resources: str = Field(default="[]")
    due_date: date = Field(index=True)
    done: bool = Field(default=False)
    source: str = Field(default="plan", max_length=16)
    created_at: datetime = Field(default_factory=utcnow)


class StudyPlan(SQLModel, table=True):
    """AI 生成的复习计划快照：每日考点速览、易错点、自测题与资料链接。

    任务本身落在 Task 表，这里保存「讲什么、怎么讲」，重新打开页面不用再花一次 token。
    """

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    exam_id: int = Field(index=True, foreign_key="exam.id")
    summary: str = Field(default="", max_length=1200)
    source_note: str = Field(default="", max_length=300)
    coverage: str = Field(default="[]")  # JSON: [{topic, date, weight}]
    days: str = Field(default="[]")  # JSON: PlanDay 列表
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class MindMap(SQLModel, table=True):
    """思维导图。data 存 mind-elixir 的节点树 JSON。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    subject_id: int = Field(index=True, foreign_key="subject.id")
    title: str = Field(max_length=120)
    data: str = Field(default="{}")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Course(SQLModel, table=True):
    """必修课成绩。加权平均与 GPA 由本地计算。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    name: str = Field(max_length=120)
    credits: float = Field(gt=0, le=30)
    score: float = Field(ge=0, le=100)
    category: str = Field(default="required", max_length=16)  # required / elective
    term: str = Field(default="", max_length=40)
    created_at: datetime = Field(default_factory=utcnow)


class ScoreRule(SQLModel, table=True):
    """综测加分项模板（德智体美劳下的具体条目与分值）。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    dimension: str = Field(max_length=20)
    name: str = Field(max_length=120)
    score: float = Field(ge=0, le=100)
    created_at: datetime = Field(default_factory=utcnow)


class BonusItem(SQLModel, table=True):
    """已获得的加分材料，按维度累加。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    dimension: str = Field(max_length=20)
    title: str = Field(max_length=200)
    score: float = Field(ge=0, le=100)
    note: str = Field(default="", max_length=500)
    created_at: datetime = Field(default_factory=utcnow)


class DailyQuote(SQLModel, table=True):
    """每日一句：AI 生成的句子按「账号 + 日期」落库。

    侧栏每次进入都会读这里，所以同一天只花一次 token；没有配置 Key 或生成失败
    时不写库，改由内置句库按日期取，既不报错也不会每刷新一次就换一句。
    """

    __table_args__ = (UniqueConstraint("user_id", "day", name="uq_daily_quote_user_day"),)

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    day: date = Field(index=True)
    text: str = Field(max_length=200)
    source: str = Field(default="ai", max_length=16)  # ai / fallback
    created_at: datetime = Field(default_factory=utcnow)


class FocusRoom(SQLModel, table=True):
    """自习室。邀请靠 6 位邀请码，成员状态靠心跳维持。"""

    __table_args__ = (UniqueConstraint("code", name="uq_focus_room_code"),)

    id: int | None = Field(default=None, primary_key=True)
    owner_id: int = Field(index=True, foreign_key="user.id")
    code: str = Field(index=True, max_length=8)
    title: str = Field(default="自习室", max_length=60)
    closed: bool = Field(default=False)
    created_at: datetime = Field(default_factory=utcnow)


class FocusMember(SQLModel, table=True):
    """自习室成员与在场状态。last_seen_at 超过 90 秒即视为离开。"""

    __table_args__ = (
        UniqueConstraint("room_id", "user_id", name="uq_focus_member"),
    )

    id: int | None = Field(default=None, primary_key=True)
    room_id: int = Field(index=True, foreign_key="focusroom.id")
    user_id: int = Field(index=True, foreign_key="user.id")
    status: str = Field(default="idle", max_length=16)  # focus / break / idle
    joined_at: datetime = Field(default_factory=utcnow)
    last_seen_at: datetime = Field(default_factory=utcnow)


class RoomMessage(SQLModel, table=True):
    """自习室里的公开聊天。只保留最近的消息，房间关闭后随房间一起失效。"""

    id: int | None = Field(default=None, primary_key=True)
    room_id: int = Field(index=True, foreign_key="focusroom.id")
    user_id: int = Field(index=True, foreign_key="user.id")
    content: str = Field(max_length=500)
    # text：纯文字；image / file：带附件，content 存文件名
    kind: str = Field(default="text", max_length=8)
    file_name: str | None = Field(default=None, max_length=200)
    file_size: int | None = Field(default=None)
    storage_name: str | None = Field(default=None, max_length=64)
    created_at: datetime = Field(default_factory=utcnow)


class Friendship(SQLModel, table=True):
    """好友关系。一条记录就是一次申请，status 变成 accepted 就算成为好友。

    方向由 user_id → friend_id 固定，查询时两个方向都要匹配，
    所以唯一约束只保证「同一对人不会重复发申请」，不保证方向唯一。
    """

    __table_args__ = (
        UniqueConstraint("user_id", "friend_id", name="uq_friendship_pair"),
    )

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    friend_id: int = Field(index=True, foreign_key="user.id")
    status: str = Field(default="pending", max_length=12)  # pending / accepted
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class DirectMessage(SQLModel, table=True):
    """好友之间的私聊消息。read_at 为空表示对方还没看。"""

    id: int | None = Field(default=None, primary_key=True)
    from_id: int = Field(index=True, foreign_key="user.id")
    to_id: int = Field(index=True, foreign_key="user.id")
    content: str = Field(max_length=500)
    read_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow)


class FocusSession(SQLModel, table=True):
    """一次专注番茄。只记完成的，中途放弃的不落库。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    day: date = Field(default_factory=date.today, index=True)
    started_at: datetime = Field(default_factory=utcnow)
    minutes: int = Field(ge=5, le=120)
    kind: str = Field(default="focus", max_length=16)  # focus / break
    completed: bool = Field(default=True)
    task_id: int | None = Field(default=None, index=True, foreign_key="task.id")


class UserPet(SQLModel, table=True):
    """学习精灵的当前状态：累计积分、档位、连续天数、上次打卡日期。

    积分以 PointEntry 流水为准，这里的 points 是同一事务里维护的汇总，读取时不用再求和。
    """

    user_id: int = Field(primary_key=True, foreign_key="user.id")
    points: int = Field(default=0, ge=0)
    tier: int = Field(default=1, ge=1, le=5)
    streak_days: int = Field(default=0, ge=0)
    last_checkin_on: date | None = Field(default=None)
    # 当前穿着：解锁由积分实时判定，这里只记用户选了哪件
    outfit: str | None = Field(default=None, max_length=16)
    backdrop: str | None = Field(default=None, max_length=16)
    updated_at: datetime = Field(default_factory=utcnow)


class ArenaRun(SQLModel, table=True):
    """一次错题闯关的战绩。xp 由服务端按答对题数算，不信任前端传来的数字。"""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    correct: int = Field(default=0, ge=0)
    total: int = Field(default=0, ge=0)
    best_combo: int = Field(default=0, ge=0)
    duration_ms: int = Field(default=0, ge=0)
    xp: int = Field(default=0, ge=0)
    day: date = Field(default_factory=date.today, index=True)
    created_at: datetime = Field(default_factory=utcnow)


class PointEntry(SQLModel, table=True):
    """积分流水。唯一索引保证同一件事（同一任务、同一道错题、同一页批注）只发一次分。"""

    __table_args__ = (
        UniqueConstraint("user_id", "rule", "ref_id", name="uq_point_user_rule_ref"),
    )

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(index=True, foreign_key="user.id")
    rule: str = Field(max_length=32)
    ref_id: str = Field(max_length=64)
    points: int = Field(ge=0)
    day: date = Field(index=True)
    created_at: datetime = Field(default_factory=utcnow)

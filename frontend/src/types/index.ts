export interface AuthUser {
  id: number;
  username: string;
  created_at: string;
}

export interface AuthState {
  user: AuthUser | null;
  registration_open: boolean;
  needs_invite_code: boolean;
}

export interface DailyQuote {
  /** 服务端按北京时间算出的日期，用来判断要不要在跨零点后重新取句 */
  day: string;
  text: string;
  source: "ai" | "fallback";
}

export interface Subject {
  id: number;
  name: string;
  color: string;
  icon: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface SubjectInput {
  name: string;
  color: string;
}

export interface Material {
  id: number;
  subject_id: number;
  title: string;
  filename: string;
  kind: string;
  size: number;
  page_count: number;
  created_at: string;
}

export interface AnnotationPage {
  page: number;
  payload: string;
  updated_at: string;
}

export interface Variant {
  question: string;
  answer: string;
}

export interface Mistake {
  id: number;
  subject_id: number;
  question: string;
  answer: string;
  error_analysis: string;
  solution: string;
  knowledge_points: string[];
  variants: Variant[];
  status: "unmastered" | "mastered" | "archived" | string;
  created_at: string;
  updated_at: string;
}

export interface Analysis {
  error_analysis: string;
  solution: string;
  knowledge_points: string[];
  variants: Variant[];
}

export interface AISettings {
  configured: boolean;
  model: string;
  base_url: string;
  source: "database" | "environment" | "none";
}

export interface Exam {
  id: number;
  subject_id: number;
  title: string;
  exam_date: string;
  scope: string;
  created_at: string;
  days_left: number;
}

export interface Task {
  id: number;
  subject_id: number | null;
  exam_id: number | null;
  title: string;
  due_date: string;
  done: boolean;
  source: string;
  detail?: string;
  resources?: { title: string; url: string }[];
}

export interface PlanQuiz {
  question: string;
  answer: string;
}

export interface PlanCoverage {
  topic: string;
  date: string | null;
  /** 高频 / 中频 / 低频，模型没给时为空串 */
  weight: string;
}

export interface AIPlanDay {
  date: string;
  focus: string;
  goal: string;
  /** 考点速览：直接可背的结论、公式、判别法 */
  notes: string[];
  pitfalls: string[];
  quiz: PlanQuiz[];
  tasks: { title: string; detail: string; minutes: number }[];
  resources: { title: string; url: string }[];
}

export interface AIPlan {
  summary: string;
  /** 资料来源说明，例如「已参考 6 条网络资料」 */
  source_note: string;
  /** 考试范围 → 日期 → 考频 的覆盖表 */
  coverage: PlanCoverage[];
  days: AIPlanDay[];
  tasks: Task[];
}

export interface MindMapNode {
  id: string;
  topic: string;
  children?: MindMapNode[];
}

export interface MindMapDoc {
  id: number;
  subject_id: number;
  title: string;
  data: { nodeData: MindMapNode };
  created_at: string;
  updated_at: string;
}

export type Dimension = "德" | "智" | "体" | "美" | "劳";

export interface Course {
  id: number;
  name: string;
  credits: number;
  score: number;
  category: "required" | "elective";
  term: string;
}

export interface ScoreRule {
  id: number;
  dimension: Dimension;
  name: string;
  score: number;
}

export interface BonusItem {
  id: number;
  dimension: Dimension;
  title: string;
  score: number;
  note: string;
}

export interface ResearchOverview {
  courses: {
    count: number;
    credits: number;
    weighted_average: number;
    gpa: number;
  };
  zongce: {
    dimensions: Record<string, number>;
    total: number;
  };
  composite: {
    course_weight: number;
    course_score: number;
    zongce_score: number;
    score: number;
  };
}

export interface PetLookItem {
  id: string;
  name: string;
  unlock: number;
  unlocked: boolean;
}

export interface PetEvolutionItem {
  tier: number;
  name: string;
  threshold: number;
  reached_at: string | null;
}

export interface PetData {
  points: number;
  tier: number;
  tier_name: string;
  next_threshold: number | null;
  progress: number;
  today_points: number;
  daily_cap: number;
  can_checkin: boolean;
  checked_in_today: boolean;
  streak_days: number;
  stardust: number;
  wing_lights: number;
  outfit: string | null;
  backdrop: string | null;
  outfits: PetLookItem[];
  backdrops: PetLookItem[];
}

export interface PetPointEntry {
  rule: string;
  ref_id: string;
  points: number;
  day: string;
  created_at: string;
}

export interface FocusSummary {
  today_minutes: number;
  week_minutes: number;
  today_sessions: number;
  total_minutes: number;
  streak_days: number;
}

export interface FocusResult {
  id: number;
  minutes: number;
  kind: string;
  day: string;
  awarded: number;
}

export interface RoomMember {
  username: string;
  status: "focus" | "break" | "idle";
  minutes_today: number;
  is_owner: boolean;
}

export interface RoomState {
  code: string;
  title: string;
  closed: boolean;
  members: RoomMember[];
}

export interface RoomMessage {
  id: number;
  username: string;
  content: string;
  /** text：纯文字；image / file：带附件，content 里放文件名 */
  kind: "text" | "image" | "file";
  file_name: string | null;
  file_size: number | null;
  created_at: string;
}

export interface ArenaQuestion {
  key: string;
  mistake_id: number;
  question: string;
  answer: string;
  knowledge_points: string[];
}

export interface ArenaRunResult {
  id: number;
  correct: number;
  total: number;
  best_combo: number;
  xp: number;
  awarded: number;
}

export interface BuddyMessage {
  role: "user" | "assistant";
  content: string;
}

export interface BuddyReply {
  reply: string;
  source: "ai" | "fallback";
}

export interface FriendSummary {
  user_id: number;
  username: string;
  unread: number;
  last_message: string | null;
  last_at: string | null;
}

export interface FriendRequest {
  id: number;
  user_id: number;
  username: string;
  created_at: string;
}

export interface FriendsOverview {
  friends: FriendSummary[];
  requests: FriendRequest[];
}

export interface FriendSearchHit {
  user_id: number;
  username: string;
  relation: "self" | "friend" | "sent" | "received" | "none";
}

export interface DirectMessage {
  id: number;
  from_id: number;
  to_id: number;
  username: string;
  content: string;
  created_at: string;
}

export interface WrappedStats {
  range: { start: string; end: string };
  materials: number;
  pages: number;
  annotated_pages: number;
  mistakes: number;
  mastered: number;
  tasks_done: number;
  active_days: number;
  longest_streak: number;
  night_ratio: number;
  top_subject: { name: string; score: number } | null;
  weak_subject: { name: string; unmastered: number } | null;
  empty: boolean;
}

export interface ArcadePair {
  key: string;
  term: string;
  hint: string;
}

export interface ArcadeRound {
  cards: { key: string; text: string }[];
  answer_key: string;
}

import type { GalaxyLink, GalaxyNode } from "./galaxy";
import type { CalendarPayload } from "./calendar";
import type {
  AIPlan,
  AISettings,
  Analysis,
  AnnotationPage,
  ArcadePair,
  ArcadeRound,
  ArenaQuestion,
  ArenaRunResult,
  AuthState,
  AuthUser,
  BonusItem,
  BuddyMessage,
  BuddyReply,
  Course,
  Dimension,
  DirectMessage,
  Exam,
  FocusResult,
  FocusSummary,
  FriendRequest,
  FriendSearchHit,
  FriendsOverview,
  Material,
  MindMapDoc,
  Mistake,
  PetData,
  PetEvolutionItem,
  PetPointEntry,
  ResearchOverview,
  RoomMessage,
  RoomState,
  ScoreRule,
  Subject,
  Task,
  WrappedStats,
} from "../types";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// 会话过期时由 App 注册回调，把界面切回登录页
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function handleUnauthorized(path: string, status: number) {
  // 登录/注册接口的 401 是「密码错误」，不是会话过期
  if (status === 401 && !path.startsWith("/auth/")) unauthorizedHandler?.();
}

async function parseError(response: Response): Promise<ApiError> {
  let detail = response.statusText || "请求失败";
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") detail = body.detail;
  } catch {
    // 响应体不是 JSON 时沿用状态文本
  }
  return new ApiError(response.status, detail);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  if (!response.ok) {
    handleUnauthorized(path, response.status);
    throw await parseError(response);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

async function postFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`/api${path}`, { method: "POST", body: form });
  if (!response.ok) {
    handleUnauthorized(path, response.status);
    throw await parseError(response);
  }
  return (await response.json()) as T;
}

export const authApi = {
  me: () => api.get<AuthState>("/auth/me"),
  login: (username: string, password: string) =>
    api.post<AuthState>("/auth/login", { username, password }),
  register: (username: string, password: string, inviteCode = "") =>
    api.post<AuthState>("/auth/register", {
      username,
      password,
      invite_code: inviteCode,
    }),
  logout: () => api.post<{ ok: boolean }>("/auth/logout", {}),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<AuthState>("/auth/password", {
      current_password: currentPassword,
      new_password: newPassword,
    }),
};

export type { AuthUser };

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T = void>(path: string) => request<T>(path, { method: "DELETE" }),
};

export const materialsApi = {
  list: (subjectId: number) => api.get<Material[]>(`/subjects/${subjectId}/materials`),
  get: (materialId: number) => api.get<Material>(`/materials/${materialId}`),
  upload: (subjectId: number, file: File) =>
    postFile<Material>(`/subjects/${subjectId}/materials`, file),
  remove: (materialId: number) => api.delete(`/materials/${materialId}`),
  fileUrl: (materialId: number) => `/api/materials/${materialId}/file`,
  annotations: (materialId: number) =>
    api.get<AnnotationPage[]>(`/materials/${materialId}/annotations`),
  saveAnnotations: (materialId: number, page: number, payload: string) =>
    api.put<AnnotationPage>(`/materials/${materialId}/annotations/${page}`, { payload }),
};

export const mistakesApi = {
  list: (subjectId: number, status?: string) =>
    api.get<Mistake[]>(
      `/subjects/${subjectId}/mistakes${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),
  get: (mistakeId: number) => api.get<Mistake>(`/mistakes/${mistakeId}`),
  create: (subjectId: number, payload: unknown) =>
    api.post<Mistake>(`/subjects/${subjectId}/mistakes`, payload),
  update: (mistakeId: number, payload: unknown) =>
    api.patch<Mistake>(`/mistakes/${mistakeId}`, payload),
  remove: (mistakeId: number) => api.delete(`/mistakes/${mistakeId}`),
};

export const aiApi = {
  analyze: (question: string, answer = "") =>
    api.post<Analysis>("/ai/analyze", { question, answer }),
  transcribe: (file: File) => postFile<{ text: string }>("/ai/transcribe", file),
};

export const examsApi = {
  all: () => api.get<Exam[]>("/exams"),
  list: (subjectId: number) => api.get<Exam[]>(`/subjects/${subjectId}/exams`),
  create: (subjectId: number, payload: { title: string; exam_date: string; scope: string }) =>
    api.post<Exam>(`/subjects/${subjectId}/exams`, payload),
  remove: (examId: number) => api.delete(`/exams/${examId}`),
  plan: (examId: number) => api.post<Task[]>(`/exams/${examId}/plan`, {}),
  aiPlan: (examId: number, dailyMinutes = 60) =>
    api.post<AIPlan>(`/exams/${examId}/plan/ai`, { daily_minutes: dailyMinutes }),
  savedAiPlan: (examId: number) => api.get<AIPlan>(`/exams/${examId}/plan/ai`),
};

export const tasksApi = {
  today: (day?: string) =>
    api.get<Task[]>(`/tasks${day ? `?day=${encodeURIComponent(day)}` : ""}`),
  create: (payload: { title: string; due_date: string; subject_id?: number }) =>
    api.post<Task>("/tasks", payload),
  update: (taskId: number, payload: { done?: boolean; title?: string }) =>
    api.patch<Task>(`/tasks/${taskId}`, payload),
  remove: (taskId: number) => api.delete(`/tasks/${taskId}`),
};

export const mapsApi = {
  list: (subjectId: number) => api.get<MindMapDoc[]>(`/subjects/${subjectId}/maps`),
  create: (subjectId: number, title: string) =>
    api.post<MindMapDoc>(`/subjects/${subjectId}/maps`, { title }),
  get: (mapId: number) => api.get<MindMapDoc>(`/maps/${mapId}`),
  update: (mapId: number, payload: { title?: string; data?: unknown }) =>
    api.patch<MindMapDoc>(`/maps/${mapId}`, payload),
  remove: (mapId: number) => api.delete(`/maps/${mapId}`),
  generate: (subjectId: number) =>
    api.post<MindMapDoc>(`/subjects/${subjectId}/maps/generate`, {}),
};

export const researchApi = {
  courses: () => api.get<Course[]>("/research/courses"),
  addCourse: (payload: Omit<Course, "id">) =>
    api.post<Course>("/research/courses", payload),
  removeCourse: (courseId: number) => api.delete(`/research/courses/${courseId}`),
  rules: () => api.get<ScoreRule[]>("/research/rules"),
  addRule: (payload: { dimension: Dimension; name: string; score: number }) =>
    api.post<ScoreRule>("/research/rules", payload),
  removeRule: (ruleId: number) => api.delete(`/research/rules/${ruleId}`),
  parseRules: (text: string) =>
    api.post<RuleDraft[]>("/research/rules/parse", { text }),
  parseRulesFile: (file: File) =>
    postFile<RuleDraft[]>("/research/rules/parse-file", file),
  parseBonusFile: (file: File) =>
    postFile<RuleDraft[]>("/research/bonus/parse-file", file),
  parseCourses: (text: string) =>
    api.post<CourseDraft[]>("/research/courses/parse", { text }),
  parseCoursesFile: (file: File) =>
    postFile<CourseDraft[]>("/research/courses/parse-file", file),
  bonus: () => api.get<BonusItem[]>("/research/bonus"),
  addBonus: (payload: { dimension: Dimension; title: string; score: number }) =>
    api.post<BonusItem>("/research/bonus", payload),
  removeBonus: (bonusId: number) => api.delete(`/research/bonus/${bonusId}`),
  weights: () => api.get<{ course_weight: number }>("/research/weights"),
  saveWeights: (courseWeight: number) =>
    api.put<{ course_weight: number }>("/research/weights", {
      course_weight: courseWeight,
    }),
  overview: () => api.get<ResearchOverview>("/research/overview"),
};

export interface RuleDraft {
  dimension: Dimension;
  name: string;
  score: number;
}

export interface CourseDraft {
  name: string;
  credits: number;
  score: number;
  category: "required" | "elective";
}

export interface SearchResult {
  subjects: { id: number; name: string; color: string }[];
  materials: { id: number; title: string; subject_id: number; kind: string }[];
  mistakes: { id: number; question: string; subject_id: number; status: string }[];
  maps: { id: number; title: string; subject_id: number }[];
}

export const searchApi = {
  query: (keyword: string) =>
    api.get<SearchResult>(`/search?q=${encodeURIComponent(keyword)}`),
};

export const backupApi = {
  exportUrl: "/api/backup/export",
  import: (file: File) =>
    postFile<{ ok: number; uploads: number }>("/backup/import", file),
};

export const petApi = {
  read: () => api.get<PetData>("/pet"),
  checkin: () => api.post<PetData>("/pet/checkin", {}),
  look: (payload: { outfit?: string | null; backdrop?: string | null }) =>
    api.put<PetData>("/pet/look", payload),
  evolution: () => api.get<PetEvolutionItem[]>("/pet/evolution"),
  ledger: (limit = 20) =>
    api.get<PetPointEntry[]>(`/pet/ledger?limit=${limit}`),
};

export const focusApi = {
  summary: () => api.get<FocusSummary>("/focus/summary"),
  finish: (minutes: number, taskId?: number) =>
    api.post<FocusResult>("/focus/sessions", {
      minutes,
      task_id: taskId ?? null,
    }),
  createRoom: (title: string) =>
    api.post<RoomState>("/focus/rooms", { title }),
  joinRoom: (code: string) =>
    api.post<RoomState>(`/focus/rooms/${code.toUpperCase()}/join`, {}),
  heartbeat: (code: string, status: string) =>
    api.post<RoomState>(`/focus/rooms/${code.toUpperCase()}/heartbeat`, { status }),
  closeRoom: (code: string) =>
    api.delete(`/focus/rooms/${code.toUpperCase()}`),
  messages: (code: string, afterId = 0) =>
    api.get<RoomMessage[]>(
      `/focus/rooms/${code.toUpperCase()}/messages${afterId ? `?after_id=${afterId}` : ""}`,
    ),
  sendMessage: (code: string, content: string) =>
    api.post<RoomMessage>(`/focus/rooms/${code.toUpperCase()}/messages`, {
      content,
    }),
  uploadFile: (code: string, file: File) =>
    postFile<RoomMessage>(
      `/focus/rooms/${code.toUpperCase()}/messages/upload`,
      file,
    ),
  fileUrl: (code: string, messageId: number) =>
    `/api/focus/rooms/${code.toUpperCase()}/messages/${messageId}/file`,
  lastRoom: () =>
    api.get<{ code: string | null; title: string | null }>("/focus/last-room"),
};

export const arenaApi = {
  questions: (count = 10, subjectId?: number) =>
    api.get<ArenaQuestion[]>(
      `/arena/questions?count=${count}${subjectId ? `&subject_id=${subjectId}` : ""}`,
    ),
  saveRun: (payload: {
    correct: number;
    total: number;
    best_combo: number;
    duration_ms: number;
  }) => api.post<ArenaRunResult>("/arena/runs", payload),
};

export const statsApi = {
  wrapped: (start?: string, end?: string) => {
    const query = new URLSearchParams();
    if (start) query.set("start", start);
    if (end) query.set("end", end);
    const suffix = query.toString();
    return api.get<WrappedStats>(`/stats/wrapped${suffix ? `?${suffix}` : ""}`);
  },
  galaxy: () =>
    api.get<{ nodes: GalaxyNode[]; links: GalaxyLink[] }>("/stats/galaxy"),
  calendar: (month?: string) =>
    api.get<CalendarPayload>(
      `/stats/calendar${month ? `?month=${month}` : ""}`,
    ),
};

export const buddyApi = {
  talk: (message: string, history: BuddyMessage[]) =>
    api.post<BuddyReply>("/ai/buddy", { message, history }),
};

export const friendsApi = {
  overview: () => api.get<FriendsOverview>("/friends"),
  search: (username: string) =>
    api.get<FriendSearchHit[]>(`/friends/search?q=${encodeURIComponent(username)}`),
  request: (username: string) =>
    api.post<FriendRequest>(`/friends/requests`, { username }),
  accept: (requestId: number) =>
    api.post<void>(`/friends/requests/${requestId}/accept`, {}),
  reject: (requestId: number) => api.delete(`/friends/requests/${requestId}`),
  remove: (friendId: number) => api.delete(`/friends/${friendId}`),
  messages: (friendId: number, afterId = 0) =>
    api.get<DirectMessage[]>(
      `/friends/${friendId}/messages${afterId ? `?after_id=${afterId}` : ""}`,
    ),
  send: (friendId: number, content: string) =>
    api.post<DirectMessage>(`/friends/${friendId}/messages`, { content }),
};

export const arcadeApi = {
  pairs: (count = 8) =>
    api.get<ArcadePair[]>(`/arcade/pairs?count=${count}`),
  odd: (rounds = 10) => api.get<ArcadeRound[]>(`/arcade/odd?rounds=${rounds}`),
};

export const settingsApi = {
  read: () => api.get<AISettings>("/settings/ai"),
  saveKey: (apiKey: string) => api.put<AISettings>("/settings/ai", { api_key: apiKey }),
  clearKey: () => api.delete<AISettings>("/settings/ai"),
  test: () => api.post<{ ok: boolean }>("/settings/ai/test", {}),
};

export type { Subject };

/**
 * 错题闯关的状态机：3 条命、连击、翻牌自评。
 *
 * 判定放在纯函数里，页面只负责渲染与计时；这样「答错扣命」「连击清零」
 * 这类规则可以直接单测，不用靠点页面。
 */

export interface ArenaItem {
  key: string;
  mistake_id: number;
  question: string;
  answer: string;
  knowledge_points: string[];
}

export interface ArenaState {
  questions: ArenaItem[];
  index: number;
  lives: number;
  combo: number;
  bestCombo: number;
  correct: number;
  revealed: boolean;
  finished: boolean;
}

export const ARENA_LIVES = 3;
export const ARENA_SECONDS = 60;

export function startArena(questions: ArenaItem[]): ArenaState {
  return {
    questions,
    index: 0,
    lives: ARENA_LIVES,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    revealed: false,
    finished: questions.length === 0,
  };
}

/** 翻牌看答案；已经翻开的不会重复处理 */
export function reveal(state: ArenaState): ArenaState {
  if (state.finished || state.revealed) return state;
  return { ...state, revealed: true };
}

/** 自评结果：答对加分加连击，答错扣命并清空连击 */
export function judge(state: ArenaState, correct: boolean): ArenaState {
  if (state.finished || !state.revealed) return state;

  if (!correct) {
    const lives = state.lives - 1;
    return {
      ...state,
      lives,
      combo: 0,
      revealed: false,
      index: state.index + 1,
      finished: lives <= 0 || state.index + 1 >= state.questions.length,
    };
  }

  const combo = state.combo + 1;
  const index = state.index + 1;
  return {
    ...state,
    correct: state.correct + 1,
    combo,
    bestCombo: Math.max(state.bestCombo, combo),
    revealed: false,
    index,
    finished: index >= state.questions.length,
  };
}

/** 倒计时结束：保留已答题数，直接结算 */
export function finishByTime(state: ArenaState): ArenaState {
  return state.finished ? state : { ...state, finished: true };
}

export function currentQuestion(state: ArenaState): ArenaItem | null {
  return state.questions[state.index] ?? null;
}

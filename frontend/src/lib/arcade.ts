/**
 * 游乐场的纯逻辑：把知识点与错题拼成牌堆，判断两张牌是不是一对。
 * 页面只负责翻牌动画与计时。
 */

export interface ArcadePair {
  key: string;
  term: string;
  hint: string;
}

export interface DeckCard {
  id: string;
  pairKey: string;
  text: string;
  face: "term" | "hint";
}

export function buildDeck(pairs: ArcadePair[]): DeckCard[] {
  return pairs.flatMap((pair) => [
    { id: `${pair.key}-term`, pairKey: pair.key, text: pair.term, face: "term" },
    { id: `${pair.key}-hint`, pairKey: pair.key, text: pair.hint, face: "hint" },
  ]);
}

/** 同一对的「知识点」与「题干」才算配对；同面或不同对都不算。 */
export function isMatch(first: DeckCard, second: DeckCard): boolean {
  return first.pairKey === second.pairKey && first.face !== second.face;
}

export function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [next[index], next[target]] = [next[target], next[index]];
  }
  return next;
}

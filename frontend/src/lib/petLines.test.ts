import { describe, expect, it } from "vitest";

import { ACTION_LINES, TIER_LINES, nextLine } from "./petLines";

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: () => null,
    get length() {
      return map.size;
    },
  } as Storage;
}

describe("台词轮换", () => {
  it("按顺序循环，不会连着重复", () => {
    const store = fakeStorage();
    const seen: string[] = [nextLine("action", ACTION_LINES, store)];
    while (seen.length < ACTION_LINES.length) {
      const next = nextLine("action", ACTION_LINES, store);
      expect(next).not.toBe(seen[seen.length - 1]);
      seen.push(next);
    }
    expect(new Set(seen).size).toBe(ACTION_LINES.length);
    expect(nextLine("action", ACTION_LINES, store)).toBe(seen[0]);
  });

  it("不同池子互不影响", () => {
    const store = fakeStorage();
    const first = nextLine("tier-1", TIER_LINES[1], store);
    const second = nextLine("tier-2", TIER_LINES[2], store);
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    expect(first).not.toBe(second);
  });

  it("空池子返回空串", () => {
    expect(nextLine("empty", [], fakeStorage())).toBe("");
  });

  it("五档都有台词", () => {
    for (const tier of [1, 2, 3, 4, 5]) {
      expect(TIER_LINES[tier].length).toBeGreaterThan(0);
    }
  });
});

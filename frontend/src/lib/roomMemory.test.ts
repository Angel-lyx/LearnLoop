import { describe, expect, it } from "vitest";

import { clearRoomCode, readSavedRoomCode, saveRoomCode } from "./roomMemory";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("自习室房间记忆", () => {
  it("存进去能读出来，并且统一大写", () => {
    const storage = fakeStorage();
    saveRoomCode("abc234", storage);
    expect(readSavedRoomCode(storage)).toBe("ABC234");
  });

  it("没存过时返回 null", () => {
    expect(readSavedRoomCode(fakeStorage())).toBeNull();
  });

  it("空字符串不算记住", () => {
    const storage = fakeStorage();
    saveRoomCode("   ", storage);
    expect(readSavedRoomCode(storage)).toBeNull();
  });

  it("清掉之后读不到", () => {
    const storage = fakeStorage();
    saveRoomCode("XYZ789", storage);
    clearRoomCode(storage);
    expect(readSavedRoomCode(storage)).toBeNull();
  });

  it("storage 不可用时不会抛错", () => {
    expect(readSavedRoomCode(null)).toBeNull();
    expect(() => saveRoomCode("ABC234", null)).not.toThrow();
    expect(() => clearRoomCode(null)).not.toThrow();
  });

  it("storage 抛异常时也不会炸", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readSavedRoomCode(broken)).toBeNull();
    expect(() => saveRoomCode("ABC234", broken)).not.toThrow();
    expect(() => clearRoomCode(broken)).not.toThrow();
  });
});

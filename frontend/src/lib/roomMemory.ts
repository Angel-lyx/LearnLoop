/**
 * 自习室「上次待过的房间」的存取。
 *
 * 抽成纯函数是为了能单测：浏览器里传 localStorage，测试里传一个假的 storage。
 */

const ROOM_KEY = "learnloop.focus.room";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 读取上次的房间码；没有、为空、或读不了都返回 null */
export function readSavedRoomCode(storage: StorageLike | null = browserStorage()): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ROOM_KEY);
    const code = raw?.trim().toUpperCase();
    return code ? code : null;
  } catch {
    return null;
  }
}

/** 记住房间码；写不进去只影响下次要不要重输 */
export function saveRoomCode(
  code: string,
  storage: StorageLike | null = browserStorage(),
): void {
  if (!storage) return;
  const normalized = code.trim().toUpperCase();
  if (!normalized) return;
  try {
    storage.setItem(ROOM_KEY, normalized);
  } catch {
    // 忽略
  }
}

export function clearRoomCode(storage: StorageLike | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(ROOM_KEY);
  } catch {
    // 忽略
  }
}

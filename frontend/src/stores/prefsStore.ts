import { create } from "zustand";

/**
 * 只影响本机观感的开关：是否显示精灵、是否要休息提醒。
 * 存 localStorage 就够了，不需要进账号数据，也不占备份体积。
 */

const PET_VISIBLE_KEY = "learnloop.pet.visible";
const REST_REMINDER_KEY = "learnloop.pet.rest";

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === "1";
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // 隐私模式下 localStorage 可能不可写，失败只影响本次会话
  }
}

interface PrefsStore {
  petVisible: boolean;
  restReminder: boolean;
  togglePetVisible: () => void;
  toggleRestReminder: () => void;
}

export const usePrefsStore = create<PrefsStore>((set, get) => ({
  petVisible: readFlag(PET_VISIBLE_KEY, true),
  restReminder: readFlag(REST_REMINDER_KEY, true),

  togglePetVisible: () => {
    const next = !get().petVisible;
    writeFlag(PET_VISIBLE_KEY, next);
    set({ petVisible: next });
  },

  toggleRestReminder: () => {
    const next = !get().restReminder;
    writeFlag(REST_REMINDER_KEY, next);
    set({ restReminder: next });
  },
}));

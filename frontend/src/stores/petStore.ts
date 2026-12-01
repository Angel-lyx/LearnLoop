import { create } from "zustand";

import { ApiError, petApi } from "../lib/api";
import type { PetData } from "../types";

interface PetStore {
  data: PetData | null;
  loading: boolean;
  error: string | null;
  load: () => Promise<void>;
  checkin: () => Promise<boolean>;
}

function toMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "未知错误";
}

export const usePetStore = create<PetStore>((set) => ({
  data: null,
  loading: false,
  error: null,

  load: async () => {
    set({ loading: true });
    try {
      set({ data: await petApi.read(), loading: false, error: null });
    } catch (error) {
      set({ loading: false, error: toMessage(error) });
    }
  },

  checkin: async () => {
    try {
      set({ data: await petApi.checkin(), error: null });
      return true;
    } catch (error) {
      set({ error: toMessage(error) });
      return false;
    }
  },
}));

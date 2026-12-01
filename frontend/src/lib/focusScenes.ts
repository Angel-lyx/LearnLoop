/**
 * 自习室封面图库：把图丢进 assets/focus/posters/ 就会自动出现，不需要维护清单。
 *
 * Vite 的 import.meta.glob 在构建时收集文件，开发模式下新增图片会立刻生效。
 * 支持 jpg / jpeg / png / webp / svg 五种格式。
 */

const modules = import.meta.glob(
  "../assets/focus/posters/*.{jpg,jpeg,png,webp,svg}",
  { eager: true, query: "?url", import: "default" },
) as Record<string, string>;

/** 按文件名排序，保证每次加载顺序一致 */
export const SCENES: string[] = Object.keys(modules)
  .sort((a, b) => a.localeCompare(b))
  .map((key) => modules[key]);

export function dayIndex(date: Date): number {
  const ordinal = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  return Math.abs(ordinal);
}

/** 每天固定一张：同一天进来看到的是同一张图 */
export function dailySceneIndex(date: Date, total = SCENES.length): number {
  if (total <= 0) return 0;
  return dayIndex(date) % total;
}

export function sceneAt(index: number): string | null {
  if (SCENES.length === 0) return null;
  return SCENES[((index % SCENES.length) + SCENES.length) % SCENES.length];
}

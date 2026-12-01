/** 本地日期的 YYYY-MM-DD。

 * 不能用 `toISOString().slice(0, 10)`：那是 UTC 日期，东八区用户在 0 点到 8 点之间
 * 会被算成「昨天」，跨零点换句就失效了。
 */
export function localDayKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

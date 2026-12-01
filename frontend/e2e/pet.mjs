// 学习精灵冒烟：完成任务加分 → 取消不加分 → 打卡 → 悬浮面板展示
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

import { loginApi, loginBrowser } from "./auth.mjs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5173";
const OUT = path.resolve("e2e/artifacts");

function ok(condition, message) {
  if (!condition) throw new Error(`断言失败：${message}`);
  console.log(`PASS ${message}`);
}

async function petState() {
  const response = await fetch(`${BASE}/api/pet`);
  if (!response.ok) throw new Error(`读取精灵失败：${response.status}`);
  return response.json();
}

async function createTask() {
  const today = new Date().toISOString().slice(0, 10);
  const response = await fetch(`${BASE}/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: `E2E精灵-${Date.now()}`, due_date: today }),
  });
  if (!response.ok) throw new Error(`创建任务失败：${response.status}`);
  return response.json();
}

async function setTaskDone(taskId, done) {
  const response = await fetch(`${BASE}/api/tasks/${taskId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ done }),
  });
  if (!response.ok) throw new Error(`更新任务失败：${response.status}`);
}

/** 当天还能拿多少分：用于跨过「单日上限 200」的干扰 */
function expectedGain(state, points) {
  return Math.min(points, Math.max(state.daily_cap - state.today_points, 0));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  await loginApi(BASE);

  const before = await petState();
  const task = await createTask();

  await setTaskDone(task.id, true);
  const afterDone = await petState();
  ok(
    afterDone.points - before.points === expectedGain(before, 20),
    `勾掉一个任务，积分 +${expectedGain(before, 20)}`,
  );
  ok(afterDone.can_checkin || afterDone.checked_in_today, "有完成任务后可以打卡");

  // 取消勾选不扣分，重新勾也不会再加一次
  await setTaskDone(task.id, false);
  const afterUndo = await petState();
  ok(afterUndo.points === afterDone.points, "取消勾选不扣分");

  await setTaskDone(task.id, true);
  const afterRedo = await petState();
  ok(afterRedo.points === afterDone.points, "重新勾选不重复加分");

  // 打卡：第一次成功，第二次被拒绝
  const beforeCheckin = await petState();
  const first = await fetch(`${BASE}/api/pet/checkin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  ok(first.ok, "第一次打卡成功");
  const afterCheckin = await petState();
  ok(
    afterCheckin.points - beforeCheckin.points === expectedGain(beforeCheckin, 10),
    "打卡 +10（受单日上限约束）",
  );

  const second = await fetch(`${BASE}/api/pet/checkin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  ok(second.status === 409, "同一天重复打卡被拒绝");

  // 浏览器端：悬浮精灵存在，面板能打开
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, BASE);
  const page = await context.newPage();
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });

  const dock = page.getByRole("button", { name: "打开学习精灵" });
  ok(await dock.isVisible(), "主页右下角出现学习精灵");

  await dock.click();
  await page.getByText("累计积分").waitFor({ timeout: 5000 });
  ok(true, "点开面板能看到累计积分");
  await page.screenshot({ path: path.join(OUT, "pet-panel.png") });

  await page.getByRole("button", { name: "收起" }).click();
  ok(await page.getByText("累计积分").isHidden(), "面板可以收起");

  await browser.close();
}

await main();

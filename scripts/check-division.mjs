#!/usr/bin/env node
// 校验《工业缺陷检测-四人分工方案》结构完整、贡献度合计正确、表格列数一致。
// 用法：node scripts/check-division.mjs
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docPath = "docs/课程设计/工业缺陷检测-四人分工方案.md";

const REQUIRED_SECTIONS = [
  "分工原则",
  "项目目标与四个工作包",
  "四人角色卡",
  "关键任务矩阵",
  "进度安排",
  "协作机制",
  "贡献度考核",
  "风险与备份",
  "交付物清单",
  "答辩分工",
];

const MEMBERS = ["队长", "队友一", "队友二", "队友三"];
const errors = [];

if (!existsSync(resolve(root, docPath))) {
  console.error(`FAIL 找不到 ${docPath}`);
  process.exit(1);
}

const text = readFileSync(resolve(root, docPath), "utf8");

for (const section of REQUIRED_SECTIONS) {
  if (!text.includes(section)) errors.push(`缺少章节：${section}`);
}

for (const member of MEMBERS) {
  if (!text.includes(member)) errors.push(`缺少成员：${member}`);
}

// 四个角色卡都要写清负责工作包、贡献度与备份人
const roleBlocks = text.split(/^### /m).filter((block) => block.startsWith("队长") || block.startsWith("队友"));
for (const member of MEMBERS) {
  const block = roleBlocks.find((item) => item.startsWith(member));
  if (!block) {
    errors.push(`缺少角色卡：${member}`);
    continue;
  }
  if (!block.includes("负责工作包")) errors.push(`${member} 缺少“负责工作包”`);
  if (!block.includes("贡献度")) errors.push(`${member} 缺少“贡献度”`);
  if (!block.includes("备份")) errors.push(`${member} 缺少备份人`);
}

// 分工表里的四个贡献度必须合计 100%
const percents = [
  ...text.matchAll(/^\|\s*(?:队长|队友[一二三])\s*\|[^|]*\|[^|]*\|[^|]*\|\s*(\d{1,3})%\s*\|$/gm),
].map((match) => Number(match[1]));
const unique = [...new Set(percents)];
if (unique.length !== 4) {
  errors.push(`分工表贡献度应有 4 个，实际 ${JSON.stringify(unique)}`);
} else if (unique.reduce((sum, value) => sum + value, 0) !== 100) {
  errors.push(`分工表贡献度合计不是 100%：${unique.join(" + ")}`);
}

// 表格列数一致
const lines = text.split(/\r?\n/);
let inTable = false;
let columns = 0;
lines.forEach((line, index) => {
  if (/^\s*\|.*\|\s*$/.test(line)) {
    const count = line.trim().replace(/^\||\|$/g, "").split("|").length;
    if (!inTable) {
      inTable = true;
      columns = count;
    } else if (count !== columns) {
      errors.push(`第 ${index + 1} 行表格列数 ${count} 与表头 ${columns} 不一致`);
    }
  } else {
    inTable = false;
  }
});

// 不能残留明显的占位符
for (const bad of ["TODO", "XXX", "此处填写"]) {
  if (text.includes(bad)) errors.push(`残留占位符：${bad}`);
}

// 至少要有实质内容，避免只写一个空表
const chinese = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
if (chinese < 2500) errors.push(`正文过短：中文字符 ${chinese}`);

if (errors.length) {
  console.error(`FAIL 分工方案校验未通过（${errors.length} 项）：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `PASS ${docPath}：章节 ${REQUIRED_SECTIONS.length}/${REQUIRED_SECTIONS.length}，` +
    `角色 4/4，贡献度 ${unique.join("+")}=${unique.reduce((a, b) => a + b, 0)}%，中文字符 ${chinese}`,
);

#!/usr/bin/env node
// 校验《LearnLoop-四人分工方案》结构完整、四个工作部分齐全、贡献度合计正确。
// 分工方式是按工作内容分，不按功能模块分。
// 用法：node scripts/check-division.mjs
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docPath = "docs/课程设计/LearnLoop-四人分工方案.md";

const REQUIRED_SECTIONS = ["分工表", "每个部分具体做什么", "协作方式", "贡献度说明"];
const MEMBERS = ["队长", "队友一", "队友二", "队友三"];
const PARTS = ["资料整理与课题前景调查", "代码实现", "测试与数据分析", "文档与答辩"];
const errors = [];

if (!existsSync(resolve(root, docPath))) {
  console.error(`FAIL 找不到 ${docPath}`);
  process.exit(1);
}

const text = readFileSync(resolve(root, docPath), "utf8");
const lines = text.split(/\r?\n/);

for (const section of REQUIRED_SECTIONS) {
  if (!text.includes(section)) errors.push(`缺少章节：${section}`);
}

for (const part of PARTS) {
  if (!text.includes(part)) errors.push(`缺少工作部分：${part}`);
}

// 四个角色都要有独立小节，且至少写 3 条具体工作
const roleBlocks = text.split(/^### /m).filter((block) => MEMBERS.some((m) => block.startsWith(m)));
for (const member of MEMBERS) {
  const block = roleBlocks.find((item) => item.startsWith(member));
  if (!block) {
    errors.push(`缺少角色小节：${member}`);
    continue;
  }
  const bullets = block.split(/\r?\n/).filter((line) => line.trim().startsWith("- **")).length;
  if (bullets < 3) errors.push(`${member} 的具体工作少于 3 条（实际 ${bullets} 条）`);
}

// 分工表：四人各占一行，最后一列是百分比，合计 100%
const percents = [];
for (const member of MEMBERS) {
  const row = lines.find((line) => line.trim().startsWith(`| ${member} |`));
  if (!row) {
    errors.push(`分工表缺少 ${member} 一行`);
    continue;
  }
  const cells = row.trim().split("|").map((cell) => cell.trim()).filter(Boolean);
  const last = cells[cells.length - 1];
  if (!/^\d{1,3}%$/.test(last)) {
    errors.push(`${member} 的贡献度格式不对：${last}`);
    continue;
  }
  percents.push(Number(last.replace("%", "")));
}
if (percents.length === 4 && percents.reduce((a, b) => a + b, 0) !== 100) {
  errors.push(`贡献度合计不是 100%：${percents.join(" + ")}`);
}

// 表格列数一致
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

for (const bad of ["TODO", "XXX", "此处填写"]) {
  if (text.includes(bad)) errors.push(`残留占位符：${bad}`);
}

const chinese = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
if (chinese < 1000) errors.push(`正文过短：中文字符 ${chinese}`);

if (errors.length) {
  console.error(`FAIL 分工方案校验未通过（${errors.length} 项）：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `PASS ${docPath}：章节 ${REQUIRED_SECTIONS.length}/${REQUIRED_SECTIONS.length}，` +
    `工作部分 4/4，角色 4/4，贡献度 ${percents.join("+")}=${percents.reduce((a, b) => a + b, 0)}%，中文字符 ${chinese}`,
);

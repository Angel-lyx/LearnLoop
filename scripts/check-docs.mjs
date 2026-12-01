#!/usr/bin/env node
// 文档校验：确保产品设计文档与项目简介结构完整、链接有效、代码块闭合。
// 用法：node scripts/check-docs.mjs
//       DOC=docs/xxx.md node scripts/check-docs.mjs   # 只校验指定文档
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// 关键章节缺失会让文档失去可评审的结构，这里逐条列出
const PRODUCT_SECTIONS = [
  "产品定位",
  "核心闭环",
  "功能结构",
  "必修成绩",
  "综测",
  "保研综合成绩",
  "录入 · 识别 · 确认",
  "主页与今日任务",
  "页面结构",
  "AI 能力与边界",
  "数据与存储",
  "技术方向",
  "迭代计划",
  "非目标",
  "主要风险",
];

// 关键能力必须在文档中被明确写出来，防止后续改稿时被删掉
const PRODUCT_KEYWORDS = [
  { kw: "橡皮擦", why: "批注需支持擦除" },
  { kw: "非破坏性", why: "擦除/删除不得影响原始文档" },
  { kw: "回收站", why: "删除需可恢复" },
  { kw: "撤销", why: "误删需可撤销" },
];

const BRIEF = "docs/项目简介.md";

// 项目简介按新闻三要素组织：何时、何地、何人先行，正文补足何事、为何、如何
const BRIEF_SECTIONS = [
  "三要素",
  "时间",
  "地点",
  "人物",
  "何事",
  "为何",
  "如何",
  "结果",
  "边界",
];

const BRIEF_KEYWORDS = [
  { kw: "保研", why: "简介必须点明目标用户与场景" },
  { kw: "本地优先", why: "简介必须说清数据留在哪里" },
  { kw: "识别", why: "简介必须交代「录入 · 识别 · 确认」这一共用底座" },
];

const errors = [];

function fail(msg) {
  errors.push(msg);
}

function checkDoc(relPath, sections, keywords, { strict = true } = {}) {
  const abs = resolve(root, relPath);
  if (!existsSync(abs)) {
    // 可选文档允许缺席，但一旦存在就必须完整
    if (strict) fail(`找不到文档：${relPath}`);
    return null;
  }
  const text = readFileSync(abs, "utf8");

  // 1. 必填章节齐全
  for (const s of sections) {
    if (!text.includes(s)) fail(`${relPath} 缺少章节：${s}`);
  }

  // 2. 关键能力关键词齐全
  for (const { kw, why } of keywords) {
    if (!text.includes(kw)) fail(`${relPath} 缺少关键能力「${kw}」（${why}）`);
  }

  // 3. 标题层级从 h1 开始，且全篇只有一个一级标题
  const h1 = text.match(/^# .+$/gm) ?? [];
  if (h1.length !== 1) fail(`${relPath} 应只有 1 个一级标题，实际 ${h1.length} 个`);
  if (!/^# /.test(text.trimStart())) fail(`${relPath} 应以一级标题开头`);

  // 4. 代码块成对闭合
  const fences = (text.match(/^```/gm) ?? []).length;
  if (fences % 2 !== 0) {
    fail(`${relPath} 代码块未闭合（\`\`\` 出现 ${fences} 次，应为偶数）`);
  }

  // 5. 相对链接可解析
  const links = [...text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
  for (const href of links) {
    if (/^(https?:|mailto:|#)/.test(href)) continue;
    const target = resolve(dirname(abs), href.split("#")[0]);
    if (!existsSync(target)) fail(`${relPath} 链接指向不存在的文件：${href}`);
  }

  // 6. 表格行格式：同一张表内列数一致
  const lines = text.split(/\r?\n/);
  let inTable = false;
  let cols = 0;
  lines.forEach((line, i) => {
    const isRow = /^\s*\|.*\|\s*$/.test(line);
    if (isRow) {
      const n = line.trim().replace(/^\||\|$/g, "").split("|").length;
      if (!inTable) {
        inTable = true;
        cols = n;
      } else if (n !== cols) {
        fail(`${relPath} 第 ${i + 1} 行表格列数 ${n} 与表头 ${cols} 不一致`);
      }
    } else {
      inTable = false;
    }
  });

  return {
    sections: sections.length,
    keywords: keywords.length,
    links: links.length,
    fences: fences / 2,
  };
}

function report(relPath, stats) {
  if (!stats) return;
  console.log(
    `PASS ${relPath}：章节 ${stats.sections}/${stats.sections}，` +
      `关键词 ${stats.keywords}/${stats.keywords}，链接 ${stats.links}，代码块 ${stats.fences} 对`,
  );
}

const DOC = process.env.DOC || "docs/product-design.md";
const primary =
  DOC === BRIEF
    ? checkDoc(BRIEF, BRIEF_SECTIONS, BRIEF_KEYWORDS)
    : checkDoc(DOC, PRODUCT_SECTIONS, PRODUCT_KEYWORDS);

// 默认跑全量校验；用 DOC 指定单篇时只校验那一篇
if (!process.env.DOC) {
  report(BRIEF, checkDoc(BRIEF, BRIEF_SECTIONS, BRIEF_KEYWORDS, { strict: false }));
}

if (errors.length) {
  console.error(`FAIL 文档校验未通过（${errors.length} 项）：`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

report(DOC, primary);

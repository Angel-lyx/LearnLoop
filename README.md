# LearnLoop

面向本科生的「学习管理 + 保研规划」本地优先工作台：
资料 → 批注 → 错题 → 导图 → 复习计划 → 今日任务，另一条线是成绩单/加分材料 → 识别 → 确认 → 算分。

支持多账号：每个人的学科、资料、错题、成绩互相隔离，登录后才能访问自己的数据。

- 项目简介：[docs/项目简介.md](docs/项目简介.md)（按新闻三要素写的一页纸说明，Word 版：`docs/LearnLoop-项目简介.docx`）
- 产品设计：[docs/product-design.md](docs/product-design.md)（Word 版：`docs/LearnLoop-产品设计文档.docx`）
- 趣味功能设计：[docs/趣味功能设计.md](docs/趣味功能设计.md)（年报、闯关、自习室、星系、学习搭子与小游戏池，待开发）
- 精灵养成模块：[docs/精灵养成模块-产品说明.md](docs/精灵养成模块-产品说明.md)（用真实学习行为攒积分养成精灵，待开发）
- 多人协作怎么改代码：[CONTRIBUTING.md](CONTRIBUTING.md)
- 技术栈：React 19 + TypeScript + Vite / FastAPI + SQLModel + SQLite / DeepSeek API
- 部署形态：FastAPI 同时托管前端构建产物，一个端口 + 一块持久磁盘即可常驻运行

## 快速开始

```bash
# 1. 后端（首次需要建虚拟环境）
cd backend
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000

# 2. 前端（另开一个终端）
cd frontend
pnpm install
pnpm dev
```

打开 http://127.0.0.1:5173 ，第一次先注册一个账号。

**第一次使用**：进入「设置」页，把 DeepSeek 的 API Key 粘进去保存，再点「测试连接」。
Key 只存在服务器上属于你的那条记录里，不会打包进前端，也不会进 git。

## 在 GitHub Codespaces 上跑（不买服务器，几个人一起用）

代码在 GitHub，服务跑在 GitHub 的云机器上，8000 端口公开成一个链接，别人打开就能注册使用。
适合「几个人在电脑上一起用」，不适合当 7×24 服务（原因见下面的限制）。

1. 仓库首页 → `Code` → `Codespaces` → `Create codespace on main`
2. 首次创建会自动执行 `.devcontainer/setup.sh`：装后端依赖 + 装前端依赖 + 打包，约 3–5 分钟
3. 容器启动后 `.devcontainer/start.sh` 会自动拉起服务（FastAPI 同时托管前端）
4. 在下方「端口」面板把 **8000** 的可见性改成 **Public**，得到的
   `https://<codespace 名>-8000.app.github.dev` 就是分享链接
5. 别人打开链接后注册即可，注册要填邀请码（默认 `learnloop`）

改邀请码、或服务没自动起来时，手动重启：

```bash
REGISTRATION_CODE=你自己的码 bash .devcontainer/start.sh
tail -f /tmp/learnloop.log     # 看日志
```

国内网络装依赖很慢时，走镜像重跑一次（快 3–5 倍）：

```bash
USE_CN_MIRROR=1 bash .devcontainer/setup.sh
```

**限制（很重要）**

- GitHub 免费账号每月 120 核时，2 核机器约等于 60 小时；闲置 30 分钟自动停止，停止期间链接打不开
- 数据存在 Codespace 的磁盘里，**删除 Codespace 会连数据一起删**，记得用设置页「导出备份」留档
- 免费额度用完，或者要长期在线，就换下面的服务器方案（或用 Oracle 永久免费机）

## 部署到服务器（电脑关机，手机照样用）

GitHub Pages 只能托管静态文件，跑不了这个项目的 FastAPI 后端。要让手机在电脑关机后仍能使用，
必须把后端放到一台 24 小时开机的机器上。项目已按「单服务」打包好，一个容器、一个端口、一块磁盘。

### 1. 准备机器

- 一台云服务器（国内学生机 2核2G 一年百来块；海外 VPS 约 $4/月），装好 Docker 与 docker compose
- 建议 4GB 以上磁盘：资料是 PDF/图片，会慢慢涨

### 2. 启动

```bash
git clone <你的仓库地址> learnloop
cd learnloop
mkdir -p data

# 邀请码：设了之后陌生人无法注册，务必改掉
REGISTRATION_CODE=换成你自己的邀请码 docker compose up -d --build
```

浏览器打开 `http://服务器IP:8000`，注册第一个账号即可。
（国内服务器不备案时用 `IP:端口` 访问完全够自用；要域名就继续下一步。）

### 3. 加 HTTPS（推荐）

手机浏览器装「添加到主屏幕」、Cookie 安全都要求 HTTPS。用仓库里现成的 Caddy 配置：

```bash
# 把域名 A 记录指向服务器 IP，然后：
DOMAIN=learn.example.com LEARNLOOP_BIND=127.0.0.1 SESSION_COOKIE_SECURE=true \
  docker compose -f docker-compose.yml -f deploy/caddy.compose.yml up -d
```

Caddy 会自动申请 Let's Encrypt 证书，80/443 直接可用。

### 4. 手机上使用

用手机浏览器打开地址 → 菜单里选「添加到主屏幕」，之后像 App 一样从桌面图标进入。
界面在手机上会自动切换成「顶栏 + 底部导航」，不再显示桌面侧边栏。

### 5. 数据、升级与迁移

- `./data` 目录就是全部数据（`learnloop.db` + `uploads/`），备份这个目录或直接用「导出备份」都行
- 升级：`git pull && docker compose up -d --build`，数据不动
- **从单用户旧版本迁移**：先在本地旧库上启动新版本 → 注册一个账号（会自动认领旧数据）→ 设置页「导出备份」→ 到服务器注册账号后「导入备份」
- SQLite 单文件库，所以容器固定单进程（`--workers 1`）；几十个人用没问题，再多就该换 Postgres 了

## 功能

### 学习

- **学科**：自定义学科与颜色，每个学科下挂资料 / 错题 / 导图 / 考试
- **资料与批注**：上传 PDF、图片、Word、PPT；PDF 在线多色画笔、文字批注、橡皮擦、撤销重做；批注按页自动保存，原始文件永不修改
- **错题**：文字或图片/PDF 录入（OCR 自动转文字）→ AI 分析错因、给正确解法、出 3 道同类变式题 → 标记已掌握 / 删除
- **导图**：AI 综合资料、错题与考试生成可编辑思维导图，支持拖拽与保存
- **复习计划**：录入考试后，AI 先联网补充高频考点与真题资料，再结合你的资料、错题与考试范围倒排每日任务；给出专题覆盖表（高/中/低频），最近 10 天附可直接背的考点速览、易错点与自测题；计划落库可回看；今日任务自动汇总逾期项，勾选完成回写进度
- **专注自习室**：图书页式布局——左侧立体封面，右侧计时；封面图库自动扫描 `frontend/src/assets/focus/posters/`（丢图即用，每日一张、可换）。支持自定义 5–120 分钟倒计时或正计时，雨 / 咖啡厅 / 图书馆白噪音，和全站音乐同时播放；可创建自习室、用 6 位邀请码拉同学一起，房间里能聊天，只共享在场状态与今日时长
- **错题闯关**：从错题变式题抽题，3 条命、60 秒、连击倍率，翻牌自评；结算按答对题数给精灵加分，答错扣命不扣分
- **学习日历**：按月查看，过去的日子显示完成了什么（任务 / 批注 / 错题 / 专注分钟），未来的日子显示排了什么（计划任务与考试），点某天看明细；可翻月、回到今天
- **学科星系**：学科是恒星、资料是行星、错题是小行星带；点星球进学科、点资料直接开文件；节点过多时自动只画学科层
- **学习搭子**：右下角悬浮对话，三种人设（学姐 / 学长 / 机器人），会读你的未完成任务、未掌握错题与考试倒计时；没配 Key 时给引导，3 秒内不重复请求
- **游乐场**：知识配对（知识点 ↔ 错题题干翻牌）与找出异类（四张卡点出跨学科那张），牌面全部来自你自己的错题

### 保研

- **必修成绩**：录入课程（学分/成绩/必修或选修），自动算加权平均分与 4.0 制 GPA，只统计必修
- **综测**：按德智体美劳记录加分项并汇总；可粘贴学院细则让 AI 拆成「维度 + 名称 + 分值」的规则，确认后入库
- **综合成绩**：按学校权重合成（默认必修 70% + 综测 30%），可填目标分看差距

### 其他

- **账号**：注册/登录/改密，数据按账号隔离；`REGISTRATION_CODE` 可限制注册
- **全局搜索**：跨学科、资料、错题、导图检索
- **每日一句**：左侧栏大字号展示，内置 31 句（作文摘句 / 人民日报 / 文学摘句），按日期轮换：同一天打开多少次都一样，连续 31 天不重复；纯本地计算，不耗 token
- **音乐播放器**：全站悬浮，上传本地音乐、播放列表、单曲/列表/随机、音量
- **学习精灵**：完成任务、消灭错题、批注等行为攒积分，五档连续成长；羽化后攒星尘点亮光翼；每日打卡、休息提醒都在悬浮面板里，可在设置中关闭
- **备份**：设置页一键导出 zip（记录 + 上传文件），导入只覆盖当前账号

## 目录结构

```
backend/            FastAPI 服务
  app/routers/      认证、学科、资料、错题、考试、任务、导图、保研、搜索、备份、每日一句、精灵、专注、闯关、年报、星系、搭子、游乐场
  app/services/     LLM 客户端、计划排期、成绩计算、精灵积分
  tests/            pytest（218 项）
  data/             运行时 SQLite 与上传文件（不提交）
frontend/           React 应用
  src/pages/        页面（含登录页、专注自习室、错题闯关）
  src/components/   布局、批注器、错题、导图、考试、播放器、精灵
  src/stores/       Zustand 状态（含账号）
  e2e/              Playwright 冒烟测试
docs/               产品文档
deploy/             Caddy 反代配置
scripts/            文档校验与转换脚本
```

## 测试

```bash
cd backend  && .venv/Scripts/python.exe -m pytest     # 218 passed
cd frontend && pnpm test                              # 110 passed
cd frontend && pnpm build                             # 类型检查 + 打包
node scripts/check-docs.mjs                           # 文档结构校验（设计文档 + 项目简介）
```

浏览器端到端（先启动前后端）：

```bash
cd frontend
node e2e/smoke.mjs      # 资料批注：PDF 渲染、画笔、文字、橡皮擦、落库
node e2e/mistakes.mjs   # 设置 Key、错题识别与分析、掌握状态
node e2e/study.mjs      # 考试 → 复习计划 → 今日任务 → 导图保存
node e2e/research.mjs   # 必修成绩、综测加分、细则解析、综合成绩
node e2e/final.mjs      # 全局搜索、音乐播放器、备份导出
node e2e/pet.mjs        # 学习精灵：完成任务加分、打卡、面板展示
```

`final.mjs` 使用本机 Edge（`channel: msedge`），因为 Playwright 自带 Chromium 不含音频编解码。

## 说明

- 数据默认存本机 `backend/data/learnloop.db`，上传文件在 `backend/data/uploads/`；部署时由 `DATA_DIR` 指向挂载卷
- 每条业务数据都带 `user_id`，越权访问统一按 404 处理，不泄露 id 是否存在
- 备份是 `manifest.json` + 资料文件的 zip，导入只替换当前账号的数据，失败会整体回滚
- API Key 属于凭证，不进备份包；换机器后到设置页重新填写
- 删除学科会级联删除其资料、错题、导图、考试与任务
- 批注是独立图层，擦除只作用于批注，PDF 原件不变

# OpenRoom — 进度记录

> 每完成一个任务、做出一个设计决定或遇到阻塞，就在这里加一行（最新的写在最上面）。
> 任务定义见 [Task.md](Task.md)，设计见 [DESIGN_SPEC.md](DESIGN_SPEC.md)。

## 当前状态（2026-12-07）

| 里程碑 | 内容 | 状态 |
|---|---|---|
| Part A | Proposal | ✅ 已提交（10/27） |
| Part B | Prototype + heuristic evaluation | ✅ 已完成（11/17，`prototype.html`） |
| 规划 | 设计文档、任务拆解、README | ✅ 完成 |
| M0 | 骨架与部署 | 🔄 代码完成并本地验证；待线上部署（T0.6）和 `uiucwp` 权限（T0.1） |
| M1 | P0 主流程（认证、找房、预约、签到） | ⬜ 未开始 |
| M2 | P1 自动释放 + waitlist + 通知 | ⬜ 未开始 |
| M3 | P2 Staff dashboard + demo 时钟 | ⬜ 未开始 |
| M4 | 测试、视频、提交 | ⬜ 未开始 |

**距截止**：2026-12-08 23:59 CT（Final Submission，不能用 late day）。

**代码进度**：M0 骨架已完成：根脚本、Express server（health、错误处理、生产环境托管 SPA）、6 个 Mongoose model（含全部索引）、seed、React 客户端（路由、API 封装、样式、公共组件）。开发时可在 `/dev/components` 查看全部公共组件，并检查 `/api` 代理是否通。

## 下一步

1. 在 [Task.md](Task.md) 的「角色分配」表里填上 A/B/C/D 对应的成员
2. 仓库 owner：GitHub → Settings → Collaborators 添加 `uiucwp`（T0.1 剩余部分）
3. B：T0.6 建 Atlas M0（IP 白名单 `0.0.0.0/0`）→ Render 新建 Web Service（或用仓库里的 `render.yaml` Blueprint）→ 填环境变量 → 本机 `MONGODB_URI="<prod uri>" npm run seed` → 检查线上 `/api/health` 和刷新 `/bookings`
4. B：申请 Brevo 账号并验证发件邮箱，把凭据放进团队共享的私密位置，**不要提交到 git**
5. 开始 M1：A 做 T1.3，B 做 T1.1，C / D 按 SPEC §11 的 DTO 先写 mock
6. 全员：找出 11/17 heuristic evaluation 的反馈记录，准备填 DESIGN_SPEC §13

## 待确认 / 阻塞

| # | 问题 | 负责人 | 状态 |
|---|---|---|---|
| Q1 | A/B/C/D 角色对应哪位成员 | 全员 | 待定 |
| Q2 | 11/17 heuristic evaluation 的具体反馈（需要写进最终提交和视频） | 全员 | 待收集 |
| Q3 | Grainger 11 间房的真实房间号、楼层和设备（seed 里目前是占位值），可以从 LibCal 查 | 待定 | 待查 |
| Q4 | 发件邮箱用谁的（Brevo 需要验证发件地址） | B | 待定 |

## 设计决策记录

| 日期 | 决策 | 原因 |
|---|---|---|
| 2026-12-07 | 数据库使用 **MongoDB Atlas + Mongoose** | 团队选择；文档模型适合预约和成员列表；partial unique 索引可以在数据库层防止重复预约 |
| 2026-12-07 | 前端使用 **React + Vite** | 团队选择 |
| 2026-12-07 | **真实发送邮件**：开发环境默认 `console`，生产环境用 Brevo HTTPS API，也支持 SMTP（Nodemailer） | 注册验证和 waitlist offer 需要真实触达用户；免费托管平台常封 SMTP 端口，HTTPS API 不受影响 |
| 2026-12-07 | 前后端部署为**同一个 Render 服务**（Express 托管 React 构建产物） | 同源部署：不需要 CORS，cookie 是第一方的；只需提交一个 URL |
| 2026-12-07 | 认证使用 JWT + httpOnly cookie | 前端 JS 读不到 token，降低 XSS 风险 |
| 2026-12-07 | 防重复预约依赖 `{room, date, hours}` 的 partial unique multikey 索引（`active: true`） | 并发安全，不需要加锁；取消后立即释放该时段 |
| 2026-12-07 | 定时任务 = `node-cron` 每分钟 + 请求触发的 `maybeSweep` | Render 免费实例休眠时 cron 不会运行，唤醒后的第一个请求会补上 |
| 2026-12-07 | 加入 demo 时钟（`DEMO_MODE`） | 视频需要在 3 分钟内演示「10 分钟未签到 → 释放 → offer」 |
| 2026-12-07 | 签到需要房间码（印在门口 QR 上，6 位，可手动输入） | 防止不在现场远程签到；桌面端和无摄像头时也能用 |
| 2026-12-07 | React Router 用 **v7**（不用 v6） | v6 有未修复的安全公告（含 `<Link>` / `useNavigate` 的 open redirect，会影响「登录后跳回原页面」）；v7 的声明式 API 和 v6 相同，支持 React 18 |
| 2026-12-07 | 密码哈希用 `bcryptjs`（纯 JS） | 和 `bcrypt` 兼容，但不需要原生编译，Windows 和 Render 上都不会装失败 |
| 2026-12-07 | server dev 用 `node --watch`，不装 nodemon | Node 20+ 自带，少一个依赖 |
| 2026-12-07 | Notification 的 `type` 增加 `hold` | SPEC §9 要求 hold 发通知，但 §3.5 的枚举里没有；已同步改 SPEC |
| 2026-12-07 | 不做：LibCal 集成、找回密码、推送通知、多建筑 seed | 时间不够；数据模型支持以后扩展 |

## 变更日志

### 2026-12-07（M0）
- T0.1：根 `package.json`（`install:all / dev / build / start / seed`）、`.env.example`、`render.yaml`
- T0.2：`server/src/`：`app.js`、`index.js`、`config/env.js`、`db.js`、`utils/ApiError.js`、`middleware/errorHandler.js`、`utils/clock.js`（`now()` + 芝加哥时区工具）、`GET /api/health`；生产环境托管 `client/dist`，SPA 刷新不 404
- T0.3：`client/`：Vite + React 18 + React Router 7、`api/client.js`（抛 `ApiError{status,code,message,details}`，401 时派发 `api:unauthorized` 事件）、`/api` 代理到 `:4000`、`styles/tokens.css` / `base.css` / `components.css`
- T0.4：models：User、Room、Booking、WaitlistEntry、Notification、Settings，含 SPEC §3 的全部索引；另外提前加了 `config/rules.js`（SPEC §4 常量）
- T0.5：`seed.js`：11 间房（7×4、4×8，房号是占位值，见 Q3）、4 个 demo 账号，可重复执行，`--reset` 清库
- T0.7：Header（导航 + 用户菜单）、Modal、ConfirmDialog、Toast + `useToast()`、StatusTag、EmptyState、Banner、Spinner / PageLoading、Skeleton / SkeletonCards；页面占位：Find、MyBookings、Waitlist、NotFound
- 本地验证（内存 MongoDB 副本集）：seed 后有 11 间房；重复执行不会重复插入；`--reset` 正常；两个 active 预约重叠同一小时被 E11000 拒绝，取消后该时段立即可订；waitlist 同一用户同一时段重复排队被拒绝；生产模式下 `/api/health` 返回 `{"ok":true,"db":"up"}`；`/api/<不存在>` 返回 JSON 404；刷新 `/bookings` 返回 SPA；375 / 1280 px 布局正常

### 2026-12-07（规划）
- 根据 proposal、prototype 和 req.md 完成整体方案
- 新增 `DESIGN_SPEC.md`（架构、数据模型、业务规则、状态机、API、前端设计规范、heuristic 表格模板）
- 新增 `Task.md`（M0–M4 任务拆解、优先级、验收标准、测试清单、视频脚本）
- 新增 `README.md`（项目介绍、本地开发、部署指南）
- 新增本文件

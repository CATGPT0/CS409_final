# OpenRoom — 任务拆解

> 截止：**2026-12-08 23:59 CT**（Final Submission，不能用 late day）
> 设计细节、接口格式以 [DESIGN_SPEC.md](DESIGN_SPEC.md) 为准；进度更新写在 [PROGRESS.md](PROGRESS.md)。
> 领任务：把「负责人」改成你的名字，状态改为 🔄；完成后改 ✅ 并在 PROGRESS.md 记一行。

## 角色分配

| 角色 | 职责 | 成员 |
|---|---|---|
| **A** 后端核心 | models、房间/预约规则、waitlist、sweep 定时任务 | _待定_ |
| **B** 后端平台 | 仓库/部署、认证、邮件、通知、staff 接口 | _待定_ |
| **C** 前端·找房 | Find Rooms、Room Detail、Waitlist、Staff Dashboard 页面 | _待定_ |
| **D** 前端·账户与设计 | 公共组件、登录注册、My Bookings、Check-in、响应式、视频 | _待定_ |

团队成员：Mingyao Wang (wang573)、Weichen Zhang (wz27)、Yifan Cui (yifanc28)、Chengyi Wang (cw72)

## 优先级

- **P0**：没有就不及格（满足 req 的 frontend + API + JS backend + DB + user auth + 部署）
- **P1**：OpenRoom 的核心卖点（自动释放 + waitlist），视频必须演示
- **P2**：加分项，时间不够就砍

状态：⬜ 未开始 · 🔄 进行中 · ✅ 完成 · ⛔ 阻塞 · ✂️ 砍掉

---

## M0 · 骨架与部署（目标：12/7 晚）

先把「能部署的空壳」跑通，之后每次合并都能直接上线验证。

| ID | 任务 | 角色 | 优先级 | 估时 | 依赖 | 状态 |
|---|---|---|---|---|---|---|
| T0.1 | 建 GitHub 仓库，添加 `uiucwp` 为 Reporter；根 `package.json` 脚本（`install:all / dev / build / start / seed`，见 README）、`.gitignore`、`.env.example`；提交这 4 份文档 | B | P0 | 0.5h | – | 🔄 差：仓库加 `uiucwp`（需仓库 owner 手动） |
| T0.2 | server 骨架：`app.js`、`config/env.js`、`db.js`、`utils/ApiError.js`、`middleware/errorHandler.js`、`utils/clock.js`、`GET /api/health`、生产环境托管 `client/dist` | A | P0 | 1h | T0.1 | ✅ |
| T0.3 | client 骨架：Vite + React + Router、`api/client.js`（fetch 封装，抛 `ApiError{code,message}`）、Vite 代理 `/api` → `:4000`、从 prototype 移植 `tokens.css` / `base.css` | C | P0 | 1h | T0.1 | ✅ |
| T0.4 | Mongoose models：User、Room、Booking、WaitlistEntry、Notification、Settings，**含全部索引**（尤其 Booking 的 partial unique multikey 索引，见 SPEC §3.3） | A | P0 | 1h | T0.2 | ✅ |
| T0.5 | `seed.js`：11 间房（7×4 人、4×8 人）、demo 学生 ×3、staff ×1（账号见 README，`emailVerified: true`、`isDemo: true`），`--reset` 参数 | A | P0 | 0.5h | T0.4 | ✅ |
| T0.6 | 部署：Atlas M0 建库 + IP 白名单 `0.0.0.0/0`；Render web service；配置环境变量；验证线上 `/api/health` 和 SPA 刷新不 404 | B | P0 | 1h | T0.2, T0.3 | ✅ https://openroom-3iq9.onrender.com |
| T0.7 | 公共组件：Header（logo、导航、用户菜单）、Modal、ConfirmDialog、Toast + ToastContext、StatusTag、EmptyState、Banner、Spinner/Skeleton | D | P0 | 1.5h | T0.3 | ✅ |

**M0 验收**：线上 URL 能打开带 Header 的空页面，`/api/health` 返回 `{ ok: true, db: "up" }`，seed 后 Atlas 中有 11 间房。

> ✅ 12/7 已通过：线上 `/api/health` 返回 `{"ok":true,"db":"up"}`，刷新 `/bookings` 不 404，Atlas `openroom.rooms` 有 11 条。部署步骤见 [README → Deployment](README.md#deployment-render--mongodb-atlas)。

---

## M1 · P0 主流程（目标：12/8 中午）

### 后端

| ID | 任务 | 角色 | 优先级 | 估时 | 依赖 | 状态 |
|---|---|---|---|---|---|---|
| T1.1 | Auth：`register / login / logout / me`，bcrypt，JWT httpOnly cookie，`requireAuth / requireVerified / requireRole`，`express-rate-limit`，`STAFF_EMAILS` | B | P0 | 1.5h | T0.4 | ✅ |
| T1.2 | `mailer.js`（`console` / `smtp` / `brevo` 三种 provider；`isDemo` 用户一律走 console；未注册的 NetID 只在 `EMAIL_INVITES_TO_UNREGISTERED=true` 时发邮件）+ `verify-email` + `resend-verification`（1 次/分钟）+ 验证邮件 HTML 模板 | B | P0 | 1.5h | T1.1 | ✅ |
| T1.3 | `GET /rooms`、`GET /rooms/:id`：按 date 聚合出每小时的 `slots[].state`（past / available / booked / mine / released）、`availableNow`、`nextAvailableHour`，支持 floor / minCapacity / features 筛选 | A | P0 | 1.5h | T0.4 | ✅ |
| T1.4 | `config/rules.js` + `services/bookingRules.js`（SPEC §4 的 8 条检查，按顺序返回第一个错误）+ `POST /bookings`（含 inviteNetids → members） | A | P0 | 2h | T1.1, T1.3 | ✅ |
| T1.5 | `GET /bookings/mine?scope=`、`GET /bookings/:id`、`POST /bookings/:id/release`；DTO 中由服务端计算 `can*` 标志 | B | P0 | 1h | T1.4 | ✅ |
| T1.6 | `POST /rooms/:roomId/checkin { code }`：找到签到窗口内本人（owner 或 member）的预约 | B | P0 | 0.5h | T1.4 | ✅ |

### 前端

| ID | 任务 | 角色 | 优先级 | 估时 | 依赖 | 状态 |
|---|---|---|---|---|---|---|
| T1.7 | AuthContext + ProtectedRoute；Login / Register / VerifyEmail 页面；未验证邮箱时的横幅 + 「重新发送」按钮；只接受 illinois 邮箱的表单校验 | D | P0 | 1.5h | T0.7, T1.1 | ✅ |
| T1.8 | **Find Rooms**：日期 / 楼层 / 人数 / 设备筛选，「现在可用」开关，RoomCard 显示下一个空闲时段，加载骨架和空状态 | C | P0 | 2h | T0.7, T1.3 | ✅ |
| T1.9 | **Room Detail**：日期选择（14 天内）、SlotGrid（最多 2 个连续时段，已订和已过时段禁用）、邀请 NetID 的 chip 输入、规则面板显示剩余额度、确认预约 → 成功弹窗 | C | P0 | 2h | T1.4, T1.8 | ✅ |
| T1.10 | **My Bookings**：Upcoming / History 两个 tab，状态标签，Release 二次确认，空状态引导去找房 | D | P0 | 1.5h | T1.5 | ✅ |
| T1.11 | **Check-in**：`/checkin/:roomId?code=` 落地页（大按钮）；My Bookings 里的「Check in」弹窗可手动输入 6 位房间码 | D | P0 | 1h | T1.6, T1.10 | ✅ |

**M1 验收**：新用户用 illinois 邮箱注册，收到真实验证邮件，点击后能预约；超出每天 2 小时或每周 2 次会看到友好提示；两个浏览器同时订同一时段，只有一个成功；能签到和释放。

> ✅ 12/7 本地验证通过（内存 MongoDB）：API 集成测试 87 项、浏览器流程测试 42 项（含 375 px 宽度）。**还差「真实验证邮件」**：代码已支持 Brevo / SMTP，但要等 B 在 Render 上配好 `EMAIL_PROVIDER=brevo`、`MAIL_FROM`、`BREVO_API_KEY`（见 PROGRESS Q4）；在那之前验证链接打印在服务器日志里。

---

## M2 · P1 自动释放与 Waitlist（目标：12/8 下午）

| ID | 任务 | 角色 | 优先级 | 估时 | 依赖 | 状态 |
|---|---|---|---|---|---|---|
| T2.1 | `jobs/sweep.js`：提醒、no-show 释放、offer 过期、补发 offer、完成、过期 waitlist（SPEC §6），用 `node-cron` 每分钟执行 + `maybeSweep` 中间件（30s 节流），全部基于 `clock.now()` 且幂等 | A | P1 | 2h | T1.4 | ✅ |
| T2.2 | `services/waitlistService.js` + 路由：join / mine（含排队位置）/ leave / decline / **claim（事务 + E11000 处理）** / `offerReleasedHours` | A | P1 | 2h | T2.1 | ✅ |
| T2.3 | `services/notify.js`：写 notification 并按需发邮件；模板：预约成功、被邀请、30 分钟提醒、waitlist offer、no-show 释放、hold；`/notifications` 路由 | B | P1 | 1.5h | T1.2 | ✅ |
| T2.4 | `POST /bookings/:id/confirm` + 前端 My Bookings 中的「I'm coming」按钮（提醒发出后才显示） | B + D | P1 | 0.5h | T2.1 | ✅ |
| T2.5 | **Waitlist 页**：我的排队（位置 #n）、offer 卡片 + 5 分钟倒计时（用 `/waitlist/mine` 返回的 `now` 校准）、Claim / Decline / Leave；Room Detail 中已订时段可点「Join waitlist」 | C | P1 | 2h | T2.2 | ✅ |
| T2.6 | NotificationBell：每 30 秒轮询，显示未读数，下拉列表，点击跳转 `link` 并标记已读 | D | P1 | 1h | T2.3 | ✅ |

**M2 验收**：用户 A 预约后不签到 → 10 分钟后（或 demo 时钟 +10 分钟）自动释放 → 排第一的用户 B 收到站内通知和邮件 → B 在 5 分钟内 claim 成功；B 不 claim 则 offer 转给 C。

> ✅ 本地验证覆盖自动释放、候补递补与认领、并发保护、通知及移动端流程。候补 API 已上线，线上完整验收见 T4.1。

---

## M3 · P2 Staff 与演示工具

| ID | 任务 | 角色 | 优先级 | 估时 | 依赖 | 状态 |
|---|---|---|---|---|---|---|
| T3.1 | `GET /staff/stats`（`$facet` 聚合）、`GET /staff/rooms`、`rotate-code`、`GET /staff/rooms/:id/qr`（PNG） | B | P2 | 1.5h | T1.4 | ✅ 房间和 QR 已推送，统计 API 已本地验证 |
| T3.2 | **Staff Dashboard** 页包含日期筛选、统计卡片、按房间表格、按小时图表，以及 QR 预览、打印和房间码轮换 | C | P2 | 2h | T3.1 | ✅ 房间管理已推送，统计页面已本地验证 |
| T3.3 | Demo 时钟：`settings.demoClockOffsetMs`、`GET /time`、`POST /staff/demo-clock`（调整后立即执行 sweep）；Dashboard 上的「+10 min / +30 min / Reset」面板；仅在 `DEMO_MODE=true` 时可用 | B | P2 | 1h | T2.1, T3.2 | ✅（面板做成每页顶部的提示条，不依赖 T3.2；另加 +5 min） |
| T3.4 | No-show hold：30 天内 ≥3 次 no-show → 7 天内不能订高峰时段；前端横幅显示解除时间 | A | P2 | 0.5h | T2.1 | ✅（随 T2.1 完成；横幅 M1 已有） |
| T3.5 | `npm run seed -- --history` 为开发库生成过去 30 天的历史预约样例 | B | P2 | 0.5h | T0.5 | ✅ 已验证重复运行不会重复插入 |

> M3 已实现并本地联调。房间管理和时钟已合入远端 `main`，统计和历史样例待推送。演示步骤见 [README → Demo clock](README.md#demo-clock) 和 [README → Staff dashboard](README.md#staff-dashboard)。录完视频记得点 **Reset**。

---

## M4 · 收尾与提交（12/8 晚，22:00 CT 前完成提交）

| ID | 任务 | 角色 | 估时 | 状态 |
|---|---|---|---|---|
| T4.1 | 跑一遍下面的端到端测试清单，修 bug | 全员 | 1h | 🔄 关键流程已本地联调，待线上验收和真实邮件验证 |
| T4.2 | 响应式检查（375 / 768 / 1280 px）、键盘可操作、焦点样式、颜色以外的状态提示 | D | 0.5h | 🔄 Staff 统计已检查三种宽度，待全站键盘与响应式验收 |
| T4.3 | 把 11/17 heuristic evaluation 的真实反馈填进 DESIGN_SPEC §13，每条对应一处修改 | 全员 | 0.5h | ✅ 同学反馈 3 条（P1–P3）+ 组内自查 6 条（S1–S6），附表单短版和视频旁白（§13.5） |
| T4.4 | 录 ≤3 分钟视频（脚本见下） | D（主）+ 全员 | 1.5h | ⬜ |
| T4.5 | 最终部署；README 填入线上链接和视频链接；确认 `uiucwp` 有仓库权限；填写 Google Form | B | 0.5h | ⬜ |

### 端到端测试清单

- [ ] 非 `@illinois.edu` 邮箱注册被拒
- [ ] 注册后收到验证邮件（检查垃圾邮件），点链接后横幅消失
- [ ] 未验证时点预约 → 提示先验证邮箱
- [ ] 筛选楼层、人数、设备后结果正确；「现在可用」正确
- [ ] 订 2 小时成功；同一天再订 → `RULE_DAILY_LIMIT` 提示
- [ ] 同一周第 3 次预约 → `RULE_WEEKLY_LIMIT` 提示
- [ ] 15 天后的日期无法选择
- [ ] 两个浏览器同时订同一时段 → 只有一个成功，另一个看到「刚被订走」
- [ ] 被邀请的 NetID 收到邮件，登录后在 My Bookings 能看到，并能签到
- [ ] 签到：错误房间码 → 报错；窗口外 → 报错；正确 → Checked in
- [ ] Release 后该时段立即重新可订
- [ ] 不签到 → 自动释放 → waitlist 第一人收到 offer → claim 成功
- [ ] offer 过期 → 转给第二人
- [ ] 学生访问 `/staff` → 403 页面
- [ ] 手机宽度下所有页面可用，无横向滚动
- [ ] 刷新任意页面不 404；退出登录后受保护页面跳转到 login

### 视频脚本（≤ 3:00）

1. **0:00–0:25 问题**：期末周找不到自习室，但很多被预约的房间是空的（Grainger 11 间房的规则）。目标用户：学生；次要用户：图书馆员工。
2. **0:25–0:45 注册**：illinois 邮箱注册 → 真实验证邮件。
3. **0:45–1:20 找房与预约**：筛选 → 每小时状态 → 选 2 小时 → 邀请组员 → 规则面板显示剩余额度（防错设计）。
4. **1:20–1:45 提醒与签到**：30 分钟提醒邮件 → 手机扫 QR → Checked in。
5. **1:45–2:25 核心卖点**：另一组不签到 → demo 时钟 +10 分钟 → 自动释放 → waitlist 用户收到 offer → 倒计时内 claim。
6. **2:25–2:45 Staff Dashboard**：no-show 率、使用率。
7. **2:45–3:00 设计决策**：heuristic evaluation 反馈了什么、我们改了什么（引用 DESIGN_SPEC §13）。

---

## 时间线一览（CT）

```
12/7 晚    M0 骨架 + 部署跑通
12/8 上午  M1 P0 主流程（前后端并行，以 SPEC §11 的接口为约定）
12/8 下午  M2 自动释放 + waitlist + 通知
12/8 傍晚  M3 Staff / Demo 时钟（视情况）
12/8 20:00 功能冻结 → 测试、填 heuristic 表、录视频
12/8 22:00 提交 Google Form（留 2 小时缓冲）
```

前端可以先按 SPEC §11 的 DTO 写 mock，不用等后端接口完成。

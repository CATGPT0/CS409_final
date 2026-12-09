# OpenRoom — 进度记录

> 每完成一个任务、做出一个设计决定或遇到阻塞，就在这里加一行（最新的写在最上面）。
> 任务定义见 [Task.md](Task.md)，设计见 [DESIGN_SPEC.md](DESIGN_SPEC.md)。

## 当前状态（2026-12-08）

| 里程碑 | 内容 | 状态 |
|---|---|---|
| Part A | Proposal | ✅ 已提交（10/27） |
| Part B | Prototype + heuristic evaluation | ✅ 已完成（11/17，`prototype.html`） |
| 规划 | 设计文档、任务拆解、README | ✅ 完成 |
| M0 | 骨架与部署 | ✅ 已上线 https://openroom-3iq9.onrender.com（只差 T0.1 的 `uiucwp` 权限） |
| M1 | P0 主流程（认证、找房、预约、签到） | ✅ 已上线（`3105b64`），真实邮件验收待确认（见 Q4） |
| M2 | P1 自动释放 + waitlist + 通知 | ✅ 已上线（`3b20776`，线上 `/api/waitlist/mine` 已存在） |
| M3 | P2 Staff Dashboard、演示时钟与历史样例 | ✅ 全部已实现并本地联调。房间管理、QR 和时钟已合入远端 `main`（`1f355c3`），统计和历史样例待提交与推送 |
| M4 | 测试、视频、提交 | 🔄 关键流程已本地验证，待最终部署、线上验收、设计评估记录、视频和表单 |

**最终提交截止时间**为 2026-12-08 23:59 CT（不能用 late day）。

学生端已实现认证、找房、预约和签到。自动释放、候补认领和站内通知已上线。Staff Dashboard 已实现房间管理、二维码预览和打印、房间码轮换、日期筛选和使用统计。开发库可用 `npm run seed -- --history` 生成演示数据。

**线上环境**：https://openroom-3iq9.onrender.com（Render 免费实例，由 `render.yaml` Blueprint 创建，push 到 `main` 自动部署）。数据库是 Atlas M0 `cluster0.4nmqbig`：线上用 `openroom` 库，本地开发用 `openroom-dev` 库。完整步骤和排错见 [README → Deployment](README.md#deployment-render--mongodb-atlas)。

## 下一步

1. 在 [Task.md](Task.md) 的「角色分配」表里填上 A/B/C/D 对应的成员
2. 仓库 owner：GitHub → Settings → Collaborators 添加 `uiucwp`（T0.1 剩余部分；最晚在 T4.5 前完成，对方接受邀请需要时间）
3. 把 Atlas 连接串（数据库用户密码）私下发给队友；每人按 [README → Local development](README.md#local-development) 配好 `.env`（库名用 `openroom-dev`）
4. 提交并推送 Staff 统计和历史样例，确认 Render 部署对应版本。线上检查 Staff 统计、QR 签到，以及「未签到 → 释放 → 候补收到并认领 offer」。验证后在演示时钟点 **Reset**。
5. 邮件（进行中）：Brevo 账号已建，Authorized IPs 拦截已确认关闭。剩下：在 Render 上用 **+ Add variable** 填 `MAIL_FROM`、`BREVO_API_KEY` 并重新部署，然后用自己的 `@illinois.edu` 在线上注册验收（步骤见 [README → Email](README.md#6-email-brevo)）。凭据放团队私密位置，**不要提交到 git**
6. Heuristic 说明已写进 [DESIGN_SPEC §13](DESIGN_SPEC.md#13-heuristic-evaluation-and-revisions)：表单里那段直接复制 §13.5，视频 2:45–3:00 用 §13.5 的旁白。剩下：补视频链接，提交 Google Form。

## 待确认 / 阻塞

| # | 问题 | 负责人 | 状态 |
|---|---|---|---|
| Q1 | A/B/C/D 角色对应哪位成员 | 全员 | 待定 |
| Q2 | 11/17 heuristic evaluation 的具体反馈（需要写进最终提交和视频） | 全员 | ✅ 已收集：角色太少、看不出哪些时间有空、时间相关流程没法演示，已写进 SPEC §13.2 |
| Q3 | Grainger 11 间房的真实房间号、楼层和设备（seed 里目前是占位值），可以从 LibCal 查 | 待定 | 待查 |
| Q4 | 发件邮箱用谁的（Brevo 需要验证发件地址；不要用 `@illinois.edu`，DMARC 会导致拒收） | B | 进行中：Brevo 账号已建，发件人验证和 Render 变量待确认 |

## 设计决策记录

| 日期 | 决策 | 原因 |
|---|---|---|
| 2026-12-08 | 标签页重新获得焦点或重新可见时调用 `/auth/me`；账号变了就更新头像、提示「已切换为 X」，并重新挂载当前页面（`Outlet key`）；在别的标签页退出登录的，跳回登录页 | 同一浏览器的标签页共用 cookie：在别的标签页换账号后，这个标签页的头像不变，但请求已经是新账号，测试时把 student2 的预约当成了 student1 的 |
| 2026-12-08 | Demo 时钟放在全站顶部的 `DemoClockBar`，Staff 可以调时。时钟超前时，学生也能看到调整后的时间 | Staff 在预约和候补流程中可以直接操作，学生可以看到页面使用的时间 |
| 2026-12-08 | 按钮为 +5 / +10 / +30 min 和 Reset（SPEC 原为 +10 / +30）；只能往前拨，每次最多 1 天，总共最多 7 天；Reset 不撤销已经发生的释放和 offer | +5 = offer 有效期，可以演示 offer 过期转给下一位；往回拨会让已释放的预约和时间对不上 |
| 2026-12-08 | 拨时间后先等正在运行的 sweep 结束，再按新时间跑一次（`runFreshSweep`） | `runSweep` 会共用正在进行的那次，而那次用的还是旧时间，toast 会显示「没有变化」 |
| 2026-12-08 | 前端新增 `lib/serverClock.js`：`/api/time` 的 `now − 本机时间` 存在这里，`libraryToday()`、`timeAgo()`、My Bookings 的「几点开放签到」都改用它；时钟变化时派发 `demo-clock:changed`，Find / Room Detail / My Bookings / Waitlist 重新加载，铃铛刷新 | 时钟超前后，前端用本机时间会显示错误的「今天」和「X 分钟前」 |
| 2026-12-07 | **offer 有效期间这个时段替排第一的人保留**：别人直接预约返回 `409 SLOT_HELD`（规则 #7b），房间页上显示为已订（`held: true`），可以加入 waitlist。SPEC §4 / §7 / §11.2 已同步 | SPEC 原来允许别人在 5 分钟内直接订走，「排第一的人有 5 分钟」就没有保证了 |
| 2026-12-07 | claim 时如果时段刚被占（`SLOT_TAKEN`），这条 waitlist 退回 `waiting`，保留原来的位置（SPEC 原为 `expired`） | 不是学生的错，不应该让他失去排队位置 |
| 2026-12-07 | WaitlistEntry 增加 `startAt` / `endAt`，以及 partial unique 索引 `uniq_offer_per_slot`（`status: 'offered'`） | sweep 可以直接按时间查询；数据库保证同一时段最多一个 offer，两次 sweep 同时运行也不会发两个 |
| 2026-12-07 | Booking / WaitlistEntry / Notification 的 `createdAt` / `updatedAt` 改用 `clock.now()` | 开 demo 时钟时，「最近 24 小时」和「预约是否在开始之后创建」的判断要和其他时间一致 |
| 2026-12-07 | 通知先写数据库，邮件在后台发，不等待结果 | Brevo 超时最长 10 秒；sweep 和请求不能被邮件拖慢；站内通知总是有 |
| 2026-12-07 | 开始之后才建的预约（walk-in、claim）不发 30 分钟提醒 | 这些学生已经在门口了 |
| 2026-12-07 | `GET /waitlist/mine` 返回 `{ now, entries, recent }`；倒计时用 `now` 校准 | 不依赖 T3.3 的 `/api/time`（只在 `DEMO_MODE` 下才有）；手机时间不准也不影响 |
| 2026-12-07 | `DELETE /waitlist/:id` 对 offered 的条目等同于 decline（下一位拿到 offer） | 前端不用区分两种状态 |
| 2026-12-07 | **可以预约正在进行的这一小时**（剩余 ≥ 20 分钟，`RULES.WALK_IN_MIN_REMAINING_MIN`）；这种预约的签到截止 = 预约时间 + 10 分钟（和 waitlist claim 一样）。SPEC §4 #3 已同步 | SPEC §11.2 的示例里当前小时是 `available`，「现在可用」开关也需要能直接订；原来的「首个时段必须在未来」会让「现在可用」的房间点进去却订不了 |
| 2026-12-07 | 新增 `GET /bookings/quota?date=`；`GET /rooms` 响应增加 `today`、`maxDate`；booking DTO 增加 `checkinOpensAt`、`reminderSentAt`、`checkedInAt`、`releasedEarly`；签到成功时若同组已签到返回 `alreadyCheckedIn: true`。SPEC §11 已同步 | 规则面板要显示剩余额度；前端日期选择要用图书馆时区的「今天」；My Bookings 要显示「几点开放签到」 |
| 2026-12-07 | 被邀请的 NetID 只有**已验证邮箱**的账号会立即成为 member；未注册或未验证的在验证邮箱时自动加入（`attachPendingInvites`） | 防止有人用别人的 NetID 注册后看到别人的预约；同时不用等对方注册就能邀请 |
| 2026-12-07 | `verify-email` 成功后直接设置登录 cookie | 学生常在手机上点邮件里的链接，不用再登录一次；token 是一次性的 |
| 2026-12-07 | 注册后重新发送验证邮件的 1 分钟限制用 `verifyTokenExpires − 24h` 推算上次发送时间 | 不用给 User 加字段 |
| 2026-12-07 | `authRateLimit`（20 次 / 15 分钟 / IP）只加在 register / login / verify-email 上，不加在 `/auth/me` | 每次打开页面都会调 `/auth/me`，限流会把正常用户锁住 |
| 2026-12-07 | 预约规则 #7（时间重叠）同时检查「作为 member」的预约，也检查同一个房间 | 一个人不能同时在两个房间；同房间重叠时提示「你已经订了」比 `SLOT_TAKEN` 更准确 |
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
| 2026-12-07 | 线上库 `openroom`、本地开发库 `openroom-dev`，放在同一个 Atlas 集群 | 本地可以随意造数据、`--reset`，不会影响线上；M0 免费集群放两个库没问题 |
| 2026-12-07 | Atlas 给程序单独建一个 readWrite 数据库用户，不用 admin 用户 | 密码会放进 Render 和队友电脑，且 IP 白名单是 `0.0.0.0/0`；泄露时损失只限于数据，换密码也不影响别的用户 |
| 2026-12-07 | 新增可选环境变量 `DNS_SERVERS` | 电脑 DNS 是 `127.0.0.1`（VPN / 代理软件）时，Node 查不到 `mongodb+srv://` 的 SRV 记录，报 `querySrv ECONNREFUSED`；设置后 server 用指定的 DNS 查询 |
| 2026-12-07 | 不做：LibCal 集成、找回密码、推送通知、多建筑 seed | 时间不够；数据模型支持以后扩展 |

## 变更日志

### 2026-12-08（Heuristic evaluation 说明）
- `DESIGN_SPEC.md` §13 重写：评估过程（13.1）；同学反馈 P1–P3 → staff 角色、房间卡片的横向时间轴、demo 时钟（13.2）；组内自查 S1–S6 → 真实二维码签到、14 天日期选择、按小时的 waitlist、规则执行和剩余额度、offer 倒计时、用户菜单（13.3）；其他原则怎么用在设计里（13.4）；表单短版和视频旁白（13.5）
- 二维码没有明确是同学提的，所以归到组内自查（原型里本来就有 "Simulate QR check-in"）；没有 11/17 的原始评分，表里不写严重程度

### 2026-12-08（跨标签页切换账号）
- `context/AuthContext.jsx`：登录状态下，`focus` / `visibilitychange` 时重新取 `/auth/me`（替代原来只在未验证邮箱时检查）；内容没变就不更新，网络错误不退出登录，401 仍由 `api:unauthorized` 处理
- `components/Layout.jsx`：账号从 A 变成 B 时弹出提示，并让 `<Outlet key>` 加 1，当前页面重新加载
- 测试（Playwright，同一浏览器两个标签页）10 项：切换前不变、获得焦点后头像变 D2 并提示、My Bookings 不再显示 student1 的预约、同一账号再次获得焦点不提示、别处退出后跳到登录页、正常登录跳转不受影响、无 JS 报错；demo 时钟和 staff 页面的测试重跑通过

### 2026-12-08（Staff 房间管理、使用统计和历史样例）

- 房间管理支持预览和打印二维码、轮换签到码。学生到房间门口可扫码或手输六位码完成签到。已验证旧码失效、新码可签到、学生无法访问管理接口。
- Staff 统计支持日期筛选、总览卡片、房间表格和按小时图表。按小时表将预约总数和未到场分列，Room usage 的公式和所选期间累计小时数放在总览下方。
- 开发库可用 `npm run seed -- --history` 生成最近 30 个完整日的预约样例。样例使用专用账号，重复运行可避免重复插入。
- 通过构建、隔离 MongoDB 和 Chrome 验证统计口径、无数据、日期筛选、早退时长、权限和重复生成。回归了 QR 签到和演示时钟，并在 375、768、1280 px 检查统计布局。

### 2026-12-08（T3.3 Demo 时钟）
- server：`services/demoClock.js`（`timeInfo`、`shiftDemoClock`、`resetDemoClock`，偏移量同时写内存和 `settings`）、`routes/time.js`（`GET /api/time`，公开，挂在 `maybeSweep` 之前）、`routes/staff.js`（`requireAuth + requireRole('staff')`，`POST /staff/demo-clock`；T3.1 的接口也放这里）、`jobs/sweep.js` 新增 `runFreshSweep()`；`DEMO_MODE` 关闭时两个接口都返回 404 `DEMO_MODE_OFF`
- client：`components/DemoClockBar.jsx`（挂在 Layout）、`api/time.js`、`lib/serverClock.js`；`lib/time.js` 的 `libraryToday` / `timeAgo` 默认用服务器时间；Find / RoomDetail / MyBookings / Waitlist 监听 `demo-clock:changed`
- 文档：README 新增「Demo clock」一节（含视频演示步骤）、SPEC §10 / §11.6、Task.md T3.3、`.env.example`
- 测试（内存 MongoDB 副本集，未提交到仓库）：API 30 项（权限 401 / 403、参数校验、拨到第二天 2:12 PM → no-show 释放 → s2 收到 offer 和通知 → +5 min offer 过期 → s3 拿到并 claim 成功、7 天上限、Reset、偏移量写入 settings、`DEMO_MODE` 关闭时 404）；Playwright 15 项（学生在真实时间看不到提示条、staff 点 +10 min 后 toast 显示释放结果、学生页面获得焦点后出现 offer 卡片且倒计时按服务器时间、History 显示 No-show、375 px 无横向滚动、UI 上 Reset、无 JS 报错）

### 2026-12-07（M2）
- 新依赖（server）：`node-cron`
- T2.1：`jobs/sweep.js`（`runSweep(now)` 六个步骤，同一进程内同时调用会共用正在进行的那次；`startSweepJob()` 每分钟一次；启动时先跑一次）、`middleware/maybeSweep.js`（API 请求前最多 30 秒一次，挂在 `/health` 之后）
- T2.2：`services/waitlistService.js`（join、listMine 带排队位置、offerSlot / offerReleasedHours / expireOffer、claimOffer 用 `session.withTransaction`、leaveOrDecline、closeOwnEntriesFor）、`routes/waitlist.js`；release 后立即把空出的时段 offer 出去
- T2.3：`services/notify.js`（`notifyUsers(ids, build)`）、`emailTemplates.js` 新增 6 个模板（booking created / invited / reminder / offer / released no-show / cancelled by owner / hold）、`routes/notifications.js`；预约成功通知 owner 和成员，owner 释放时通知成员
- T2.4：`POST /bookings/:id/confirm`、`canConfirm()`；My Bookings 的「I'm coming」按钮
- T2.5：Waitlist 页（offer 卡片 + `Countdown`、排队列表、Recent、Leave 二次确认、claim 成功弹窗）；`SlotGrid` 的 `onBookedClick`：已订时段可点击加入 waitlist；RoomDetail 的加入确认框（额度用完时提示 claim 不了）
- T2.6：`NotificationBell`（30 秒轮询 + 窗口获得焦点时刷新，新 offer 弹 toast，Mark all read），挂在 Layout 的 Header `actions`
- T3.4：no-show hold 在 sweep 的 no-show 步骤里计算（`applyNoShowHold`）
- 修复（M1 遗留）：RoomDetail 额度条用完时的 class `empty` 和 EmptyState 的 `.empty` 样式冲突，显示成一个灰色虚线框 → 改名 `is-empty`
- 测试（内存 MongoDB 副本集，未提交到仓库）：API 70 项、Playwright 浏览器流程，见 Task.md M2 验收

### 2026-12-07（邮件配置）
- `render.yaml`：`EMAIL_PROVIDER` 改为 `brevo`（`cdbfc63`），以免 Blueprint 同步时被改回 `console`；`MAIL_FROM` / `BREVO_API_KEY` 没填时 mailer 仍会退回 console，并在日志里提示
- README → Email：补充 Brevo 的 Authorized IPs 必须对 API keys 保持关闭（Render 免费实例出口 IP 不固定，否则报 `401 … unrecognised IP address`），以及 Render 上缺少的变量用 **+ Add variable** 添加
- M1 已部署（`3105b64`）：线上 `/api/health` 正常，demo 账号能通过 API 登录，`/api/rooms` 返回新格式，`/login`、`/rooms/…`、`/checkin/…`、`/bookings` 刷新不 404

### 2026-12-07（M1）
- 新依赖（server）：`jsonwebtoken`、`express-rate-limit`、`zod`、`nodemailer`
- T1.1：`middleware/auth.js`（JWT httpOnly cookie `openroom_token`、`requireAuth / requireVerified / requireRole`、`authRateLimit`）、`routes/auth.js`（register / login / logout / me / verify-email / resend-verification）；`STAFF_EMAILS` 注册时给 staff 角色
- T1.2：`services/mailer.js`（console / smtp / brevo；配置不全时自动退回 console；`isDemo` 一律 console；`unregistered: true` 只在 `EMAIL_INVITES_TO_UNREGISTERED=true` 时发送；失败只记日志不抛错）、`services/emailTemplates.js`（验证邮件 HTML + 纯文本）
- T1.3：`services/roomAvailability.js` + `routes/rooms.js`（slot 状态 past / available / booked / mine / released，`availableNow`、`nextAvailableHour`，floor / minCapacity / features / availableNow 筛选）
- T1.4：`services/bookingRules.js`（SPEC §4 的 1–7 条按顺序检查，消息写给人看）、`services/bookingService.js`（插入 + E11000 → `SLOT_TAKEN`、邀请 NetID 规范化、DTO 和 `can*` 标志）、`POST /bookings`
- T1.5：`GET /bookings/mine?scope=`、`GET /bookings/:id`（非参与者返回 404）、`POST /bookings/:id/release`、`GET /bookings/quota`
- T1.6：`POST /rooms/:roomId/checkin`（先校验房间码，再找窗口内的预约；太早 / 太晚分别提示开放和关闭时间）
- T1.7：`AuthContext`、`ProtectedRoute` / `GuestOnlyRoute`（登录后跳回原页面，只接受站内路径）、Login（含「填入 demo 账号」）、Register（illinois 邮箱校验）、VerifyEmail（验证 / 「去收件箱看看」页）、未验证横幅 + 带倒计时的「重新发送」
- T1.8：Find Rooms（筛选存在 URL 里、统计卡片、RoomCard 带每小时状态条、骨架屏、空状态）
- T1.9：Room Detail（15 天日期条、SlotGrid 最多 2 个连续小时、NetID chip 输入、剩余额度面板、按钮禁用时说明原因、成功弹窗、`SLOT_TAKEN` 时刷新）
- T1.10：My Bookings（Upcoming / History tab、状态标签、Release 二次确认、每 60 秒刷新、`?highlight=` 高亮）
- T1.11：`/checkin/:roomId?code=` 落地页（大按钮；QR 码过期时改为手动输入）；My Bookings 里的签到弹窗
- 测试（内存 MongoDB，未提交到仓库）：API 集成测试 87 项（全部规则、6 个并发请求抢同一时段只有 1 个成功、签到窗口、释放后时段立即可订、未注册被邀请人验证后自动加入）；Playwright 浏览器测试 42 项（注册 → 验证 → 找房 → 预约 → 成员可见 → 签到 → 释放 → 登出，1280 / 375 px 无横向滚动，无 JS 报错）

### 2026-12-07（T0.6 部署）
- 线上地址 https://openroom-3iq9.onrender.com（Render Blueprint，服务名 `openroom`，Free；`openroom.onrender.com` 已被别人占用，所以带后缀）
- Atlas M0 集群 `cluster0.4nmqbig`：readWrite 数据库用户，IP 白名单 `0.0.0.0/0`；线上库 `openroom` 已 seed（11 间房、4 个 demo 账号），本地开发库 `openroom-dev` 也已 seed
- 验证通过：`/api/health` 返回 `{"ok":true,"db":"up"}`，首页正常，刷新 `/bookings` 返回 200
- 修复：本机 DNS 为 `127.0.0.1` 时 seed 报 `querySrv ECONNREFUSED` → 新增 `DNS_SERVERS`（`server/src/db.js`、`config/env.js`、`.env.example`）
- README 重写「Local development」和「Deployment」：Atlas / Render 的详细步骤（按 Atlas 新版菜单）、GitHub 授权、`APP_URL`、PowerShell 和 Bash 两种 seed 命令、验收表、排错表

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

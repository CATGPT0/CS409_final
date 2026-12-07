# OpenRoom — 进度记录

> 每完成一个任务、做出一个设计决定或遇到阻塞，就在这里加一行（最新的写在最上面）。
> 任务定义见 [Task.md](Task.md)，设计见 [DESIGN_SPEC.md](DESIGN_SPEC.md)。

## 当前状态（2026-12-07）

| 里程碑 | 内容 | 状态 |
|---|---|---|
| Part A | Proposal | ✅ 已提交（10/27） |
| Part B | Prototype + heuristic evaluation | ✅ 已完成（11/17，`prototype.html`） |
| 规划 | 设计文档、任务拆解、README | ✅ 完成 |
| M0 | 骨架与部署 | ⬜ 未开始 |
| M1 | P0 主流程（认证、找房、预约、签到） | ⬜ 未开始 |
| M2 | P1 自动释放 + waitlist + 通知 | ⬜ 未开始 |
| M3 | P2 Staff dashboard + demo 时钟 | ⬜ 未开始 |
| M4 | 测试、视频、提交 | ⬜ 未开始 |

**距截止**：2026-12-08 23:59 CT（Final Submission，不能用 late day）。

**代码进度**：仓库中还没有代码，目前只有 proposal、prototype 和本组文档。

## 下一步

1. 在 [Task.md](Task.md) 的「角色分配」表里填上 A/B/C/D 对应的成员
2. B：T0.1 建仓库，添加 `uiucwp` 为 Reporter，提交文档
3. A / C 并行开始 T0.2 / T0.3 骨架
4. B：申请 MongoDB Atlas M0 和 Brevo 账号（注册时验证发件邮箱），把凭据放进团队共享的私密位置，**不要提交到 git**
5. 全员：找出 11/17 heuristic evaluation 的反馈记录，准备填 DESIGN_SPEC §13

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
| 2026-12-07 | 不做：LibCal 集成、找回密码、推送通知、多建筑 seed | 时间不够；数据模型支持以后扩展 |

## 变更日志

### 2026-12-07
- 根据 proposal、prototype 和 req.md 完成整体方案
- 新增 `DESIGN_SPEC.md`（架构、数据模型、业务规则、状态机、API、前端设计规范、heuristic 表格模板）
- 新增 `Task.md`（M0–M4 任务拆解、优先级、验收标准、测试清单、视频脚本）
- 新增 `README.md`（项目介绍、本地开发、部署指南）
- 新增本文件

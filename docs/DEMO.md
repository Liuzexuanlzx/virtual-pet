# 7-Minute Course Demo

## Preparation

1. Run `npm run dev:world`.
2. 打开 Home：`http://127.0.0.1:3000/`。
3. 准备第二个浏览器上下文或窗口打开 `/world`。
4. 保持浏览器缩放 100%，窗口至少 1280px 宽。
5. 确认 `http://127.0.0.1:8787/health` 返回 `ok: true`。

## 0:00–0:40 — Home：照护与探索摘要

- 从 **My room** 开始。
- 喂食 Fresh fish，指出 Fullness 从较低值升高。
- 指出 **World readiness**：Fullness、Energy、55% 等 readiness 信息。
- 指向 **Field Notes**：`0/20` 或当前探索进度，以及下一个空白区域。
- 打开 Customize，简单展示颜色、附件和体型；强调这些数据会进入 3D 世界。

## 0:40–1:20 — 入口：状态确实被携带

- 回到 Home，点击 **Take Momo outside**。
- 入口页展示：
  - 20 garden zones；
  - 16 resident pairs；
  - 当前 Fullness / Energy / readiness；
  - `Outfit + care synced`；
  - 下一个 Field Notes 目标。
- 输入昵称并进入世界。

## 1:20–2:10 — 世界、镜头与宠物状态

- 指出 136m 共享世界和默认第一人称镜头；点击画布捕获鼠标，`V` 可切换第三人称。
- 展示 Blender 蒙皮角色、宠物附件、头看向、脚步粒子。
- 打开顶部音量按钮，展示程序化风声/鸟鸣，再静音。
- 指出 HUD：
  - 服务端连接状态 `SERVER`；
  - 全服 online 人数；
  - FPS；
  - 当前 Zone / Weather；
  - Mood / Fullness / Energy / Field Notes。
- 说明当前宠物的体型、颜色和附件来自 Home。

## 2:10–3:00 — 双客户端与兴趣管理

- 在第二个浏览器上下文进入世界。
- 两端应看到总在线人数增加，并在广场附近看到彼此。
- 说明服务端不是向所有人广播全部位置：
  - 同区域或 42m 内才同步 presence；
  - 总人数由独立的 `world-meta` 维护；
  - 服务端最大 64 客户端。
- 如果时间允许，运行 `npm run smoke:load` 展示 24 客户端、3 个远距离兴趣组。

## 3:00–3:50 — Map 与探索进度

- 打开 `M`。
- 展示 20 个区域、POI、玩家/宠物 marker。
- 指出未发现区域为低饱和状态，右侧有 Field Notes 进度。
- 选择 **Fetch field**，显示 waypoint line。
- 使用 **Demo travel** 跳到 Play Garden。
- 说明新区域：Festival Green、Lavender Farm、Sunrise Terrace、Crystal Falls。

## 3:50–4:40 — 宠物互动与服务端锁

- 用 Nearby 选中另一个玩家的宠物。
- 展示 Fullness / Energy / 距离 / 权限状态。
- 点击 **Pet**：
  - 3D heart / sparkle；
  - 宠物 Pet 动画；
  - 服务端 target lock；
  - 第二个客户端收到同步互动。
- 说明服务端会拒绝过远互动与并发占用。
- 如果当前状态过低，返回 Home 喂食或休息后再试。

## 4:40–5:30 — Chat、天气与共享活动

- 打开 Chat，发送 `Hello!` 到 World。
- 第二个客户端收到消息；说话者播放 Speak Clip 与 3D 气泡。
- 切换天气到 Golden hour，两个客户端共享变化。
- 开始 45 秒 fetch challenge，投球并展示共享 score。
- 说明 Shared fetch 仍是单一活动原型，生产版需要活动实例、奖励与反作弊。

## 5:30–6:10 — 新增区域与视觉工程

- 用 debug console 快速传送到：
  - **Festival Green**：maypole、bunting、picnic blankets；
  - **Lavender Farm**：windmill、greenhouse、lavender rows；
  - **Sunrise Terrace**：layered lookout、telescope、sundial；
  - **Crystal Falls**：cliffs、waterfall、pool、ferns。
- 说明静态场景已按材质合批，阴影相机跟随玩家，远处角色使用资产/动画 LOD。

## 6:10–7:00 — 需求、限制与结论

- 展示 `docs/REQUIREMENTS.md`。
- 当前矩阵：247 条需求，184 已实现，34 部分实现，29 设计/未来项。
- 展示动作面板：Wave、Cheer、Dance、Point、Throw 与 Pet trick，并指出远端玩家和宠物都会同步动作。
- 明确说明：
  - 有真实 WebSocket 主链路和 24 客户端压力测试；
  - 但没有账号、数据库、权威移动、空间索引、透明分片；
  - 角色仍是生成式低模，不是商业级手工资产；
  - 宠物移动是 steering，不是 NavMesh/IK。
- 结束在 Crystal Falls 或双人宠物互动画面。

## Failure recovery

- 宠物卡住：debug console → **Recall pet**。
- 位置错误：Map → POI → **Demo travel**。
- WebSocket 无法连接：页面会显示 `Retrying` 并降级到浏览器通信。
- 服务端崩溃：重新运行 `npm run dev:world`，客户端会指数退避重连。
- 双客户端现场失败：用 `npm run smoke:ws` 的证据截图继续说明。

## Questions to expect

### 这是一个世界还是很多房间？

面向用户只有一个逻辑公共世界。未来可以为了容量做透明技术分片，但用户不创建或选择房间。

### 为什么还需要 BroadcastChannel？

它只是课程演示降级路径。正式演示主链路是 WebSocket；服务端负责兴趣管理、互动距离校验、锁、限流和可观测指标。

### 如何扩展到更多玩家？

使用权威移动、空间网格、delta compression、网络优先级、跨进程 handoff 和透明分片。当前项目已经实现了简化版兴趣管理，但不是生产 MMO 架构。

### 为什么不能称为商业级成品？

因为世界内容量、角色美术、面部/布料/IK、账号与审核、权威网络、长期运营工具和移动端体验仍不足。项目应称为 production-inspired course vertical slice。

# Virtual Pet

一个以 **Home 私人照护 → Sunny Meadow 公共共享世界** 为主线的 3D 虚拟宠物课程项目。技术栈为 React、TypeScript、Three.js、Vite 与 Node.js WebSocket。

项目目标不是伪装成商业 MMO，而是把课程作业里最容易被忽略的产品链路做完整：宠物外观与照护状态能带入世界，世界能容纳多名玩家与宠物，互动有真实服务端校验，地图与探索有长期反馈，3D 画面与性能有明确预算。

> 当前定位：**production-inspired course vertical slice**。已有 WebSocket 主链路、兴趣管理、服务端互动锁和 24 客户端压力验收；但仍没有账号、数据库、权威移动模拟、空间索引、透明分片与内容审核，不能称为生产级 MMO。

![Virtual Pet Home](docs/screenshots/home-v5.png)

![Virtual Pet entry screen](docs/screenshots/entry-v5.png)

## 核心体验

### 1. Home 与世界是同一只宠物

- 物种、颜色、分部位染色、附件、附件颜色与体型都会进入 3D 世界。
- Fullness、Energy、Mood、Sleeping 状态实时影响世界中的宠物：
  - 过饿或过累时不能开始主动玩耍和捡球；
  - 精力影响移动速度；
  - 睡眠状态使用 Sleep 动画，抚摸可唤醒；
  - 独立性与好奇心影响跟随距离和漫游范围。
- 世界中玩耍和丢球会消耗 Home 的精力，并写回共享本地状态。
- 附件不是贴图假装饰，而是挂接在真实蒙皮角色头部位置的 3D 网格。

### 2. 第一人称带宠探索

- 默认从玩家眼睛高度进入世界，不再以俯视第三人称开始。
- 点击 3D 世界可捕获鼠标；拖动鼠标环顾，`Esc` 释放；`V` 可切换第三人称。
- 第一人称拥有双臂、袖口、手部、行走摆动、奔跑 FOV 和头部 bob。
- 宠物始终跟随在视野前方偏右，并保留 Follow、Recall、Sleep、Play 与 Trick 状态。
- 玩家可执行 Wave、Cheer、Dance、Point、Throw；宠物可执行 Dance、Beg、Spin 等动作。
- 动作面板支持 `Wave / Cheer / Dance / Point / Throw / Pet trick` 六种动作与快捷键 `1–6`，远端的玩家和宠物动作会通过 presence 同步。
- 第三人称镜头会检测树木、长椅、灯柱与大型场景道具，自动收近以避开遮挡。

### 3. 一个持续存在的共享世界

- **20 个区域，约 136 米直径**，没有用户可见的房间列表或房间码。
- **16 组 deterministic residents**：NPC 按共享时钟巡逻，不会因每个标签页随机生成不同世界。
- 新区域包括 Festival Green、Lavender Farm、Sunrise Terrace 与 Crystal Falls。
- WebSocket 主链路支持跨浏览器上下文联机；不可用时自动降级为同源 BroadcastChannel。
- 服务端最多 64 名玩家，使用 **42m 距离 + 同区域** 的兴趣管理，只向客户端同步相关玩家与宠物。
- 24 客户端自动化测试验证：所有客户端共享总人数，但每个客户端只看到本兴趣组内的 7 名邻近玩家。

### 4. 探索不是一张静态地图

- 进入新区域会写入本地 Field Notes，并给出一次探索提示。
- 全屏地图和 Home 卡片都显示 `已发现 / 20` 的进度与下一个空白区域。
- 地图、POI、道路、玩家箭头、宠物标记和未发现区域状态都由同一份世界坐标数据生成。
- 支持 waypoint、距离提示、3D 目的地圆环与课程演示用快速旅行。

### 5. 社交互动

- Nearby 列表、点击 3D 实体选择、距离检查与权限检查。
- Pet、Play、Wave 三类互动；远端宠物可被其他玩家抚摸。
- 服务端校验互动距离，并用 target lock 防止多个客户端同时占用同一互动目标。
- Nearby 与 World 两个聊天频道；服务端聊天限流、长度限制与本地屏蔽。
- 3D 对话气泡、最近说话动画、快捷短语、玩家隐藏与本地报告记录。
- 宠物允许/拒绝被抚摸、帮助面板、照片模式与共享 fetch 小游戏。

### 6. 角色与动画

- 三个 Blender 生成并蒙皮的玩家角色：21 根骨骼、14 个动画 Clip、约 28k 三角形。
- 四种 Blender 生成并蒙皮的宠物基础体型：24 根骨骼、12 个动画 Clip、约 23k 三角形。
- Idle、Walk、Run、Wave、Pet、Play、Sit、Sleep、Speak、PhotoPose 等状态通过 AnimationMixer 交叉淡化。
- 在 Clip 之上叠加呼吸、体重转移、肩胯反向摆动、前臂与手腕动作，以及非对称待机姿态。
- 宠物在跟随、漫游和停留时会偶尔嗅地、歪头、抖身或抖耳，并短暂调整步速。
- 头部 gaze、眨眼、嘴部说话、宠物情绪光环、脚步粒子、柔和阴影和 3D 附件。
- 近处才加载高精度 GLB；远处保留低成本 fallback，避免 20 区世界一次性加载全部蒙皮角色。

### 7. 场景与渲染工程

- 程序化天空、云、雾、草地、花、蝴蝶、雨、夜间萤火虫、灯光与金色时刻。
- Crystal Falls 使用动态水束着色器、底部泡沫、循环水雾与分层岩石，而不是静态矩形水幕。
- 固定种子生成不同服装、站姿、坐姿与交谈姿态的环境居民，并加入灯柱小鸟和生活道具。
- 静态场景按材质合批，显著减少树木、石块、围栏和装饰物的 draw call。
- 阴影相机跟随玩家，只覆盖当前近场，避免为整个 136 米世界重复渲染阴影。
- 自适应分辨率、Bloom 关闭策略、动画 LOD、标签与路牌距离裁剪、粒子数量上限。
- 程序化风声、鸟鸣与天气音色；进入世界后由用户手势启动，可随时静音。
- 世界路由按需加载，Home 首屏不会再被全部 Three.js 世界逻辑阻塞。

## 截图

| Shared meadow | 20-zone world map |
|---|---|
| ![World](docs/screenshots/world-v5.png) | ![Map](docs/screenshots/map-v5.png) |

| Home care + Field Notes | Entry / carried state |
|---|---|
| ![Home](docs/screenshots/home-v5.png) | ![Entry](docs/screenshots/entry-v5.png) |

| Remote pet selection | Shared fetch activity |
|---|---|
| ![Selected pet](docs/screenshots/selected-v5.png) | ![Activity](docs/screenshots/activity-v5.png) |

| Crystal Falls | Festival Green |
|---|---|
| ![Crystal Falls](docs/screenshots/crystal-falls.png) | ![Festival Green](docs/screenshots/festival-green.png) |

## 运行方式

```bash
npm install
npm run dev:world
```

`dev:world` 会同时启动：

- Vite: `http://127.0.0.1:3000/`
- WebSocket: `ws://127.0.0.1:8787/world`
- Health: `http://127.0.0.1:8787/health`
- Metrics: `http://127.0.0.1:8787/metrics`

如果只需要同源浏览器降级模式：

```bash
npm run dev
```

Home 是私人照护空间；点击 **Take your companion outside** 或访问：

```text
http://127.0.0.1:3000/world
```

### 双客户端演示

1. 在第一个浏览器上下文进入世界并输入昵称。
2. 在第二个浏览器上下文打开 `/world`，输入不同昵称。
3. 两端应显示同一总在线人数，并在相近区域看到彼此和宠物。
4. 一起走动、聊天、改变天气、抚摸远端宠物并参与 fetch。

## 操作

| 动作 | 操作 |
|---|---|
| 移动 | `WASD` 或方向键，相对第一人称视线移动 |
| 奔跑 | `Shift` |
| 观察 | 点击画布锁定鼠标，移动鼠标；或拖拽画布 |
| 释放鼠标 | `Esc` |
| 切换第一/第三人称 | `V` 或顶部视角按钮 |
| 玩家/宠物动作 | 顶部动作按钮或 `1–6` |
| 第三人称缩放 | 鼠标滚轮 |
| 选择玩家/宠物 | 点击模型或使用 Nearby |
| 地图 | `M` 或 Map 按钮 |
| 聊天 | `C` 或 Chat 按钮 |
| 关闭覆盖层 | `Esc` |
| 移动端移动 | 屏幕方向键 |
| 世界声音 | 顶部音量按钮 |

## 验收命令

```bash
npm run lint
npm run build
npm run validate:assets
npm run smoke:world
npm run smoke:character
npm run smoke:resolution
npm run smoke:ws
npm run smoke:load
```

- `smoke:world`：Home 喂食 → Fullness 增加 → 进入世界后状态一致 → Field Notes 写入 → Walk/Pet/Speak 动画 → 双标签聊天/天气/共享活动。
- `smoke:character`：固定机位检查玩家待机/行走/挥手/坐下、宠物待机/行走/玩耍，并执行轮廓视觉回归。
- `smoke:resolution`：验证高 DPI 渲染上限与低帧率动态分辨率降级。
- `smoke:ws`：两个隔离浏览器上下文通过 WebSocket 同步 presence 与聊天，而不是同源 BroadcastChannel。
- `smoke:load`：24 个 WebSocket 客户端分布在 3 个相距超过兴趣半径的区域，验证总在线人数与近场可见集合。
- `validate:assets`：验证 GLB、Skin、骨骼、动画 Clip、材质、三角形预算、逐顶点四骨权重归一化与 `.blend` 源文件。

截图与测试证据默认写入 `/tmp/virtual-pet-check`、`/tmp/virtual-pet-ws-check`。

## 项目结构

```text
src/
  App.tsx                       App shell、路由与 world code-splitting
  pages/
    Care.tsx                    Home 照护、Field Notes 摘要、World readiness
    World.tsx                   入口、HUD、聊天、互动、地图与演示工具
  components/
    WorldCanvas.tsx             React ↔ Three.js 生命周期
    WorldMap.tsx                20 区地图、MiniMap、探索状态与 POI
  world/
    petWellbeing.ts             Home → World 照护状态推导
    useWorldDiscovery.ts        探索进度与持久化
    useWorldPresence.ts         WebSocket 主链路、重连与浏览器降级
    worldAudio.ts               程序化环境声音
    worldData.ts                Zone、POI、Resident、Packet 与 Snapshot 契约
  three/
    world.ts                    玩家、宠物、相机、互动、LOD 与同步
    firstPersonView.ts          第一人称手臂、袖口、手部与动作姿态
    worldBuilders.ts            场景、静态合批、天气、植被与程序化道具
    worldAssets.ts              GLB 加载、材质 tint、附件与骨骼动画
server/
  world-server.mjs              Presence、兴趣管理、互动锁、Meta 与 Metrics
scripts/
  world-smoke.mjs               完整 Home → World Playwright 验收
  ws-smoke.mjs                  双浏览器上下文 WebSocket 验收
  ws-load.mjs                   24 客户端兴趣管理压力验收
  validate-world-assets.mjs     Blender 资产与动画预算验收
```

## Requirement Matrix

见 [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)。

当前快照：

- **247** 条可验收需求
- **184** 条已实现
- **34** 条部分实现
- **29** 条仍为设计/未来项

剩余工作主要集中在账号与持久身份、权威移动、空间索引与分片、内容审核、生产资产、导航网格、移动端可用性、长时稳定性和商业级内容生产工具。

## 实时 3D 研究记录

见 [docs/REALTIME-3D-RESEARCH.md](docs/REALTIME-3D-RESEARCH.md)。本轮角色、动态分辨率、模块化与视觉回归的取舍均有外部资料依据。

## 视觉审计

项目保留一份明确的质量批评：[docs/VISUAL_AUDIT.md](docs/VISUAL_AUDIT.md)。

当前仍然不是市场成品：场景以程序化低模为主，角色仍是脚本生成的蒙皮资产，没有手工雕刻、生产级 UV、面部 BlendShape、布料模拟、NavMesh、手工动画状态机与完整音频资产。上述差距不会通过继续堆 HUD 来弥补。

## Blender 资产

```text
3 player variants: 21 bones, 14 clips each
4 pet species:     24 bones, 12 clips each
```

```bash
npm run assets:build
npm run validate:assets
```

详见 [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md)、[docs/ANIMATION_SYSTEM.md](docs/ANIMATION_SYSTEM.md) 与 [scripts/blender/README.md](scripts/blender/README.md)。

## 已知边界

- 没有账号、云端存档、跨设备身份与持久社交关系。
- WebSocket 服务端验证位置范围、互动距离、限流和 target lock，但移动仍由客户端模拟，不是权威服务器。
- 兴趣管理当前使用区域 + 距离扫描，未使用空间网格；最大 64 客户端，没有透明分片。
- 世界扩大到约 136 米，但仍是课程规模内容，不是 MMO 无缝世界。
- Blender 角色是生成式低模资产，缺少手工雕刻、生产 UV、面部 shape keys、布料和精细次级运动。
- 只有四种宠物基础体型；其他 Home 物种映射到最接近的 GLB。
- 宠物移动是 steering + 碰撞推离，不是完整 NavMesh/IK。
- 聊天有长度、频控和服务端限流，但没有内容审核与后台处置流程。
- 多数建筑是程序化开放布景，近景细节仍达不到商业游戏资产标准。

## Asset credits

- `public/models/downloaded-assets-credits.txt`
- `public/models/bitsy.LICENSE.txt`
- `public/models/chubby_cat.LICENSE.txt`
- `public/models/open-mouth/README.md`

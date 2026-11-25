# Shared World Architecture

## Scope

Virtual Pet 有两个明确空间：

| Space | Responsibility |
|---|---|
| Home | 私人照护、喂食、睡眠、外观、房间装饰、本地存档与回忆 |
| Sunny Meadow | 一个公共世界的多人共处、探索、社交互动、地图、天气与共享活动 |

面向用户只有一个公共世界，没有房间创建、房间码或房主概念。当前服务端容量为 64 客户端；生产规模下的透明分片属于后续工作。

## Runtime layers

```text
React pages
  ├─ Care / Customize / Memories
  │    └─ AppState + localStorage
  └─ World.tsx  (lazy-loaded)
       ├─ WorldCanvas.tsx
       │    └─ WorldScene (Three.js)
       │         ├─ first-person input, pointer lock and optional third-person camera
       │         ├─ local/remote players and pets
       │         ├─ animation LOD + procedural fallback
       │         ├─ zones, environment, weather and effects
       │         └─ selection, interaction locks and snapshots
       ├─ WorldMap.tsx
       │    ├─ 20-zone data-driven map
       │    ├─ live player/pet markers
       │    └─ waypoint, Field Notes and demo travel
       ├─ useWorldDiscovery.ts
       │    └─ localStorage exploration progress
       ├─ worldAudio.ts
       │    └─ procedural ambience after user gesture
       └─ useWorldPresence.ts
            ├─ WebSocket primary transport
            ├─ BroadcastChannel fallback
            ├─ exponential reconnect
            └─ packets: presence / chat / interaction / weather / activity / meta
server/
  └─ world-server.mjs
       ├─ presence normalization
       ├─ area + 42m interest management
       ├─ interaction proximity validation and target locks
       ├─ chat/packet limits
       ├─ heartbeat + stale-session cleanup
       └─ /health, /metrics
```

## Main data flow

1. `World.tsx` 为当前页面生成一个 session ID。
2. `derivePetWellbeing()` 将 Home 的 Fullness、Energy、Sleeping 与性格参数转换成世界能力。
3. `WorldScene` 创建本地玩家和真实 GLB 宠物；第一人称相机、第一人称手臂与宠物跟随使用同一份角色状态。
4. `WorldScene` 约每 220ms 生成 `WorldSnapshot`，页面据此更新 HUD、地图和 Nearby。
5. 页面构造 `PeerPresence`，`useWorldPresence` 每 260ms 上报。
6. WebSocket 可用时，客户端走服务端；否则自动降级到同源 `BroadcastChannel`。
7. 服务端按“同区域或 42m 内”筛选 presence，只向相关客户端发送近场实体。
8. 客户端收到远端 presence 后由 `syncRemotePeers()` 创建或更新角色与宠物。
9. Chat、Interaction、Weather、Activity 使用独立 packet；世界总人数与活跃区域通过 `world-meta` 同步。
10. Player Action 会随 presence 同步，附近客户端播放对应的玩家/宠物 Clip；第一人称动作由本地 viewmodel 呈现。

## Home → World state contract

`src/world/petWellbeing.ts` 是单一状态推导层，避免 Home 与 World 各写一套规则。

```text
Home AppState
  ├─ fullness ─────────────┐
  ├─ energy ───────────────┤
  ├─ sleeping ─────────────┼─→ PetWellbeing
  └─ custom.traits ────────┘     ├─ mood
                                 ├─ canPlay / canFetch
                                 ├─ speedMultiplier
                                 ├─ followDistance
                                 ├─ wanderRadius
                                 └─ readiness
```

可见结果：

- 过饿或精力不足时，World 拒绝 Play/Fetch；
- 低精力降低移动速度；
- 睡眠状态驱动 Sleep Clip；
- 抚摸睡眠中的宠物会将它唤醒；
- 世界中 Play/Fetch 消耗 Energy；
- 独立性与好奇心直接影响跟随和漫游；
- 体型影响 3D 模型缩放；
- 附件与局部染色在真实蒙皮模型上呈现；第一人称镜头隐藏本地全身网格，但远端玩家仍看到完整角色。

## Why WebSocket with a fallback

WebSocket 是正式演示主链路：

- 支持不同浏览器上下文；
- 服务端可以校验与限流；
- 可观测连接数、在线玩家、活跃区域、数据包数量；
- 有明确容量上限和全服满载响应。

`BroadcastChannel` 只保留为课程演示降级路径：

- 当 `VITE_WORLD_SERVER_URL` 未配置或 WebSocket 不可用时；
- 方便单命令 `npm run dev` 展示；
- 不提供真正的服务端校验，也不能代表生产联机能力。

## Interest management

当前实现不是“所有人收到所有位置”：

```text
recipient receives source presence if:
  same player zone
  OR 2D player distance <= 42m
```

同时维护每个客户端已观察的 session 集合。当两个玩家离开兴趣范围时，双方会收到 `leave`，避免远端实体永久残留。

`world-meta` 独立同步：

- `totalPlayers`：整个逻辑世界总人数；
- `activeZones`：当前有玩家的区域数；
- `serverTime`：服务端时间。

这使 HUD 能显示真实全服人数，而场景只保留近场实体。

### Current limits

- 服务端使用 O(N²) 区域/距离扫描，没有空间网格；
- 只支持一个 Node 进程和一个逻辑世界；
- 没有透明分片、跨进程 handoff 与数据库；
- 移动仍由客户端模拟，服务端只验证范围和互动距离；
- 位置为客户端上报，未做速度/穿墙反作弊。

## Interaction authority

服务端目前负责：

- packet 大小和每秒频率；
- session、昵称、颜色、位置与 action 字段的基础清洗；
- 互动双方距离检查；
- target lock，防止同一宠物被并发互动；
- 断线、心跳超时和 presence 过期清理；
- nearby chat 距离过滤；
- 世界天气与 fetch activity 的共享状态。

服务端尚不负责：

- 权威寻路和移动；
- 权威命中/动画判定；
- 防重放 token；
- 持久举报、封禁或账号权限；
- 事务化的对象库存与活动奖励。

## World data model

`src/world/worldData.ts` 拥有：

- 20 个 WorldZone；
- 20 个 POI；
- 16 组 resident 定义与巡逻点；
- player/pet presence；
- chat、interaction、weather、activity、world-meta packets；
- map snapshot 和 selected entity contract；
- `worldToMap()`、`zoneAt()`、`distance2D()` 等纯函数。

增加区域时，地图、传送点、POI 图标和 Field Notes 都使用同一份世界坐标数据。

## 3D rendering

### Character path

`src/three/worldAssets.ts` 加载 7 个 Blender 生成资产：

- 3 个玩家变体：21 骨骼、14 Clip；
- 4 个宠物基础体型：24 骨骼、12 Clip。

运行期特性：

- `SkeletonUtils.clone` 克隆蒙皮层级；
- 每个实例独立材质 tint；
- `AnimationMixer` 交叉淡化；
- 头部 gaze、眨眼和说话层；
- near/mid/far animation LOD；
- GLB 未加载前保留程序化 fallback；
- 附件根据真实骨骼头部世界位置更新。

### Static batching

`worldBuilders.ts` 在场景生成完成后，将不透明静态 Mesh 按以下 signature 合批：

- material type / color / roughness / metalness / emissive；
- texture UUID；
- opacity / side / depthWrite；
- attribute layout；
- shadow flags。

动态对象（云、蝴蝶、POI ring、球）保留为独立对象。这个 pass 显著减少树木、石堆、花台、围栏等静态物体的 draw call。

### Shadow budget

- 2048² directional shadow map；
- 阴影相机跟随本地玩家，仅覆盖约 44m 半径；
- 远处物体不参与当前阴影 pass；
- PCF shadow，而非已移除的 PCFSoft；
- adaptive quality 在持续低帧率时关闭 Bloom 并降低 pixel ratio。

### Labels and effects

- 玩家标签仅在约 8m 内显示，宠物标签约 6m；
- 选中对象始终显示；
- 区域路牌在 18m 外隐藏并渐隐；
- 粒子总数有上限；
- 只有近场角色生成脚步与情绪粒子。

## Scaling path

要接近商业共享世界，下一步应保持现有领域契约，替换运行时：

1. **Authoritative simulation**：服务端 tick 拥有角色位置、速度和碰撞。
2. **Spatial grid**：用 cell index 替代全量距离扫描。
3. **Interest management v2**：分区可见集合、优先级、带宽预算与 delta compression。
4. **Transparent shards**：容量不足时在后台拆分世界，玩家不感知房间。
5. **Handoff**：跨进程迁移角色、宠物、活动和社交状态。
6. **Persistent services**：账号、宠物、好友、举报、封禁与云存档。
7. **Content services**：活动配置、任务、掉落、审核与运营工具。
8. **Observability**：tick p95、带宽、失败加入、互动冲突、FPS 和内存预算。

## Production gaps

- 没有生产级账号与身份恢复；
- 没有权威移动和反作弊；
- 没有空间索引和透明分片；
- 没有持久社交、聊天审核与管理后台；
- 没有 NavMesh / IK / 生产级动画状态机；
- 没有手工雕刻角色、面部 BlendShape、生产 UV 和布料；
- 没有移动端完整体验审计；
- 没有 10 分钟以上多客户端 soak test。

# Visual Quality Audit

这份审计有意保持挑剔。功能数量不能替代商业级视觉质量。

## Current comparison

| v4 — fused Blender characters | v5 — 20 zones, batching and LOD |
|---|---|
| ![World v4](screenshots/world-v4.jpg) | ![World v5](screenshots/world-v5.png) |

## v5 improvements

- 世界扩展到 20 区、约 136m 直径；
- 新增 Festival Green、Lavender Farm、Sunrise Terrace、Crystal Falls；
- 静态场景按材质合批，树木、石块、围栏与装饰不再产生数百个独立 draw call；
- 阴影相机跟随玩家，只覆盖近场；
- GLB 角色按距离加载，远端使用低成本 fallback；
- 玩家、宠物、路牌标签都有距离裁剪；
- 粒子有总数上限，远处角色不生成脚步与情绪粒子；
- 初始相机距离提高，并用碰撞体扫掠自动收近，减少角色与标牌近景遮挡；
- Home readiness 与 Field Notes 进入世界 HUD；
- 世界路由按需加载，Home 首屏不再加载全部世界逻辑；
- 新增程序化环境声音；
- Crystal Falls 使用不规则岩块、动态水束 Shader、泡沫与循环水雾；
- 玩家使用连续核心皮肤、独立连续手臂、四骨权重和肩部重叠球关节；
- 修复第三人称切换时程序化 fallback 与 GLB 同时显示的双模型重叠；
- 固定种子环境居民、灯柱小鸟与宠物微动作增加场景生命感；
- 高 DPI 渲染上限配合帧率驱动的动态分辨率；
- 四个新区域有各自的构图、色彩与互动热点。

## Automated performance evidence

测试环境为 macOS + 无头 Google Chrome + SwiftShader/WebGL，**不代表真实独显性能**。

单上下文区域采样：

| Zone | Headless FPS |
|---|---:|
| Festival Green | 约 19–22 |
| Lavender Farm | 约 16–23 |
| Sunrise Terrace | 约 16–25 |
| Crystal Falls | 约 6–12 |

双上下文并行测试时无头 FPS 会进一步下降，因为两个 WebGL 场景共享软件渲染资源。当前项目没有资格声称“商业设备 60 FPS”；只能声称静态合批与 LOD 已显著减少先前版本的开销，并建立了继续压测的基线。

## Still not market quality

### Severity 1 — blocks a premium claim

1. **Blender 角色仍是生成式低模。** 没有手工雕刻、生产级 UV、面部 BlendShape、毛发/布料和精细次级运动。
2. **动画仍是程序化生成的 Clip。** 步态、脚底锁定、转身、坐姿与社交动作缺少专业动画师的手感。
3. **Crystal Falls 悬崖仍能看出 Box 与岩石拼装。** 不规则岩块只能缓解，不能替代手工 cliff kit。
4. **Lavender Farm 温室与作物仍偏符号化。** 缺少真实玻璃反射、结构 mullion、土壤与植被层次。
5. **Only four pet base families.** Home 的其他物种仍映射到最近 GLB。
6. **没有 NavMesh / IK。** 宠物移动、坐姿和 paw contact 依旧达不到商业行为质量。
7. **没有生产级移动端 UI。** 小屏仍需专项可用性测试。

### Severity 2 — clearly visible gaps

8. 树冠仍以少量 Icosahedron 叠层构成，近景轮廓会暴露低模结构。
9. 水面仍缺少深度、泡沫、折射与真实反射。
10. 世界光照主要是一组继承式 daylight/weather palette，没有局部烘焙或室内光照。
11. 道路和地面纹理在近距离重复感明显。
12. NPC 仍可能在广场局部聚集。
13. 大多数建筑是开放布景，不能进入，也缺少门、窗、内部空间和真实碰撞。
14. 程序化风声/鸟鸣是氛围补充，不是完整音频设计系统。
15. 角色和宠物特效仍以 Sprite 为主，缺少材质级 VFX。
16. 相机没有障碍物 raycast，树木/建筑仍可能在部分角度遮挡视线。

### Severity 3 — product scale

18. 没有权威移动和反作弊。
19. 没有空间哈希、透明分片和跨进程 handoff。
20. 没有账号、云存档和稳定身份。
21. 没有内容审核后台与举报证据存储。
22. 没有长时 soak test、崩溃恢复和版本化活动内容。
23. 没有内容制作工具与商业化运营需求。

## Next visual acceptance bar

下一轮不应继续加 HUD，而应满足：

- 至少 1 个手工雕刻玩家与 1 个手工雕刻宠物；
- 面部 shape keys、3 LOD、PBR 纹理；
- Welcome Plaza / Crystal Falls / Festival Green / Lavender Farm 的 authored-art pass；
- 初始镜头无前景树或路牌遮挡；
- NavMesh/导航图和碰撞回归测试；
- 单场景 draw calls 预算；
- 固定机位角色轮廓与动作视觉回归；
- GLB 二进制权重归一化与关节索引校验；
- 真实设备 45–60 FPS 证据；
- 10 分钟多客户端稳定性测试；
- 明确区分“强课程作品”与“商业级成品”。

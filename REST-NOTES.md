# 休息与起床

点击 Take a quiet rest 后，宠物从当前姿势过渡到各自的侧躺/伏低姿势，房间实际光源降低至 22%，辅以轻微夜色遮罩与 z z Z 提示。房间内、右侧面板各有一个 Wake up 按钮，唤醒后恢复站姿、光线和操作。胖猫坐垫单独保持平放。

睡眠状态保存在现有本地状态中，刷新和返回房间仍然有效。睡眠期间不能喂食、布置或点击宠物跳跃。起床时一次性增加 20 能量，上限 100%。减少动态效果时直接切换姿态和光线。

动作使用现有模型的姿态变换与按体型分别设置的倾角、压低幅度；不是新增骨骼动画。通过变换后的包围盒自动补偿高度，防止模型沉入地板。

验证：构建通过；10 个实际导出宠物模型 × 3 档大小 × 8 个过渡采样，共 240 次地面间隙检查通过。浏览器验证休息、刷新保持睡眠、两个起床入口、恢复明亮灯光与布置按钮、能量 75% → 95% 和满能量封顶。

几何验证：先运行 `node node_modules/esbuild/bin/esbuild src/three/rest.ts --bundle --platform=node --format=esm --packages=external --outfile=scripts/.rest-export.mjs`，再运行 `node scripts/check-rest.mjs`。

主要文件：`src/three/rest.ts`、`src/three/room.ts`、`src/components/RoomCanvas.tsx`、`src/pages/Care.tsx`。

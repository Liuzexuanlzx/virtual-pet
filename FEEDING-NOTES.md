# 喂食动画版本

基于桌面 `csc4130 2` 的独立副本。桌面原项目未修改。

- 点击 Feed，选择鱼、苹果或饼干。
- 相应的彩色食物出现在 3D 场景中，靠近宠物，随着进食缩小并消失。
- 宠物使用独立 GLB 中的口腔与舌头网格进行张嘴、闭嘴；整个过程约 3 秒，不再点头。
- 进食期间禁用喂食、休息和布置按钮，避免重复奖励。
- 完成后增加饱腹度并显示结果。吃饱后仍可继续选择任何食物、重复播放进食动画；饱腹度上限为 100%。满饱腹度时食物显示 Just for fun；未满时显示实际可增加的点数。
- 窄屏选择食物后自动回到房间视图。
- 最近喂食时间保存在本机；连续 30 分钟没有完成喂食时，房间出现“我饿了”提示，并在状态文案中提醒。页面每 15 秒检查一次，完成任何食物后重新计时。
- 减少动画或安静模式保留食物与状态提示，取消身体摇动。
- `public/models/open-mouth/` 含 10 个完整张嘴版 GLB，可独立导入 3D 软件；同名 `.mouth.glb` 是网页使用的轻量嘴部资产，保留当前宠物的自定义颜色与饰品。
- 张嘴版使用卡通口腔和舌头网格，并非重新绑定下颌骨骼。嘴部网格沿纵向开合，原始模型授权仍适用。
- 离开照顾页会取消未完成的进食，不增加饱腹度。

构建：`node node_modules/typescript/bin/tsc -b && node node_modules/vite/bin/vite.js build`

预览：`node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 8782`

模型总览：`http://localhost:8782/mouth-gallery.html`

重新生成模型：先运行 `node node_modules/esbuild/bin/esbuild src/three/pet.ts --bundle --platform=node --format=esm --packages=external --outfile=scripts/.pet-export.mjs`，再运行 `node scripts/generate-mouths.mjs`。

修改入口：`src/pages/Care.tsx`、`src/components/RoomCanvas.tsx`、`src/three/room.ts`、`src/three/feeding.ts`。

# 双宠物场景

入口：Sunny Park 页面 `/park`，场景画面下方选择地点。

- Sunny Garden：代码生成的阳光花园，圆冠树、花丛、步道、喷泉、木椅。
- Cozy Corner：代码生成的暖光客厅，木地板、窗帘、沙发、地毯、落地灯和书架。
- Lakeside Camp：湖畔营地，原创 Three.js 布景，树木、远山、水面、营帐和小码头。
- Glasshouse：花房庭院，原创 Three.js 布景，温室框架、盆栽、花朵和铺砖地面。
- Starlit Terrace：星光露台，原创 Three.js 布景，月亮、星星、城市轮廓、串灯、长椅和落地灯。

场景选择在当前浏览器保存。游戏进行中暂时禁用切换，以保持活动连续；不改变好友、友谊值或日记流程。背景只在地点或视口尺寸变化时渲染，不额外增加逐帧动画。

宠物仍为可拖动旋转的 3D 模型，两个模型画布共用一个背景；去掉模型画布内的地面阴影，使用柔和椭圆投影，避免矩形接缝。

场景和缩略图均由 Three.js 实时构建，无图片背景依赖。场景实现：`src/components/PlayBackdrop.tsx`。页面：`src/pages/Park.tsx`。

五个背景统一为代码构建的立体场景。原素材图片保留在 `public/backgrounds/`，但页面不再引用。桌面原素材和原项目均未修改。
# Shared games and toys

Five choices are available after inviting a friend: Play ball, Chase bubbles, Feather chase, Roll yarn, and Sing together. Each shows its own animated toy/effect between the pets. Yarn is a code-drawn SVG; all added effects use code, without image assets. Starting a game brings the scene into view on smaller screens. Quiet/reduced-motion settings stop toy animations. Finish saves the selected activity and friendship reward; cancelling keeps friendship unchanged.


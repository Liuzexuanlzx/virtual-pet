# Momo 张嘴模型

Fox、Bear、Rabbit、Chubby、Calico、Boo、Wisp、Bunny、Axolotl、Bitsy 各有一个完整的 `名称.glb`。

这些完整模型可以独立导入 Figma 支持的 3D 插件、Blender 或其他 glTF 查看器。模型已统一为 Y 轴向上并落地；Wisp 正面朝向 -X，其余朝向 +Z。

同名 `名称.mouth.glb` 仅包含口腔与舌头，供网页轻量加载使用。网页把它接到当前形象上，保留颜色、大小及饰品；通过嘴部网格的纵向缩放完成开合，喂食结束隐藏嘴部并恢复原表情。不是下颌骨骼动画，也没有重新雕刻原始头部拓扑。

完整模型以原素材为基础加入口腔与舌头，原模型许可仍适用。请同时保留上一级目录中的 `downloaded-assets-credits.txt`、`bitsy.LICENSE.txt` 和 `chubby_cat.LICENSE.txt`，分发及使用范围以这些原始说明为准。

生成入口：项目根目录 `scripts/generate-mouths.mjs`。嘴部位置与尺寸按每个形象分别设置。

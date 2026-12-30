# ORBIT 07 车组与巡逻队

## 审阅模型

用 Blender 4.3.2 或更高兼容版本打开。单位为米，Z 轴向上。车组正面朝 −Y。第一人称手臂沿用原相机坐标，指尖朝 +Y。实体颜色可在材质预览下查看，漆面、光学件和微小磨损可在 Cycles 下查看。

- `crew.blend` 的 `Swift` 保留 33 根原骨骼和六个动作。选择骨架，在动作编辑器切换 `salute`、`angry`、`happy`、`sad`、`shock` 与 `wink`。每段三秒，18 fps，0–54 帧。外壳按头、躯干、手臂和下肢分组，机械零件以单骨满权重控制。两侧 Fingers 弯曲角缩小至原来的 30%，适配刚性指节。独眼随 Head 运动，原眉眼和嘴部通道留作扩展，现阶段没有单独的表情灯动画。
- `hands.blend` 的 `Gauntlet_L`、`Gauntlet_R` 各有 16 根骨骼，袖套仍为独立的 `Sleeve_L`、`Sleeve_R`。时间轴 20 fps，0–140 帧每 10 帧一个手势，第 150 帧返回起始姿态。
- `infantry.blend` 给敌军整合脚本使用，包含普通、狙击和重装三组机器人。保留 40 个原层级节点及刚性转轴。武器装在前臂外侧。三者合用 162,480 个三角形。
- `pose.blend` 为独立静态展示场景。重新制作握把处的机械指节，Eagle 以 2.1 倍展示，方便比较参考图。无需将展示姿态或枪械缩放写回游戏。

## 离线导出

以下命令从本说明所在目录运行。输入目录只需要车组和双手两份 Blender 母版。导出器使用 Blender 自带的 NumPy，不依赖 Unity。命令结果写入新的输出目录，不访问 Git，也不改写母版。实际目录请以解压位置为准。

```bash
blender -b -t 2 --python-exit-code 1 -P export_crew.py -- ../../../masters ./review
python -m pip install numpy
python verify_crew.py ./review
```

导出器为每个资产生成原始 GLB 及 gzip 压缩副本。校验程序核对文件长度、解压一致性、数据范围、法线、三角索引、骨骼权重和动作通道。若要比较原始骨架，在校验命令末尾追加含有原版 `crew.glb` 与 `hands.glb` 的目录。导出器面向本次母版的刚性单骨分件，使用各对象的 `OrbTint` 顶点色。若改了材质基色，也需要同步顶点色。候选 GLB 合并为每个网格一个三角图元和一种统一表面，材质预览的细微磨损、各层独立粗糙度与发光需要游戏侧着色器进一步处理。

| 候选 | 三角数 | 网格数 | 每网格最高顶点数 | 动作通道 |
| --- | ---: | ---: | ---: | ---: |
| 车组 | 125,972 | 2 | 62,052 | 594 |
| 双手 | 57,288 | 6 | 10,504 | 96 |

角色拆成两个渲染分块以使用 16 位索引。与基线对照，原车组 35 个节点和双手 40 个节点的名称、层级均保留。静止变换与逆绑定矩阵最大误差低于 0.000001。调整过的 Fingers 旋转以外，抽样对齐的动作键误差低于 0.000005。已在 Blender 中重新读入两份 GLB。Unity 中的持枪、换弹、转身、敬礼、坐姿、舱内净空和运行性能仍需在审核通过后的联调中核实。

## 从轮廓与原骨架再生成

`build_crew.py` 从相邻 `../baseline` 目录的原版 `crew.glb`、`hands.glb`、`opposition.glb` 读取骨架动作或刚性转轴。新形体直接由参数轮廓、机械关节、灯与光学环构建。在脚本所在目录的副本中分别执行以下命令。每条命令都会覆盖脚本旁对应的同名建模输出。

```bash
blender -b -t 2 --python-exit-code 1 -P build_crew.py -- --crew
blender -b -t 2 --python-exit-code 1 -P build_crew.py -- --hands
blender -b -t 2 --python-exit-code 1 -P build_crew.py -- --infantry
```

展示场景可用 `blender -b -t 2 --python-exit-code 1 -P pose.py` 重建。它读取当前脚本旁的 `crew.blend` 与 `../arsenal/guns.blend` 内的 Eagle 集合。

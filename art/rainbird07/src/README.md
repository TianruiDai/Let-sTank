# 参数化建模与复现

一般编辑直接打开仓库 art/masters 中的文件即可。只有从生成器重新建模时才需要这里的源代码。生成器会改写脚本旁同名的输出，请在副本中工作。

将本目录复制到临时工作区，从副本目录运行，使用 Blender 4.3.2。角色和步兵读取指定版本的旧骨架和转轴，需要先按 baseline/README.md 备好三个输入文件。枪械、战车和营地可单独生成。

```bash
blender -b --factory-startup --python-exit-code 1 -P armor/armor.py
blender -b --factory-startup --python-exit-code 1 -P armor/armor.py -- interior
blender -b --factory-startup --python-exit-code 1 -P armor/armor.py -- enemy
blender -b --factory-startup --python-exit-code 1 -P arsenal/build_arsenal.py
blender -b --factory-startup --python-exit-code 1 -P bay/depot.py
blender -b --factory-startup --python-exit-code 1 -P crew/build_crew.py -- --crew
blender -b --factory-startup --python-exit-code 1 -P crew/build_crew.py -- --hands
blender -b --factory-startup --python-exit-code 1 -P crew/build_crew.py -- --infantry
blender -b --factory-startup --python-exit-code 1 -P tools/assemble.py
blender -b --factory-startup --python-exit-code 1 -P crew/pose.py
blender -b crew/pose.blend --python-exit-code 1 -P tools/keyart.py -- scene
```

armor、arsenal、bay 和 crew 各自存放对应脚本的产物。整合后的敌军在 build/masters 下。完整展示场景在 build 下，渲染图在 renders 下。在末行的 scene 之后加 test 可低采样试渲。

以下示例从独立母版渲染单件和营地。单件使用与文件名相同的英文参数，地图组使用 base、convoy、storage 之一。

```bash
blender -b bay/oasis.blend --python-exit-code 1 -P tools/maps.py -- base
blender -b armor/sherman.blend --python-exit-code 1 -P tools/studio.py -- sherman
```

# 复用原始骨架

只在需要从 Python 重建角色时准备这三个文件。已提供的 Blender 母版、GLB、渲染和导出脚本均可单独使用。

本次对照的仓库为 TianruiDai/Let-sTank，分支为 feat/scene-tools-local-ai，基准为 `6178d96bb6a0039f59f216043fcbb93452005d05`。将此版本的 art/runtime 中 crew.glb.gz、hands.glb.gz、opposition.glb.gz 解压到本目录，保留 .glb 后缀。使用原始版本可以保留旧关节、变换与动画。勿把本轮生成的 GLB 当作旧骨架来源。

可在 src 目录执行下列命令读取本机现有 Git 对象。将路径换成你的本地仓库。命令只读取指定的提交，不切分支、不更改工作树。

```bash
python read_rigs.py "D:/projects/Let-sTank"
```

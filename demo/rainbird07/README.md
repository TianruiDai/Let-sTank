# 国王大道 · 双闸前线

本目录工作副本使用新版地图和暗色界面。构建前线版请在仓库根目录执行 `python demo/rainbird07/Build/rebuild.py .`，详见 [版本边界与验证](../../docs/BELLFOUNDRY.md)。本次交付的 Windows 包和本目录同版。

## 历史版 0.22.2

[下载试玩包和 Unity 工程](https://github.com/TianruiDai/Let-sTank/releases/tag/v0.22.2) · [驾驶与车内操作](开始试玩.txt) · [Unity 工程说明](雨燕07_界面与地图.md)

Unity 主工程在仓库根目录的 `Unity/`。这里保留同一批美术和玩法改动在 WebView2 试玩端的实现。两端分别保存车名和键位。

## 从 Git 标签复现

使用 Linux x64，安装 Python 3.10 及以上、Node.js 24、npm 和 Go 1.25.7。检出 `v0.22.2` 并保留其父提交 `15f23e3`。在仓库根目录运行以下命令，首次构建需获取 npm 和 Go 模块。

```sh
python3 demo/rainbird07/pack222.py
(cd .lets-tank/v0.22.2 && sha256sum -c SHA256SUMS)
```

脚本在 `.lets-tank/` 中复制冻结的 `demo/solo/`，再应用 `Build/overlay/`，不会改写旧版基准。车舱数据来自 `art/rainbird07/liner.json`，八套模型来自 `art/runtime/rainbird07/`。构建过程检查模型、车名、工位交互和准星，并核对 EXE、Unity 补丁及两个压缩包的 SHA-256。

`Build/` 中的文件保持了试玩包里的原始内容。仓库中请使用上面的入口，脚本会补齐随包分发的内衬和补丁。Unity 压缩包按审核时的清单打包，完整的桌面端复现文件在 Windows 压缩包及本目录中。

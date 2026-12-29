# Windows x64 打包和公网联机验收

在完整仓库中操作，保留同级的 `Unity/` 与 `art/runtime/`。以下步骤从仓库根目录开始。公开工程没有预置团队的 Unity Cloud 项目，也不保存授权文件或服务令牌。

## 选择检查范围

Windows 上双击 [Verify.cmd](../tools/windows/Verify.cmd)，或在 PowerShell 里运行对应命令。脚本不会发布到 GitHub Releases 或网页。

| 选项 | 要求 | 成功条件 |
| --- | --- | --- |
| 1 · Windows 包 | 已激活的 Unity 6000.3.10f1、Win64 Mono 构建支持和可显示图形的桌面 | 通过导入、两组 Unity 测试和解压后的游戏画面检查 |
| 2 · Windows 包和 Relay | 满足选项 1 并关联 Cloud，允许两个客户端访问 Unity 服务 | 通过选项 1，再由同机两个进程经真实 Relay 完成两轮操作同步 |
| 3 · 工具自查 | Windows PowerShell 5.1 或 PowerShell 7 | 检查错误架构、缺文件、空测试、错误退出码、缺截图和错误握手等情况，不生成游戏 |

```powershell
.\tools\verify-unity.ps1 -BuildWindows
.\tools\verify-unity.ps1 -BuildWindows -TestRelay
.\tools\windows\check-tools.ps1
```

以上三条任选一条。非默认 Hub 目录可在前两条命令末尾加 `-Unity 'D:\Unity\Editor\Unity.exe'`。只想跑编辑器测试可执行 `.\tools\verify-unity.ps1`。先关闭占用该工程的编辑器，首次导入需要访问 Unity 包仓库。测试时不要最小化、遮挡或操作游戏窗口。

## 找到成品

脚本在独立目录构建，验证 EXE、UnityPlayer、Mono 架构和资源后，将候选压缩包解压到临时目录，用 D3D11 启动。游戏自动进入机库、车内和靶场，检查视角确实改变、手枪只开了一枪，并检查截图中的纯白、纯黑和大面积品红。截图只能筛出明显异常，仍须人工检查文字、穿模、音效和手感。

- 只分享本次成功运行打印的 `Unity/Builds/Artifacts/LetsTank-v0.30.0-preview.2-win-x64.zip` 和旁边的 `.sha256`。接收者先解压整个目录，再打开 `LetsTank.exe`。失败不会清理之前成功的包。
- 每次运行的日志、EditMode 和 PlayMode 测试 XML、三张截图位于 `Unity/TestResults/<本次编号>/`。留意 `Smoke/Player.log`。原始构建在 `Unity/Builds/Runs/<本次编号>/Windows/`。
- 手动使用 **Lets Tank → Build Windows x64** 后，可对本机可信构建执行 `.\tools\windows\package-windows.ps1 -PlayerFolder .\Unity\Builds\Windows`。它会运行该目录里的程序。

## 首次启用公网

1. 在 Unity Hub 登录团队账号，打开工程。在 **Edit → Project Settings → Services** 创建或关联团队的 Unity Cloud 项目。确认 Unity Dashboard 上的项目允许使用匿名身份验证与 Relay，检查服务配额和计费设置。参考 [Unity 项目关联](https://docs.unity.com/en-us/services/getting-started) 和 [多人服务集成](https://docs.unity.com/en-us/mps-sdk/integrations)。
2. 工程清单使用 Multiplayer Services 2.6.0 和 Unity Transport 2.7.4。关闭编辑器，运行选项 2。未绑定将提前停止。普通启动只在选择公网建房或加入时请求认证。单人和局域网不分配中继。
3. 同机验证会以两个独立的匿名配置登录。客机先转 17°，收到房主确认的快照后再转 9°。两个进程都要观察到 17° 和 26°，并正常退出。只有 Host 和 Guest 两行 PASS 都出现才算通过。测试的临时房间码和进程日志随测试清理。
4. 分享同一份通过验证的压缩包。游戏中选择 **多人车组 → 公网中继**。房主创建房间，Esc 复制房间码。队友输入房间码加入。只需私发房间码，不用映射端口。房主负责物理和战斗模拟，Relay 转发数据。

## 两地复验

两台机器使用同一提交的脚本和同一份已关联项目的解压包。把下面的路径改为本机游戏目录。先在房主电脑执行第一条，另一台电脑执行第二条并按提示输入临时房间码。两端要在 180 秒内完成握手和状态回传。

```powershell
.\tools\windows\test-relay.ps1 -Mode Host -PlayerFolder 'D:\Games\LetsTank'
.\tools\windows\test-relay.ps1 -Mode Guest -PlayerFolder 'D:\Games\LetsTank'
```

- `CLOUD_NOT_LINKED` 表示当前安装包没有关联项目。关联后需要重新打包。
- `CONNECTION` 或超时请核对服务权限、网络、房间有效期和版本。切换可信局域网可单独检查基础玩法。公网失败不会自动改为直连。
- 两人通过后，再让四名玩家分别驾驶、转炮、开机枪和调台，确认两个人抢同一枚炮弹时只有一人拿到，断线后能释放工位。记录是否有延迟、重复开火或物品消失。

[GitHub 自动检查](../.github/workflows/unity-regression.yml) 只使用独立 .NET 规则、真实本机 UDP 回环、模拟中继、Windows 脚本检查和 v0.22 回归。它不持有 Unity 许可证，不调用公网服务，也不产生 Windows 客户端。实际打包、同机公网和异地四人测试应分别记录结果。

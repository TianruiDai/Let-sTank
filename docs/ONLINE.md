# 异地联机指南

**朋友不在同一局域网，也可以直接试。** 当前支持一名房主和最多三名队友。公网模式用 WebRTC 直连，部分网络会阻止连接，暂时没有公网中继兜底。

## 先试邀请链接

1. 房主打开[多人联机](https://tianruidai.github.io/lets-tank/?map=coop)，填写昵称、选地图，点 **创建房间**。
2. 等面板显示 **公网直连 · 房间已就绪**，点 **复制邀请链接**，私下发给队友。直连可能让对方获知你的网络地址，请只邀请信任的人。
3. 队友打开链接，确认房间码已填好，点 **加入房间**。使用同版本 Windows 客户端时，也可以在多人面板粘贴八位房间码。
4. 大家选工位或自由走动。按 **H** 查看队友和连接状态，北非交战由房主按 **O** 开战。保持房主窗口开启，房主离开会解散房间。

## 联机卡顿先看三个数字

按默认键 **H** 打开房间。尽量让两边都保持游戏在前台，同时观察房主和队员的读数。以下数值在游戏中每秒更新。

| 读数 | 解释与排查 |
| --- | --- |
| FPS | 本机每秒实际提交的游戏画面数。单人同场景也低，可以缩小窗口，检查浏览器是否使用硬件加速。 |
| 同步 Hz | 每秒应用的战场快照数，目标约 20 次。若房主和队员都偏低，检查房主的画面负载与后台限速。若只有某位队员偏低，重点看那条连接。 |
| 输入确认 ms | 队员发出最近一次获确认的输入包，到收到包含其序号的快照之间经过的时间，显示平滑值。包括网络来回和等房主结算的时间。该值持续升高时可换房主或换网络对比。 |

房主在前台模拟全局，所有人都在本机渲染，操作和状态通过网络传输。当前按队友单独控制 WebRTC 发送积压。达到 12 KiB 时跳过旧的周期快照，待队列恢复后发送最新完整状态。

## 连不上时看面板

| 提示 | 可以怎么做 |
| --- | --- |
| 信令暂不可用 | 正在重试。请确认双方网络都能访问 PeerJS。已建立的直连仍可继续。 |
| 房主未回应 | 核对最新房间码，确认双方都在公网模式，或都打开了同一个局域网地址。 |
| 房主已回应，直连失败 | 双方已经取得联系。让一方换网络，例如用手机热点，仍失败可试下方私网方案。 |
| 同机 | 同一浏览器的同源标签页可用 BroadcastChannel 通信。验证公网时请使用两台设备和两个网络。 |
| 局域网 | 全员应从房主提供的 HTTP 地址进入。网页试玩与 EXE 的公网房间码无法加入此模式。 |

## 异地备选方案 · Tailscale 私网

这条路径复用[工程包的局域网服务](../demo/solo/README.md#局域网)，需要全员安装 Tailscale，尚未实测异地联机。

1. 全员登录 Tailscale。房主向队友[共享游戏主机](https://tailscale.com/docs/features/sharing)，用[访问策略](https://tailscale.com/docs/features/access-control/grants)限制到该机的 TCP 8765 端口。检查已有规则是否还允许更广的访问。
2. 房主安装 Python 3.8 或以上版本。使用源码时先在 `demo/solo` 内运行 `npm ci` 和 `npm run build`。完整工程包可跳过构建。
3. 在工程根目录用 PowerShell 执行下方命令，仅监听房主的 [Tailscale IPv4 地址](https://tailscale.com/docs/reference/tailscale-cli)。

   ```powershell
   py -3 .\demo\solo\tools\crew-signal.py --bind (tailscale ip -4)
   ```

4. 房主和队友全都用浏览器打开终端打印的同一地址，形如 `http://100.x.y.z:8765/`。进入多人面板，房主建房、队友加房。保持终端开启，结束后按 **Ctrl + C** 停服。

本地脚本通过明文 HTTP 和 WebSocket 提供游戏，只用于可信私网。请勿把 8765 端口直接映射到公网。

## 开发计划

**近期优先加 TURN 中继。** [当前传输层](../demo/solo/src/crewLink.js)自行创建 WebRTC 连接，只配置了 STUN。[PeerServer](https://peerjs.com/server/getting-started)协调双方交换连接信息，游戏数据由房主和各队友直接传输。建议保留这套四人架构，在建房和加入前由后端下发短期凭据，通过 `iceServers` 加入 [TURN](https://webrtc.org/getting-started/turn-server)，让直连受阻的队友走中继。

- [Cloudflare Realtime TURN](https://developers.cloudflare.com/realtime/turn/) 支持 UDP 及 TLS 443 等入口，服务范围不含 Cloudflare 中国网络。中国大陆玩家应先分运营商测试成功率、延迟和丢包。[官方定价](https://developers.cloudflare.com/realtime/sfu/platform/pricing/)为 SFU 与 TURN 每月共享前 1,000 GB 免费出站流量，超出部分按 0.05 美元/GB 计算。
- 将长期密钥留在后端，为已获准入房的玩家[签发短期凭据](https://developers.cloudflare.com/realtime/turn/generate-credentials/)，限制请求频率并设置用量告警。另一选择是在更靠近玩家的机房自建 [coturn](https://github.com/coturn/coturn)，自行维护认证、带宽和监控。
- 验收时分别测试网页和 Windows 版、不同运营商、断线重连和强制中继。用 WebRTC 统计中的选定候选对确认是否实际走了中继，并在面板显示路径和往返延迟。

**要让游戏不依赖房主，可试免费 CPU 虚拟机。** [Oracle Cloud Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) 当前 Arm A1 免费配额相当于 2 OCPU、12 GB 内存，所在区域可能没库存，空闲实例也可能被回收。先把 `createCrewHost` 封装成独立的 Node.js 服务，处理房间、模拟和状态广播，再测试四人交战。独立服务不加载 Three.js 画面，每台电脑仍自行渲染。当前的静态网页和局域网辅助脚本都不能直接当作这个公网游戏服务器使用。

**长期按实测结果决定。** 若公共信令不稳定，可分区自建信令服务。若要支持房主离开后继续战斗，可把 [车组模拟](../demo/solo/src/crewHost.js)迁到常驻游戏服务器。单独增加 TURN 无法保留房主离开后的世界状态。

## 带宽估算

北非交战四人开战时，按每秒 20 次快照估算，房主给三位队友合计约 **2.1 Mbit/s**。这只统计模拟的 JSON 快照，未计入输入、协议开销、重传或中继计费。将以下代码保存为 `demo/solo/measure.mjs`，在该目录运行 `node measure.mjs` 即可模拟 10 秒。

```js
import {createCrewHost} from './src/crewHost.js';
const room = createCrewHost('battle');
const ids = ['host', ...['a','b','c'].map(x => x.repeat(18))];
ids.forEach((id, i) => {
  room.join(id, '坦克兵' + (411 + i));
  room.input(id, {seq: 1, ops: [['seat', i + 1], ...(i ? [] : [['down', 'KeyW'], ['cease']])]});
});
let bytes = 0;
for (let frame = 0; frame < 600; frame++) {
  room.tick(1 / 60);
  if (frame % 3) continue;
  const snapshot = room.snapshot();
  for (const id of ids.slice(1)) bytes += Buffer.byteLength(JSON.stringify(snapshot(id)));
  snapshot('host');
}
console.log(bytes * 8 / 10 / 1e6, 'Mbit/s');
```

"""LAN-only room discovery and relay. Serve one game build on a trusted home LAN.

Run with Python 3.8+. Never expose the port to the public Internet. Players
open a printed LAN HTTP address in their browser. A local WebSocket forwards
game packets in memory. No accounts, logs, persistent state or directory listing.
"""
import argparse
import base64
import hashlib
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import socket
import struct
import threading
from urllib.parse import parse_qs, urlsplit

clients = {}
lock = threading.Lock()
identity = re.compile(r"lt13-[a-z0-9]{8,12}-(?:host|[A-Za-z0-9]{12,24})")
guid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


class Game(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 35
    disable_nagle_algorithm = True

    def log_message(self, *args):
        pass  # Never log room codes or WebSocket tokens.

    def do_GET(self):
        self.close_connection = True
        url = urlsplit(self.path)
        if url.path in ("/", "/index.html"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(self.server.page)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(self.server.page)
            return
        if url.path != "/peerjs":
            return self.send_error(404)
        name = parse_qs(url.query).get("id", [""])[0]
        key = self.headers.get("Sec-WebSocket-Key", "")
        if (not identity.fullmatch(name) or self.headers.get("Origin") != "http://" + self.headers.get("Host", "")
                or self.headers.get("Upgrade", "").lower() != "websocket"
                or self.headers.get("Sec-WebSocket-Version") != "13"
                or not re.fullmatch(r"[a-zA-Z0-9+/]{22}==", key)):
            return self.send_error(403)
        answer = base64.b64encode(hashlib.sha1((key + guid).encode()).digest()).decode()
        self.send_response(101)
        self.send_header("Connection", "Upgrade")
        self.send_header("Upgrade", "websocket")
        self.send_header("Sec-WebSocket-Accept", answer)
        self.end_headers()
        self.out = threading.Lock()
        with lock:
            if name in clients or len(clients) >= 24:
                self.packet({"type": "ID-TAKEN" if name in clients else "ERROR"})
                return
            clients[name] = self
        try:
            self.packet({"type": "OPEN", "lan": self.server.relay})
            while True:
                msg = self.receive()
                kind = msg.get("type")
                if kind == "HEARTBEAT":
                    continue
                dest = msg.get("dst")
                if (kind not in self.server.kinds or not isinstance(dest, str)
                        or not identity.fullmatch(dest) or name.rsplit("-", 1)[0] != dest.rsplit("-", 1)[0]
                        or name.endswith("-host") == dest.endswith("-host")):
                    break
                with lock:
                    peer = clients.get(dest)
                if peer:
                    try:
                        peer.packet({"type": kind, "src": name, "dst": dest, "payload": msg.get("payload")})
                    except OSError:
                        pass  # The destination is leaving.
                elif kind == "OFFER":
                    self.packet({"type": "EXPIRE", "src": dest})
        except (OSError, EOFError, ValueError, RecursionError):
            pass
        finally:
            with lock:
                clients.pop(name, None)

    def read_exact(self, size):
        data = self.rfile.read(size)
        if len(data) != size:
            raise EOFError
        return data

    def receive(self):
        # The browser sends small, masked, unfragmented JSON text frames.
        first, size = self.read_exact(2)
        if first != 0x81 or size < 128 or size == 255:
            raise EOFError
        size &= 127
        if size == 126:
            size, = struct.unpack("!H", self.read_exact(2))
        if size > 28000:
            raise EOFError
        mask = self.read_exact(4)
        data = bytes(b ^ mask[i % 4] for i, b in enumerate(self.read_exact(size)))
        msg = json.loads(data.decode("utf-8"))
        if not isinstance(msg, dict):
            raise ValueError
        return msg

    def packet(self, msg):
        body = json.dumps(msg, separators=(",", ":"), ensure_ascii=False).encode()
        n = len(body)
        if n > 32000:
            raise ValueError
        header = bytes([129, n]) if n < 126 else struct.pack("!BBH", 129, 126, n)
        with self.out:
            self.wfile.write(header + body)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    root = Path(__file__).resolve()
    built = root.parents[1] / "dist/index.html"
    if not built.exists():
        built = root.parents[3] / "开始游戏.html"
    parser.add_argument("--html", type=Path, default=built)
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--rtc-only", action="store_true", help="Test WebRTC by relaying only the handshake")
    args = parser.parse_args()
    page = args.html.read_bytes()
    with ThreadingHTTPServer((args.bind, args.port), Game) as server:
        server.page = page
        server.relay = not args.rtc_only
        server.kinds = {"LAN"} if server.relay else {"OFFER", "ANSWER", "CANDIDATE"}
        print("Let's Tank | LAN only | Stop with Ctrl+C")
        ips = {args.bind}
        if args.bind == "0.0.0.0":
            ips = {"127.0.0.1"}
            try:
                ips.update(ip for ip in socket.gethostbyname_ex(socket.gethostname())[2]
                           if ip.startswith(("192.168.", "10.")) or re.match(r"^172\.(1[6-9]|2\d|3[01])\.", ip))
            except OSError:
                pass
        for ip in sorted(ips):
            print(f"  http://{ip}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

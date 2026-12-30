using System;
using System.Net;
using System.Net.Sockets;

namespace LetsTank
{
    // LAN adapter for ICrewTransport. It owns the UDP socket and room-code validation;
    // CrewRoom owns the handshake, acknowledgements and snapshot protocol above it.
    internal sealed class LanRelay : ICrewTransport
    {
        public const int Port = 28722;
        readonly UdpClient socket;
        readonly string code;
        readonly string address;
        bool disposed;

        public object Server { get; }
        public string Code => code;
        public string Address => address;
        public bool IsRelay => false;
        public bool Ready => true;
        public bool Lost => false;

        public static LanRelay Host()
        {
            string key = Guid.NewGuid().ToString("N").Substring(0, 8);
            string local = "127.0.0.1";
            try
            {
                foreach (var ip in Dns.GetHostAddresses(Dns.GetHostName()))
                    if (ip.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(ip))
                    { local = ip.ToString(); break; }
            }
            catch (SocketException) { }
            return new LanRelay(null, key, local);
        }

        public static LanRelay Join(string address, string invite)
        {
            if (string.IsNullOrWhiteSpace(address))
                throw new ArgumentException("请输入房主的 IPv4 地址");
            if (!IPAddress.TryParse(address.Trim(), out var ip) || ip.AddressFamily != AddressFamily.InterNetwork)
                throw new ArgumentException("请输入房主的 IPv4 地址");
            string key = (invite ?? "").Trim().ToLowerInvariant();
            if (key.Length != 8) throw new ArgumentException("房间码为 8 位");
            return new LanRelay(new IPEndPoint(ip, Port), key, address.Trim());
        }

        LanRelay(IPEndPoint host, string code, string address)
        {
            this.code = code;
            this.address = address;
            if (host == null)
            {
                socket = new UdpClient(Port, AddressFamily.InterNetwork);
                Server = null;
            }
            else
            {
                socket = new UdpClient(0, AddressFamily.InterNetwork);
                Server = host;
            }
            socket.Client.Blocking = false;
        }

        public void Tick() { }

        public bool TryReceive(out object peer, out byte[] packet)
        {
            peer = null;
            packet = null;
            if (disposed) return false;
            try
            {
                if (!socket.Client.Poll(0, SelectMode.SelectRead)) return false;
                IPEndPoint end = null;
                packet = socket.Receive(ref end);
                peer = end;
                return true;
            }
            catch (SocketException) { return false; }
        }

        public void Send(object peer, byte[] data, int length)
        {
            if (disposed || !(peer is IPEndPoint end)) return;
            try { socket.Send(data, length, end); }
            catch (SocketException) { /* transient loss is handled by the protocol */ }
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            socket.Close();
        }
    }
}

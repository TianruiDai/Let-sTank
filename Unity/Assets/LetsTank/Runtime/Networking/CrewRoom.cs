using System;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Text;
using UnityEngine;

namespace LetsTank
{
    // Host-authoritative UDP on a LAN or trusted private overlay. The invitation is
    // a room selector, not encryption. Only snapshots are lossy. Never deserialize
    // a world from a client. Inputs carry their own sequence and cumulative ACK.
    public sealed class CrewRoom : IDisposable
    {
        public const int Port = 28722;
        const int Payload = 1120, MaxParts = 40, Window = 64;
        const int Hello = 0, Command = 1, Snapshot = 2, Bye = 3;
        const int Protocol = 0x4c540301;
        readonly UdpClient socket;
        readonly IPEndPoint host;
        readonly string key;
        readonly Guid identity;
        readonly Peer[] peers = {null, new Peer(),new Peer(),new Peer()};
        readonly InputFrame[] pending = new InputFrame[Window];
        readonly byte[][] chunks = new byte[MaxParts][];
        int seq, ack, serial, count, received, lastFrame;
        double nextHello, nextSend, lastMessage;
        bool joined, first = true;
        public bool IsHost => host == null;
        public bool Lost {get; private set;}
        public string Code => key;
        public int Player {get; private set;}
        public string Address { get; private set; }

        sealed class Peer
        {
            public Guid id;
            public IPEndPoint end;
            public double seen;
            public int ack;
            public readonly InputFrame[] frames = new InputFrame[Window];
            public readonly int[] ids = new int[Window];
        }

        public CrewRoom(string address = null, string invite = null)
        {
            if (string.IsNullOrEmpty(address))
            {
                key = Guid.NewGuid().ToString("N").Substring(0,8);
                Address = "127.0.0.1";
                try
                {
                    foreach (var ip in Dns.GetHostAddresses(Dns.GetHostName()))
                        if (ip.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(ip))
                        { Address = ip.ToString(); break; }
                }
                catch (SocketException) { }
                socket = new UdpClient(Port, AddressFamily.InterNetwork);
            }
            else
            {
                if (!IPAddress.TryParse(address.Trim(),out var ip) || ip.AddressFamily != AddressFamily.InterNetwork)
                    throw new ArgumentException("请输入房主的 IPv4 地址");
                key = (invite ?? "").Trim().ToLowerInvariant();
                if (key.Length != 8) throw new ArgumentException("房间码为 8 位");
                host = new IPEndPoint(ip,Port);
                identity = Guid.NewGuid();
                Player = -1;
                socket = new UdpClient(0,AddressFamily.InterNetwork);
            }
            socket.Client.Blocking = false;
        }

        public static void Merge(ref InputFrame old,InputFrame f)
        {
            f.dx += old.dx; f.dy += old.dy;
            f.jump |= old.jump; f.reload |= old.reload; f.melee |= old.melee;
            f.heal |= old.heal; f.leave |= old.leave; f.use |= old.use;
            if (old.click && !f.click) { f.click = true; f.target = old.target; }
            if (f.slot == 0) f.slot = old.slot;
            if (f.channel == 0) f.channel = old.channel;
            if (f.emote == 0) f.emote = old.emote;
            old = f;
        }
        public static void Consume(ref InputFrame f)
        {
            f.dx = f.dy = 0; f.jump = f.reload = f.melee = f.click = f.heal = f.use = f.leave = false;
            f.slot = f.channel = f.emote = 0;
        }

        void Send(IPEndPoint end,int type,Action<BinaryWriter> body)
        {
            using (var stream = new MemoryStream())
            using (var writer = new BinaryWriter(stream))
            {
                writer.Write(Protocol); writer.Write(Encoding.ASCII.GetBytes(key)); writer.Write((byte)type);
                body(writer);
                if (stream.Length > 1200) return;
                try { socket.Send(stream.GetBuffer(),(int)stream.Length,end); }
                catch (SocketException) { /* transient loss is handled by the next poll */ }
            }
        }
        static byte[] Compress(WorldState w)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(JsonUtility.ToJson(w));
            using (var output = new MemoryStream())
            {
                using (var deflater = new DeflateStream(output,System.IO.Compression.CompressionLevel.Fastest,true))
                    deflater.Write(bytes,0,bytes.Length);
                return output.ToArray();
            }
        }
        // Sample snapshots at 20 Hz after the fixed-step simulation.
        public void Broadcast(WorldState w,double now)
        {
            if (!IsHost || now < nextSend) return;
            nextSend = now+.049;
            byte[] state = null;
            serial++;
            for (int i=1;i<4;i++)
            {
                var p = peers[i];
                if (p.end == null) continue;
                if (state == null) state = Compress(w);
                int parts = (state.Length + Payload-1)/Payload;
                if (parts > MaxParts) throw new InvalidOperationException("Snapshot exceeds packet budget");
                for (int j=0;j<parts;j++)
                    Send(p.end,Snapshot,b=>{
                        b.Write(p.id.ToByteArray()); b.Write(i); b.Write(serial); b.Write(p.ack);
                        b.Write(parts); b.Write(j);
                        b.Write(state,j*Payload,Math.Min(Payload,state.Length-j*Payload));
                    });
            }
        }

        public void Submit(ref InputFrame f,double now)
        {
            if (!joined || IsHost || now < nextSend) return;
            nextSend = now+.024;
            if (seq-ack < Window-1) { pending[++seq%Window] = f; Consume(ref f); }
            // Redundancy allows the next packet to repair a lost click or mouse delta.
            for (int n=ack+1; n<=Math.Min(seq,ack+4); n++)
                Send(host,Command,b=>{
                    b.Write(identity.ToByteArray()); b.Write(n); b.Write(Encoding.UTF8.GetBytes(JsonUtility.ToJson(pending[n%Window])));
                });
        }

        public void BeforeTick(InputFrame[] inputs,double now)
        {
            if (!IsHost) return;
            for (int i=1;i<=3;i++)
            {
                Peer p = peers[i];
                if (p.end == null || now-p.seen>.36) { inputs[i] = default; continue; }
                int seqNo = p.ack+1;
                if (p.ids[seqNo%Window]!=seqNo) continue;
                inputs[i] = p.frames[seqNo%Window];
                p.ack = seqNo;
            }
        }

        void ReadInput(BinaryReader b,int kind,IPEndPoint end,double now,WorldState w)
        {
            Guid id = new Guid(b.ReadBytes(16));
            if (id==Guid.Empty) return;
            int slot = Array.FindIndex(peers,1,p=>p.id==id);
            if (kind==Hello)
            {
                if (slot==-1) slot = Array.FindIndex(peers,1,p=>p.end==null && (p.id==Guid.Empty || now-p.seen>15));
                if (slot==-1) return;
                var peer = peers[slot];
                if (peer.id!=id) { Sim.Retire(w,slot); peer = peers[slot] = new Peer { id=id }; }
                if (peer.end != null && !peer.end.Equals(end)) return;
                if (peer.end==null) Sim.Join(w,slot);
                peer.end = end; peer.seen = now;
                return;
            }
            if (slot<1 || !end.Equals(peers[slot].end)) return;
            Peer sender = peers[slot];
            if (kind==Bye) { Sim.Retire(w,slot); peers[slot]=new Peer(); return; }
            if (kind!=Command) return;
            int n = b.ReadInt32();
            if (n<=sender.ack || n-sender.ack>=Window) return;
            // Bound length before allocating, even for a truncated datagram.
            if (b.BaseStream.Length-b.BaseStream.Position>850) return;
            var json = Encoding.UTF8.GetString(b.ReadBytes(850));
            InputFrame f = JsonUtility.FromJson<InputFrame>(json);
            if (f.target!=null && f.target.Length>16 || f.slot<0 || f.slot>4 ||
                f.channel < -1 || f.channel > 1 || f.emote < 0 || f.emote > 6) return;
            sender.seen=now; sender.frames[n%Window]=f; sender.ids[n%Window]=n;
        }

        void ReadState(BinaryReader b,double now,ref WorldState w)
        {
            if (new Guid(b.ReadBytes(16))!=identity) return;
            int slot=b.ReadInt32(), frame=b.ReadInt32(), done=b.ReadInt32();
            int parts=b.ReadInt32(), part=b.ReadInt32();
            if (slot<1 || slot>3 || done<ack || done>seq || parts<1 || parts>MaxParts ||
                part<0 || part>=parts || frame<=lastFrame || frame<serial) return;
            if (frame>serial)
            {
                serial=frame; count=parts; received=0;
                Array.Clear(chunks,0,MaxParts);
            }
            if (count!=parts || chunks[part]!=null) return;
            chunks[part]=b.ReadBytes(Payload);
            if (++received!=parts) return;
            using (var data=new MemoryStream())
            using (var output=new MemoryStream())
            {
                for (int k=0;k<parts;k++) data.Write(chunks[k],0,chunks[k].Length);
                data.Position=0;
                using (var input=new DeflateStream(data,CompressionMode.Decompress))
                {
                    byte[] buf=new byte[4096];
                    int read;
                    while ((read=input.Read(buf,0,buf.Length))>0)
                    {
                        if (output.Length+read>262144) return;
                        output.Write(buf,0,read);
                    }
                }
                var next=JsonUtility.FromJson<WorldState>(Encoding.UTF8.GetString(output.ToArray()));
                if (next?.players==null || next.players.Length!=4 || next.tank==null || next.field==null) return;
                w=next; Player=slot; joined=true; lastMessage=now; ack=done; lastFrame=frame;
            }
        }

        public void Poll(ref WorldState w,double now)
        {
            if (first) { first=false; lastMessage=now; }
            if (!IsHost && now>=nextHello)
            {
                nextHello=now+(joined?1:.45);
                Send(host,Hello,b=>b.Write(identity.ToByteArray()));
            }
            for (int i=0;i<96;i++)
            {
                try
                {
                    if (!socket.Client.Poll(0,SelectMode.SelectRead)) break;
                    IPEndPoint end=null;
                    byte[] bytes=socket.Receive(ref end);
                    if (bytes.Length<29 || bytes.Length>1200 || !IsHost && !end.Equals(host)) continue;
                    using (var b=new BinaryReader(new MemoryStream(bytes)))
                    {
                        if (b.ReadInt32()!=Protocol || Encoding.ASCII.GetString(b.ReadBytes(8))!=key) continue;
                        int type=b.ReadByte();
                        if (IsHost) ReadInput(b,type,end,now,w);
                        else if (type==Snapshot) ReadState(b,now,ref w);
                    }
                }
                catch (SocketException) { break; }
                catch (IOException) { }
                catch (InvalidDataException) { }
                catch (FormatException) { }
                catch (ArgumentException) { }
            }
            if (!IsHost) { Lost=now-lastMessage>10; return; }
            for (int i=1;i<4;i++)
                if (peers[i].end!=null && now-peers[i].seen>3)
                { Sim.Leave(w,i); peers[i].end=null; }
        }
        public void Dispose()
        {
            if (!IsHost) Send(host,Bye,b=>b.Write(identity.ToByteArray()));
            socket.Close();
        }
    }
}

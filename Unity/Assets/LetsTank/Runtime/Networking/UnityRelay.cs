using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Unity.Collections;
using Unity.Networking.Transport;
using Unity.Networking.Transport.Relay;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Relay;
using Unity.Services.Relay.Models;
using UnityEngine;

namespace LetsTank
{
    // The host owns simulation. UGS admits three guests and forwards encrypted
    // datagrams. Do not expose a LAN socket or serialize allocation credentials.
    internal sealed class UnityRelay : ICrewTransport
    {
        NetworkDriver driver;
        readonly List<NetworkConnection> peers = new List<NetworkConnection>(3);
        readonly Queue<(object peer,byte[] data)> incoming = new Queue<(object,byte[])>();
        bool connected;
        public string Code { get; }
        public object Server { get; }
        public string Address => "Unity Relay";
        public bool IsRelay => true;
        public bool Ready { get; private set; }
        public bool Lost { get; private set; }

        public static bool Linked => Guid.TryParse(Application.cloudProjectId,out var id) && id!=Guid.Empty;
        public static bool ValidCode(string value)
        {
            if (string.IsNullOrEmpty(value) || value.Length<6 || value.Length>12) return false;
            foreach (char c in value)
                if (!(c>='0' && c<='9' || c>='A' && c<='Z')) return false;
            return true;
        }

        // Keep Unity calls on the Unity thread. An in-flight API request can
        // complete after the player returned to the menu.
        public static async Task<UnityRelay> Open(bool host,string code,string profile,CancellationToken cancel)
        {
            if (!Linked) throw new InvalidOperationException("Cloud project missing");
            if (!host && !ValidCode(code)) throw new ArgumentException(nameof(code));
            if (UnityServices.State!=ServicesInitializationState.Initialized)
            {
                var options=new InitializationOptions();
                if (!string.IsNullOrEmpty(profile)) options.SetProfile(profile);
                await UnityServices.InitializeAsync(options);
            }
            cancel.ThrowIfCancellationRequested();
            if (!AuthenticationService.Instance.IsSignedIn)
                await AuthenticationService.Instance.SignInAnonymouslyAsync();
            cancel.ThrowIfCancellationRequested();

            var relay=RelayService.Instance;
            if (host)
            {
                var allocation=await relay.CreateAllocationAsync(3);
                cancel.ThrowIfCancellationRequested();
                code=await relay.GetJoinCodeAsync(allocation.AllocationId);
                cancel.ThrowIfCancellationRequested();
                return new UnityRelay(allocation.ToRelayServerData("dtls"),code,true);
            }
            var join=await relay.JoinAllocationAsync(code);
            cancel.ThrowIfCancellationRequested();
            return new UnityRelay(join.ToRelayServerData("dtls"),code,false);
        }

        UnityRelay(RelayServerData data,string code,bool hosting)
        {
            Code=code;
            var settings=new NetworkSettings(Allocator.Temp);
            try
            {
                settings.WithRelayParameters(ref data);
                driver=NetworkDriver.Create(settings);
            }
            finally { settings.Dispose(); }
            try
            {
                if (driver.Bind(NetworkEndpoint.AnyIpv4)!=0) throw new InvalidOperationException("Relay bind");
                if (hosting)
                {
                    if (driver.Listen()!=0) throw new InvalidOperationException("Relay listen");
                    connected=true;
                }
                else
                {
                    var peer=driver.Connect();
                    if (!peer.IsCreated) throw new InvalidOperationException("Relay connection");
                    Server=peer;
                    peers.Add(peer);
                }
            }
            catch { Dispose(); throw; }
        }

        public void Tick()
        {
            if (Lost) return;
            driver.ScheduleUpdate().Complete();
            var status=driver.GetRelayConnectionStatus();
            if (status==RelayConnectionStatus.AllocationInvalid || status==RelayConnectionStatus.NotUsingRelay)
            { Lost=true; Ready=false; return; }
            if (Server==null)
            {
                NetworkConnection peer;
                while ((peer=driver.Accept()).IsCreated)
                {
                    if (peers.Count<3) peers.Add(peer);
                    else driver.Disconnect(peer);
                }
            }

            for (int i=peers.Count-1;i>=0;--i)
            {
                var peer=peers[i];
                while (true)
                {
                    var type=driver.PopEventForConnection(peer,out var reader);
                    if (type==NetworkEvent.Type.Empty) break;
                    if (type==NetworkEvent.Type.Disconnect)
                    {
                        peers.RemoveAt(i);
                        if (Server!=null) Lost=true;
                        break;
                    }
                    if (type==NetworkEvent.Type.Connect) connected=true;
                    if (type!=NetworkEvent.Type.Data || reader.Length<29 || reader.Length>1200 || incoming.Count>=128)
                        continue;
                    var bytes=new byte[reader.Length];
                    reader.ReadBytes(new Span<byte>(bytes));
                    incoming.Enqueue((peer,bytes));
                }
            }
            Ready=!Lost && connected && status==RelayConnectionStatus.Established;
        }

        public bool TryReceive(out object peer,out byte[] packet)
        {
            if (incoming.Count==0) { peer=null; packet=null; return false; }
            (peer,packet)=incoming.Dequeue();
            return true;
        }

        public void Send(object peer,byte[] data,int length)
        {
            if (!Ready || !(peer is NetworkConnection conn) || !peers.Contains(conn)) return;
            // Backpressure drops a datagram. CrewRoom resends unacknowledged inputs.
            if (driver.BeginSend(conn,out var writer,length)!=0) return;
            if (writer.WriteBytes(new Span<byte>(data,0,length))) driver.EndSend(writer);
            else driver.AbortSend(writer);
        }

        public void Dispose()
        {
            if (!driver.IsCreated) return;
            Ready=false;
            try
            {
                if (!Lost)
                {
                    driver.ScheduleFlushSend().Complete();
                    foreach (var peer in peers) driver.Disconnect(peer);
                    driver.ScheduleUpdate().Complete();
                }
            }
            finally { driver.Dispose(); peers.Clear(); incoming.Clear(); }
        }
    }
}

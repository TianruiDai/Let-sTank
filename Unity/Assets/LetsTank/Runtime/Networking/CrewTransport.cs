using System;

namespace LetsTank
{
    // The transport seam owned by CrewRoom. Production adapters are LAN UDP and Unity Relay;
    // tests can supply an in-memory link without touching the wire protocol.
    public interface ICrewTransport : IDisposable
    {
        object Server { get; }
        string Code { get; }
        string Address { get; }
        bool IsRelay { get; }
        bool Ready { get; }
        bool Lost { get; }
        void Tick();
        bool TryReceive(out object peer, out byte[] packet);
        void Send(object peer, byte[] data, int length);
    }
}

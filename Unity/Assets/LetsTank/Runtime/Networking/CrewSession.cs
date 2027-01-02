using System;

namespace LetsTank
{
    // The session seam for one crew outing. It owns the local world, the input envelope,
    // the authoritative fixed-step clock and the optional network room. Callers sample
    // input, advance the session and read World; they never sequence transport calls.
    public sealed class CrewSession : IDisposable
    {
        const float Step = 1f / 60;
        readonly CrewRoom room;
        readonly InputFrame[] frames = new InputFrame[4];
        WorldState world;
        double elapsed;

        public WorldState World => world;
        public bool IsNetworked => room != null;
        public bool IsSolo => room == null;
        public bool IsHost => room == null || room.IsHost;
        public bool IsRelay => room != null && room.IsRelay;
        public bool Ready => room == null || room.Ready;
        public bool MapMismatch => room != null && room.MapMismatch;
        public bool Lost => room != null && room.Lost;
        public int Player => room == null ? 0 : room.Player;
        public string Code => room == null ? "" : room.Code;
        public string Address => room == null ? "" : room.Address;

        CrewSession(WorldState world, CrewRoom room = null)
        {
            this.world = world;
            this.room = room;
        }

        public static CrewSession Solo(int mode)
            => new CrewSession(Sim.Create(mode));

        public static CrewSession SoloRange(int seat)
            => new CrewSession(Sim.CreateAtStation(seat));

        internal static CrewSession SoloDriver(string mapId)
            => new CrewSession(Sim.CreateAtStation(1,mapId));

        public static CrewSession Solo(string mapId)
            => new CrewSession(Sim.Create(mapId));

        public static CrewSession Host(int mode)
            => new CrewSession(Sim.Create(mode), new CrewRoom(LanRelay.Host()));

        static WorldState StartMap(string mapId) => BellfoundryLocks.Matches(mapId)
            ? Sim.CreateAtStation(1, mapId) : Sim.Create(mapId);

        public static CrewSession Host(string mapId)
            => new CrewSession(StartMap(mapId), new CrewRoom(LanRelay.Host()));

        public static CrewSession Join(string address, string invite)
            => new CrewSession(Sim.Create(1), new CrewRoom(LanRelay.Join(address, invite)));

        public static CrewSession Host(int mode, ICrewTransport transport)
            => new CrewSession(Sim.Create(mode), new CrewRoom(transport));

        public static CrewSession Host(string mapId, ICrewTransport transport)
            => new CrewSession(StartMap(mapId), new CrewRoom(transport));

        public static CrewSession Join(ICrewTransport transport)
            => new CrewSession(Sim.Create(1), new CrewRoom(transport));

        // Receive transport/protocol events. A guest's World is replaced by the latest
        // complete authoritative snapshot; the host's World is only modified by Advance.
        public void Poll(double now)
        {
            if (room != null) room.Poll(ref world, now);
        }

        // Merge one sample of local controls. Guests transmit the resulting envelope;
        // the host or a solo session keeps it for the next fixed step.
        public void Submit(InputFrame sample, double now)
        {
            int slot = Player;
            if (slot < 0 || slot >= frames.Length) return;
            CrewInput.Merge(ref frames[slot], sample);
            if (room != null && !room.IsHost) room.Submit(ref frames[slot], now);
        }

        // Drop locally held controls when the UI leaves gameplay, so a held trigger or
        // one-shot click cannot survive a panel switch.
        public void ReleaseInput()
        {
            int slot = Player;
            if (slot < 0 || slot >= frames.Length) return;
            frames[slot] = default;
            if (IsHost) Sim.DropTrigger(world.players[slot]);
        }

        // The host or solo session advances the single authoritative world clock. Guests
        // never step the simulation locally; their World arrives through Poll.
        public void Advance(double unscaledDeltaTime, double now)
        {
            if (room != null && !room.IsHost) return;
            elapsed += Math.Min(.16, Math.Max(0, unscaledDeltaTime));
            while (elapsed >= Step)
            {
                room?.BeforeTick(frames, now);
                Sim.Step(world, frames, Step);
                for (int i = 0; i < frames.Length; i++) CrewInput.Consume(ref frames[i]);
                elapsed -= Step;
            }
            room?.Broadcast(world, now);
        }

        // Pause-menu field reset. A solo outing gets a fresh world; a networked host
        // resets only the battlefield so crew and vehicle state continue.
        public void ResetField()
        {
            if (room != null && !room.IsHost) return;
            if (room == null)
            {
                world = world.mode == MapLibrary.CustomMode ? StartMap(world.mapId) : Sim.Create(world.mode);
                Array.Clear(frames, 0, frames.Length);
                elapsed = 0;
            }
            else Battlefield.Init(world);
        }

        public void Dispose()
        {
            room?.Dispose();
        }
    }
}

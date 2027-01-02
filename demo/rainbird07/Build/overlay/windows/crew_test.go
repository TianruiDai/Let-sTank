package main

import (
	"encoding/json"
	"net"
	"strings"
	"testing"
	"time"
)

type crewProbe struct {
	bridge crewBridge
	events chan crewEvent
}

func probe(t *testing.T) *crewProbe {
	t.Helper()
	p := &crewProbe{events: make(chan crewEvent, 128)}
	p.bridge.emit = func(e crewEvent) { p.events <- e }
	t.Cleanup(p.bridge.close)
	return p
}

func (p *crewProbe) send(op string, params ...string) {
	args := map[string]string{"sid": "session000000001", "op": op}
	for i := 0; i < len(params); i += 2 {
		args[params[i]] = params[i+1]
	}
	b, _ := json.Marshal(args)
	p.bridge.command(string(b))
}

func (p *crewProbe) next(t *testing.T, event, key string) crewEvent {
	t.Helper()
	select {
	case got := <-p.events:
		if got.SID != "session000000001" || got.Event != event || got.Key != key {
			t.Fatalf("want %q %q, got %q %q (%s)", event, key, got.Event, got.Key, got.Message)
		}
		return got
	case <-time.After(6 * time.Second):
		t.Fatalf("no event %q %q", event, key)
		return crewEvent{}
	}
}

func TestCrewHostJoinAndDrain(t *testing.T) {
	h := probe(t)
	h.send("list")
	addresses := h.next(t, "list", "").Addresses
	found := false
	for _, a := range addresses {
		if !crewIP(a.IP) || a.Name == "" {
			t.Fatal("bad adapter", a)
		}
		if a.IP == "127.0.0.1" {
			found = true
		}
	}
	if !found {
		t.Fatal("missing loopback")
	}
	h.send("host", "ip", "127.0.0.1")
	invite := h.next(t, "ready", "").Invite
	if len(invite) != 87 || !strings.HasPrefix(invite, "LT5-") {
		t.Fatal("invalid invitation format")
	}
	addr, _, _, ok := readInvite(invite)
	if !ok || !strings.HasPrefix(addr, "127.0.0.1:") {
		t.Fatal("not bound to selected adapter")
	}
	ids := []string{"guest0000000000001", "guest0000000000002", "guest0000000000003", "guest0000000000004"}
	guests := make([]*crewProbe, len(ids))
	join := func(i int) {
		guests[i] = probe(t)
		guests[i].send("join", "id", ids[i], "invite", invite)
		guests[i].next(t, "open", "host")
		h.next(t, "open", ids[i])
	}
	for i, id := range ids {
		join(i)
		body := "队员 " + id
		guests[i].send("send", "key", "host", "body", body)
		guests[i].next(t, "drain", "host")
		if h.next(t, "data", id).Body != body {
			t.Fatal("payload mismatch")
		}
	}
	// The fourth guest gets the game's room-full response, then disconnects.
	h.send("send", "key", ids[3], "body", "房间已满")
	h.send("drop", "key", ids[3])
	if guests[3].next(t, "data", "host").Body != "房间已满" {
		t.Fatal("lost denial")
	}
	guests[3].next(t, "close", "host")
	h.next(t, "drain", ids[3])
	h.next(t, "close", ids[3])
	guests[1].send("stop")
	h.next(t, "close", ids[1])
	join(1)
	for i, id := range ids[:3] {
		body := strings.Repeat("雨", 33333) + "!"
		h.send("send", "key", id, "body", body)
		h.next(t, "drain", id)
		if guests[i].next(t, "data", "host").Body != body {
			t.Fatal("100k text frame damaged")
		}
	}
	for _, id := range ids[:3] {
		h.send("send", "key", id, "body", "结束")
	}
	h.send("stop")
	for _, g := range guests[:3] {
		if g.next(t, "data", "host").Body != "结束" {
			t.Fatal("lost end message")
		}
		g.next(t, "close", "host")
	}
	h.bridge.close()
	if c, err := net.DialTimeout("tcp4", addr, time.Second); err == nil {
		c.Close()
		t.Fatal("listener still open")
	}
}

func TestCrewPrivateInvites(t *testing.T) {
	for _, ip := range []string{"10.10.2.3", "192.168.0.1", "172.31.10.2", "127.0.0.1", "100.64.0.1", "100.127.255.255"} {
		if !crewIP(ip) {
			t.Error("rejected", ip)
		}
	}
	for _, ip := range []string{"0.0.0.0", "::1", "::ffff:127.0.0.1", "8.8.8.8", "100.63.0.1", "100.128.0.1", "169.254.3.4", "localhost", "172.32.1.2"} {
		if crewIP(ip) {
			t.Error("allowed", ip)
		}
	}
	h := probe(t)
	h.send("host", "ip", "0.0.0.0")
	h.next(t, "error", "")
	h.send("host", "ip", "127.0.0.1")
	invite := h.next(t, "ready", "").Invite
	g := probe(t)
	for _, i := range []int{19, 71} {
		c := "A"
		if invite[i] == 'A' {
			c = "B"
		}
		g.send("join", "id", "guest0000000000001", "invite", invite[:i]+c+invite[i+1:])
		g.next(t, "error", "")
	}
	g.send("join", "id", "bad", "invite", invite)
	g.next(t, "error", "")
	g.send("join", "id", "guest0000000000001", "invite", invite)
	g.next(t, "open", "host")
	h.next(t, "open", "guest0000000000001")
	g.send("send", "key", "host", "body", strings.Repeat("a", 100001))
	h.next(t, "close", "guest0000000000001")
}

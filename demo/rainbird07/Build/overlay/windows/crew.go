// Private, opt-in room transport. The host is the only listener. The game
// still owns room admission, player state and reconnect policy.
package main

import (
	"context"
	"crypto/subtle"
	"crypto/tls"
	"encoding/binary"
	"encoding/json"
	"io"
	"net"
	"regexp"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	crewPacketMax   = 100000
	crewCommandMax  = 6*crewPacketMax + 512 // JSON may escape each byte as a Unicode escape.
	crewAuthTimeout = 5 * time.Second
	crewHeartbeat   = 4 * time.Second
	crewIDLen       = 18
)

var crewSID = regexp.MustCompile("^[A-Za-z0-9]{16}$")
var crewID = regexp.MustCompile("^[A-Za-z0-9]{18}$")

type crewCommand struct {
	SID, Op, IP, Invite, ID, Key, Body string
}

type crewEvent struct {
	SID       string        `json:"sid"`
	Event     string        `json:"event"`
	Addresses []crewAddress `json:"addresses,omitempty"`
	Invite    string        `json:"invite,omitempty"`
	Key       string        `json:"key,omitempty"`
	Body      string        `json:"body,omitempty"`
	Message   string        `json:"message,omitempty"`
}

// Commands and shutdown run on the window thread. Worker goroutines post
// events back to the window; they never call the browser or touch active.
type crewBridge struct {
	emit   func(crewEvent)
	active *crewRoom
	wg     sync.WaitGroup
}

func (b *crewBridge) start(f func()) {
	b.wg.Add(1)
	go func() { defer b.wg.Done(); f() }()
}

func (b *crewBridge) close() {
	if b.active != nil {
		b.active.stop()
		b.active = nil
	}
	b.wg.Wait()
}

func (b *crewBridge) command(text string) {
	var c crewCommand
	if len(text) > crewCommandMax || !utf8.ValidString(text) || json.Unmarshal([]byte(text), &c) != nil || !crewSID.MatchString(c.SID) {
		return
	}
	switch c.Op {
	case "list":
		b.start(func() { b.emit(crewEvent{SID: c.SID, Event: "list", Addresses: crewAdapters()}) })
	case "host", "join":
		if b.active != nil {
			b.active.stop()
		}
		ctx, cancel := context.WithCancel(context.Background())
		r := &crewRoom{bridge: b, sid: c.SID, ctx: ctx, cancel: cancel, peers: make(map[string]*crewPeer)}
		b.active = r
		b.start(func() {
			if c.Op == "host" {
				r.host(c.IP)
			} else {
				r.join(c.Invite, c.ID)
			}
		})
	case "send", "drop", "stop":
		r := b.active
		if r == nil || r.sid != c.SID {
			return
		}
		if c.Op == "stop" {
			r.stop()
			b.active = nil
			return
		}
		r.enqueue(c.Key, c.Body, c.Op == "drop")
	}
}

type crewRoom struct {
	bridge *crewBridge
	sid    string
	ctx    context.Context
	cancel context.CancelFunc
	mu     sync.Mutex
	peers  map[string]*crewPeer
}

func (r *crewRoom) emit(e crewEvent) {
	if r.ctx.Err() == nil {
		e.SID = r.sid
		r.bridge.emit(e)
	}
}

func (r *crewRoom) fail(message string) { r.emit(crewEvent{Event: "error", Message: message}) }

func (r *crewRoom) host(ip string) {
	allowed := false
	for _, a := range crewAdapters() {
		if ip == a.IP {
			allowed = true
			break
		}
	}
	if !allowed {
		r.fail("请选择本机的局域网或虚拟组网 IPv4 地址")
		return
	}
	listener, err := new(net.ListenConfig).Listen(r.ctx, "tcp4", net.JoinHostPort(ip, "0"))
	if err != nil {
		r.fail("无法在所选网卡创建房间，请检查网络连接")
		return
	}
	defer listener.Close()
	unplug := context.AfterFunc(r.ctx, func() { listener.Close() })
	defer unplug()
	code, cfg, secret, err := newInvite(listener.Addr().(*net.TCPAddr))
	if err != nil {
		r.fail("无法生成房间邀请码")
		return
	}
	r.emit(crewEvent{Event: "ready", Invite: code})
	// Include pending handshakes in the cap. An unauthenticated connection
	// holds a slot only until the short handshake deadline.
	slots := make(chan struct{}, 10)
	for {
		raw, err := listener.Accept()
		if err != nil {
			r.fail("房间监听已停止，请重新创建房间")
			return
		}
		if !crewIP(raw.RemoteAddr().(*net.TCPAddr).IP.String()) {
			raw.Close()
			continue
		}
		select {
		case slots <- struct{}{}:
			r.bridge.start(func() {
				defer func() { <-slots }()
				defer raw.Close()
				r.accept(raw, cfg, secret)
			})
		default:
			raw.Close()
		}
	}
}

func (r *crewRoom) accept(raw net.Conn, cfg *tls.Config, secret [secretSize]byte) {
	abort := context.AfterFunc(r.ctx, func() { raw.Close() })
	defer abort()
	raw.SetDeadline(time.Now().Add(crewAuthTimeout))
	conn := tls.Server(raw, cfg)
	var hello [secretSize + crewIDLen]byte
	if _, err := io.ReadFull(conn, hello[:]); err != nil || subtle.ConstantTimeCompare(hello[:secretSize], secret[:]) != 1 {
		return
	}
	id := string(hello[secretSize:])
	if !crewID.MatchString(id) || !abort() {
		return
	}
	r.serve(conn, id, true)
}

func (r *crewRoom) join(invite, id string) {
	addr, cfg, secret, ok := readInvite(invite)
	if !ok || !crewID.MatchString(id) {
		r.fail("邀请码无效，请复制完整的 LT5 邀请码")
		return
	}
	ctx, cancel := context.WithTimeout(r.ctx, crewAuthTimeout)
	defer cancel()
	raw, err := new(net.Dialer).DialContext(ctx, "tcp4", addr)
	if err != nil {
		r.fail("无法连接房主，请检查局域网、虚拟组网或防火墙设置")
		return
	}
	defer raw.Close()
	abort := context.AfterFunc(ctx, func() { raw.Close() })
	defer abort()
	conn := tls.Client(raw, cfg)
	var ack [1]byte
	if _, err := conn.Write(append(secret[:], id...)); err != nil {
		r.fail("连接验证失败，请确认邀请码和房主状态")
		return
	}
	if _, err := io.ReadFull(conn, ack[:]); err != nil || ack[0] != 1 || !abort() {
		r.fail("房主未接受连接，请确认邀请码或稍后重试")
		return
	}
	cancel()
	r.serve(conn, "host", false)
}

type crewPeer struct {
	conn    *tls.Conn
	out     chan string
	closing bool // guarded by room.mu
}

// Drain already accepted sends before closing so a denial, goodbye or end
// packet stays ordered. Bound shutdown even when a remote client stalls.
func (p *crewPeer) finish() {
	if p.closing {
		return
	}
	p.closing = true
	close(p.out)
	time.AfterFunc(time.Second, func() { p.conn.NetConn().Close() })
}

func (r *crewRoom) stop() {
	r.cancel()
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, p := range r.peers {
		p.finish()
	}
}

func (r *crewRoom) enqueue(key, body string, drop bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	p := r.peers[key]
	if p == nil || p.closing {
		return
	}
	if !drop && len(body) > 0 && len(body) <= crewPacketMax {
		select {
		case p.out <- body:
			return
		default:
		}
	}
	// Never skip a packet in an ordered stream. A stalled receiver reconnects.
	p.finish()
}

func (r *crewRoom) serve(conn *tls.Conn, key string, host bool) {
	p := &crewPeer{conn: conn, out: make(chan string, 64)}
	r.mu.Lock()
	// Three guests plus a temporary fourth for the game's room-full reply.
	if r.ctx.Err() != nil || r.peers[key] != nil || len(r.peers) >= 4 {
		r.mu.Unlock()
		return
	}
	r.peers[key] = p
	r.mu.Unlock()
	opened := false
	defer func() {
		r.mu.Lock()
		delete(r.peers, key)
		r.mu.Unlock()
		if opened {
			r.emit(crewEvent{Event: "close", Key: key})
		}
	}()
	if host {
		if _, err := conn.Write([]byte{1}); err != nil {
			return
		}
	}
	conn.SetDeadline(time.Time{})
	opened = true
	r.emit(crewEvent{Event: "open", Key: key})
	done := make(chan struct{})
	go func() {
		defer close(done)
		defer conn.Close()
		r.write(p, key)
	}()
	r.read(p, key)
	conn.NetConn().Close()
	r.mu.Lock()
	p.finish()
	r.mu.Unlock()
	<-done
}

// Frames are length-prefixed UTF-8. A zero length is a transport heartbeat,
// never forwarded as game data. Validate the size before allocation.
func (r *crewRoom) read(p *crewPeer, key string) {
	var header [4]byte
	for {
		p.conn.SetReadDeadline(time.Now().Add(4 * crewHeartbeat))
		if _, err := io.ReadFull(p.conn, header[:]); err != nil {
			return
		}
		n := binary.BigEndian.Uint32(header[:])
		if n > crewPacketMax {
			return
		}
		if n == 0 {
			continue
		}
		b := make([]byte, n)
		if _, err := io.ReadFull(p.conn, b); err != nil || !utf8.Valid(b) {
			return
		}
		r.mu.Lock()
		closing := p.closing
		r.mu.Unlock()
		if !closing {
			r.emit(crewEvent{Event: "data", Key: key, Body: string(b)})
		}
	}
}

func (r *crewRoom) write(p *crewPeer, key string) {
	ticker := time.NewTicker(crewHeartbeat)
	defer ticker.Stop()
	for {
		var body string
		select {
		case msg, ok := <-p.out:
			if !ok {
				return
			}
			body = msg
		case <-ticker.C:
		}
		frame := make([]byte, 4+len(body))
		binary.BigEndian.PutUint32(frame, uint32(len(body)))
		copy(frame[4:], body)
		p.conn.SetWriteDeadline(time.Now().Add(crewHeartbeat))
		if _, err := p.conn.Write(frame); err != nil {
			return
		}
		if body != "" {
			r.emit(crewEvent{Event: "drain", Key: key})
		}
	}
}

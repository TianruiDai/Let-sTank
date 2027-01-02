package main

import (
	"strconv"
	"strings"
	"time"
)

// ShowCursor adjusts a signed counter on the window thread. Balance only
// this session's changes, even when the pointer was already hidden or
// another component changed the count during capture.
type cursorVisibility struct {
	show  func(bool) int
	hides int
}

func (v *cursorVisibility) hide() bool {
	if v.show == nil || v.hides != 0 {
		return true
	}
	// A broken hook must never stall the UI thread. If we cannot hide the
	// pointer, undo the attempt and allow WebView pointer lock to take over.
	for v.hides < 32 {
		v.hides++
		if v.show(false) < 0 {
			return true
		}
	}
	v.restore()
	return false
}

func (v *cursorVisibility) restore() {
	for v.hides > 0 {
		v.hides--
		v.show(true)
	}
}

// Owned by the window thread. Only one motion message can be in flight,
// regardless of mouse polling rate or how long the renderer takes to respond.
type relativeMouse struct {
	register   func(bool) bool
	emit       func(id uint64, kind string, x, y int64)
	id         uint64
	x, y       int64
	sent       time.Time
	alive      time.Time
	pinging    bool
	lock       *centerLock
	visibility cursorVisibility
}

func (r *relativeMouse) command(data string, foreground bool) {
	action, session, ok := strings.Cut(data, ":")
	if !ok || len(session) > 16 {
		return
	}
	id, err := strconv.ParseUint(session, 10, 53)
	if err != nil || id == 0 {
		return
	}
	switch action {
	case "on":
		r.stop(true)
		if !foreground || !r.visibility.hide() || !r.register(true) {
			r.visibility.restore()
			r.emit(id, "failed", 0, 0)
			return
		}
		r.id, r.alive, r.pinging = id, time.Now(), false
		r.emit(id, "ready", 0, 0)
	case "off":
		if id == r.id {
			r.stop(false)
		}
	case "ack", "pong":
		if id == r.id {
			if !foreground {
				r.stop(true)
				return
			}
			r.alive, r.pinging = time.Now(), false
			if action == "pong" {
				return
			}
			r.sent = time.Time{}
			r.move(0, 0)
		}
	}
}

func (r *relativeMouse) stop(notify bool) {
	if r.id == 0 {
		return
	}
	id := r.id
	r.id, r.x, r.y, r.sent = 0, 0, 0, time.Time{}
	r.register(false)
	r.visibility.restore()
	if notify {
		r.emit(id, "lost", 0, 0)
	}
}

func (r *relativeMouse) move(dx, dy int32) {
	if r.id == 0 {
		return
	}
	r.x += int64(dx)
	r.y += int64(dy)
	if !r.sent.IsZero() {
		// Stop recentering if the renderer has hung or navigated away.
		if time.Since(r.sent) > 2*time.Second {
			r.stop(true)
		}
		return
	}
	if r.x != 0 || r.y != 0 {
		x, y := r.x, r.y
		r.x, r.y, r.sent = 0, 0, time.Now()
		r.emit(r.id, "move", x, y)
	}
}

// Check even when the mouse is stationary. A blocked renderer cannot keep
// the mouse trapped by failing to process the next frame or an Escape press.
func (r *relativeMouse) check(now time.Time, foreground bool) {
	if r.id == 0 {
		return
	}
	if !foreground || now.Sub(r.alive) > 3*time.Second || (!r.sent.IsZero() && now.Sub(r.sent) > 2*time.Second) {
		r.stop(true)
		return
	}
	if !r.pinging && now.Sub(r.alive) >= time.Second {
		r.pinging = true
		r.emit(r.id, "ping", 0, 0)
	}
}

// Distinguish unavailable relative input from a focus loss. The former
// may switch to browser pointer lock, the latter must leave the game paused.
func (r *relativeMouse) fail() {
	if id := r.id; id != 0 {
		r.stop(false)
		r.emit(id, "failed", 0, 0)
	}
}

// Save one pre-game location for the whole session, even across resizes.
// Pin only once a real relative event proves WM_INPUT reaches this window.
// Otherwise a silent driver could leave no movement for the fallback to see.
type centerLock struct {
	read                 func() (int, int, bool)
	warp                 func(x, y int) bool
	pin                  func(x, y int) bool
	unpin                func()
	x, y, savedX, savedY int
	active, pinned       bool
}

func (c *centerLock) center(x, y int) bool {
	if !c.active {
		c.savedX, c.savedY, c.active = c.read()
		if !c.active {
			return false
		}
	}
	c.x, c.y = x, y
	if c.pinned {
		return c.pin(x, y)
	}
	return c.warp(x, y)
}

func (c *centerLock) confirm() bool {
	if c.active && !c.pinned {
		c.pinned = c.pin(c.x, c.y)
	}
	return c.pinned
}

func (c *centerLock) aligned() bool {
	x, y, ok := c.read()
	return ok && x >= c.x-1 && x <= c.x+1 && y >= c.y-1 && y <= c.y+1
}

func (c *centerLock) end(restore bool) {
	if !c.active {
		return
	}
	if c.pinned {
		c.unpin()
	}
	c.active, c.pinned = false, false
	if restore {
		c.warp(c.savedX, c.savedY)
	}
}

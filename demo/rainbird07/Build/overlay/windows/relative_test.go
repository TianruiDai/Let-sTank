package main

import (
	"fmt"
	"testing"
	"time"
)

func TestRelativeMotion(t *testing.T) {
	var events []string
	var registered bool
	r := relativeMouse{
		register: func(on bool) bool { registered = on; return true },
		emit:     func(id uint64, kind string, x, y int64) { events = append(events, fmt.Sprint(id, kind, x, y)) },
	}
	for _, msg := range []string{"on:0", "on:-4", "on:+1", "on:4.0", "on:9007199254740992", "on:2);", "wat:2"} {
		r.command(msg, true)
	}
	r.move(12, 40)
	if registered || len(events) != 0 {
		t.Fatal("input accepted with no valid request")
	}
	r.command("on:1", false)
	if registered || fmt.Sprint(events) != "[1failed0 0]" {
		t.Fatal("background request accepted", events)
	}
	r.command("on:2", true)
	r.move(9, -7)
	for i := 0; i < 8000; i++ {
		r.move(-1, 2)
	}
	r.command("ack:1", true)
	r.command("off:1", true)
	if !registered || fmt.Sprint(events) != "[1failed0 0 2ready0 0 2move9 -7]" {
		t.Fatal("unbounded queue or stale session changed state", events)
	}
	r.command("ack:2", true)
	r.move(5, 4)
	r.stop(true)
	r.command("ack:2", true)
	r.move(5, 4)
	if registered || fmt.Sprint(events) != "[1failed0 0 2ready0 0 2move9 -7 2move-8000 16000 2lost0 0]" {
		t.Fatal("lost movement or stale input after deactivation", events)
	}
	r.command("on:3", true)
	r.move(3, 4)
	r.command("off:3", false)
	if registered || events[len(events)-1] != "3move3 4" {
		t.Fatal("failed to release on explicit exit", events)
	}
}

func TestRelativeFailure(t *testing.T) {
	var event string
	var registered, available bool
	r := relativeMouse{
		register: func(on bool) bool { registered = on && available; return !on || available },
		emit:     func(id uint64, kind string, x, y int64) { event = kind },
	}
	r.command("on:10", true)
	if registered || event != "failed" || r.id != 0 {
		t.Fatal("registration failure must leave the mouse free")
	}
	available = true
	r.command("on:11", true)
	r.move(1, 1)
	r.sent = time.Now().Add(-3 * time.Second)
	r.move(1, 1)
	if registered || event != "lost" || r.id != 0 {
		t.Fatal("unresponsive renderer must release the mouse")
	}
}

func TestRelativeWatchdog(t *testing.T) {
	var events []string
	var active bool
	r := relativeMouse{
		register: func(on bool) bool { active = on; return true },
		emit:     func(id uint64, kind string, x, y int64) { events = append(events, kind) },
	}
	r.command("on:5", true)
	now := time.Now()
	r.check(now.Add(time.Second), true)
	r.check(now.Add(1200*time.Millisecond), true)
	if fmt.Sprint(events) != "[ready ping]" {
		t.Fatal("heartbeat must be bounded", events)
	}
	r.command("pong:4", true)
	r.check(now.Add(4*time.Second), true)
	if active || fmt.Sprint(events) != "[ready ping lost]" {
		t.Fatal("lost idle renderer retained lock", events)
	}
	r.command("on:6", true)
	r.check(time.Now().Add(time.Second), true)
	r.command("pong:6", true)
	if r.pinging || !active {
		t.Fatal("responsive idle renderer lost lock")
	}
	r.move(1, 2)
	r.check(time.Now().Add(3*time.Second), true)
	if active {
		t.Fatal("no ACK after last mouse event must release lock")
	}
	r.command("on:7", true)
	r.check(time.Now(), false)
	if active || events[len(events)-1] != "lost" {
		t.Fatal("focus loss must release lock")
	}
	r.command("on:8", true)
	r.fail()
	if active || events[len(events)-1] != "failed" {
		t.Fatal("unsupported mouse must release and allow fallback")
	}
}

func TestCenterLock(t *testing.T) {
	x, y := 231, 329
	pinned, canPin := false, true
	c := centerLock{
		read: func() (int, int, bool) { return x, y, true },
		warp: func(xx, yy int) bool { x, y = xx, yy; return true },
		pin: func(xx, yy int) bool {
			if !canPin {
				return false
			}
			pinned = true
			x, y = xx, yy
			return true
		},
		unpin: func() { pinned = false },
	}
	// Client rect may be on the monitor to the left of the primary monitor.
	if !c.center(-700, 451) || pinned || x != -700 || y != 451 {
		t.Fatal("must center before the first WM_INPUT")
	}
	x++
	y--
	if !c.aligned() {
		t.Fatal("DPI rounding within a pixel must be tolerated")
	}
	x += 8
	if c.aligned() {
		t.Fatal("coordinate drift without WM_INPUT must trigger fallback")
	}
	c.end(true)
	if pinned || x != 231 || y != 329 {
		t.Fatal("restore position on normal exit")
	}
	if !c.center(520, 300) || !c.confirm() || !pinned {
		t.Fatal("relative motion should pin the cursor")
	}
	if !c.center(620, 400) || x != 620 || y != 400 || !pinned {
		t.Fatal("window resize must update lock point")
	}
	c.end(false)
	if pinned || x != 620 || y != 400 {
		t.Fatal("unclip on focus loss without moving desktop pointer")
	}
	canPin = false
	if !c.center(790, 500) || c.confirm() {
		t.Fatal("failed clip must report failure")
	}
	c.end(true)
	if x != 620 || y != 400 {
		t.Fatal("failed clip must restore the previous position")
	}
}

func TestCursorBalance(t *testing.T) {
	for _, initial := range []int{-2, 0, 3} {
		counter := initial
		calls := 0
		v := cursorVisibility{show: func(on bool) int {
			calls++
			if on {
				counter++
			} else {
				counter--
			}
			return counter
		}}
		if !v.hide() || counter >= 0 {
			t.Fatal("native cursor remained visible", initial, counter)
		}
		used := calls
		if !v.hide() || calls != used {
			t.Fatal("recenter hid the pointer twice")
		}
		counter++ // Unrelated change by a GUI component must survive release.
		v.restore()
		v.restore()
		if counter != initial+1 || calls != 2*used || v.hides != 0 {
			t.Fatal("release changed an unrelated display count", initial, counter, calls)
		}
	}
}

func TestCaptureOwnsCursorOnlyUntilRelease(t *testing.T) {
	counter, registered, available := 1, false, true
	var event string
	r := relativeMouse{
		visibility: cursorVisibility{show: func(on bool) int {
			if on {
				counter++
			} else {
				counter--
			}
			return counter
		}},
		register: func(on bool) bool {
			if on && counter >= 0 {
				t.Fatal("warped a visible cursor")
			}
			registered = on && available
			return !on || available
		},
		emit: func(id uint64, kind string, x, y int64) { event = kind },
	}
	check := func(active bool) {
		t.Helper()
		if (r.id != 0) != active || registered != active || active && counter != -1 || !active && counter != 1 {
			t.Fatal("capture/display mismatch", r.id, registered, counter)
		}
	}
	r.command("on:1", false)
	check(false)
	available = false
	r.command("on:2", true)
	check(false)
	if event != "failed" {
		t.Fatal("registration failure did not fall back")
	}
	available = true
	r.command("on:3", true)
	check(true)
	r.command("on:4", true)
	r.command("off:3", true)
	check(true)
	r.command("off:4", true) // pause, settings or explicit release
	check(false)
	for _, end := range []func(){
		func() { r.stop(true) },  // Escape, deactivation or minimization
		func() { r.stop(false) }, // navigation or shutdown
		r.fail,                   // unsupported device, failed clip or cursor drift
		func() { r.check(time.Now().Add(4*time.Second), true) },
		func() { r.command("ack:5", false) },
	} {
		r.command("on:5", true)
		check(true)
		end()
		r.stop(false)
		check(false)
	}
}

func TestUnhideableCursorFallsBack(t *testing.T) {
	hides, shows := 0, 0
	var event string
	r := relativeMouse{
		visibility: cursorVisibility{show: func(on bool) int {
			if on {
				shows++
			} else {
				hides++
			}
			return 1
		}},
		register: func(bool) bool { t.Fatal("native registration with visible cursor"); return false },
		emit:     func(id uint64, kind string, x, y int64) { event = kind },
	}
	r.command("on:1", true)
	if r.id != 0 || event != "failed" || hides == 0 || hides != shows {
		t.Fatal("failed hide did not roll back", hides, shows, event)
	}
}

package main

import (
	"fmt"
	"log"
	"time"
	"unsafe"

	"github.com/gonutz/w32/v2"
	"golang.org/x/sys/windows"
)

const mouseWatchdog = 0x4c540701

var (
	cursorDLL   = windows.NewLazySystemDLL("user32.dll")
	clipCursor  = cursorDLL.NewProc("ClipCursor")
	killTimer   = cursorDLL.NewProc("KillTimer")
	clientPoint = cursorDLL.NewProc("ClientToScreen")
)

// Compute the visible client centre in desktop coordinates. Either coordinate
// may be negative when the game is on a secondary screen.
func (c *centerLock) place(hwnd w32.HWND) bool {
	rect := w32.GetClientRect(hwnd)
	if rect == nil || rect.Width() < 2 || rect.Height() < 2 || !w32.IsWindowVisible(hwnd) {
		return false
	}
	pt := w32.POINT{X: rect.Width() / 2, Y: rect.Height() / 2}
	ok, _, _ := clientPoint.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&pt)))
	point := w32.RECT{Left: pt.X, Top: pt.Y, Right: pt.X + 1, Bottom: pt.Y + 1}
	if ok == 0 || w32.MonitorFromRect(&point, w32.MONITOR_DEFAULTTONULL) == 0 {
		return false
	}
	return c.center(int(pt.X), int(pt.Y))
}

func (r *relativeMouse) reposition(hwnd w32.HWND) {
	if r.id != 0 && (w32.GetForegroundWindow() != hwnd || !r.lock.place(hwnd)) {
		r.stop(true)
	}
}

// Keep normal button and wheel delivery to WebView2. Never register a
// background input sink. The clip and the timer live only for this session.
func newRelativeMouse(hwnd w32.HWND, eval func(string)) relativeMouse {
	foreground := func() bool { return w32.GetForegroundWindow() == hwnd }
	cursor := &centerLock{
		read: w32.GetCursorPos,
		warp: func(x, y int) bool { return foreground() && w32.SetCursorPos(x, y) },
		pin: func(x, y int) bool {
			if !foreground() {
				return false
			}
			// RECT right and bottom are exclusive, keeping only the centre pixel.
			rect := w32.RECT{Left: int32(x), Top: int32(y), Right: int32(x + 1), Bottom: int32(y + 1)}
			ok, _, _ := clipCursor.Call(uintptr(unsafe.Pointer(&rect)))
			return ok != 0
		},
		unpin: func() { clipCursor.Call(0) },
	}
	mouse := w32.RAWINPUTDEVICE{UsagePage: 1, Usage: 2, Target: hwnd}
	release := func() bool {
		killTimer.Call(uintptr(hwnd), mouseWatchdog)
		// Restore a normal client shape before balancing ShowCursor. Never
		// set a pointer shape or move the pointer over a different app.
		if cursor.active && foreground() {
			w32.SetCursor(w32.LoadCursor(0, w32.MakeIntResource(w32.IDC_ARROW)))
		}
		cursor.end(foreground())
		remove := mouse
		remove.Flags, remove.Target = w32.RIDEV_REMOVE, 0
		return w32.RegisterRawInputDevices(remove)
	}
	return relativeMouse{
		lock:       cursor,
		visibility: cursorVisibility{show: w32.ShowCursor},
		register: func(on bool) bool {
			if !on {
				return release()
			}
			if !foreground() || !w32.RegisterRawInputDevices(mouse) {
				log.Print("LetsTank: relative mouse unavailable")
				return false
			}
			if w32.SetTimer(hwnd, mouseWatchdog, 250, 0) == 0 || !cursor.place(hwnd) || !foreground() {
				release()
				return false
			}
			w32.SetCursor(0)
			return true
		},
		emit: func(id uint64, kind string, x, y int64) {
			// Only numeric fields and fixed event names cross into script.
			if kind == "ping" {
				eval(fmt.Sprintf("window.chrome.webview.postMessage('cabin:relative-pong:%d')", id))
				return
			}
			script := fmt.Sprintf("window.dispatchEvent(new CustomEvent('swiftrelative',{detail:{id:%d,type:'%s',dx:%d,dy:%d}}));", id, kind, x, y)
			if kind == "move" {
				script += fmt.Sprintf("window.chrome.webview.postMessage('cabin:relative-ack:%d')", id)
			}
			eval(script)
		},
	}
}

func (r *relativeMouse) watch(hwnd w32.HWND) {
	r.check(time.Now(), w32.GetForegroundWindow() == hwnd && w32.IsWindowVisible(hwnd))
	if r.id != 0 && !r.lock.aligned() {
		// WM_INPUT never arrived, or Windows has revoked the clip.
		r.fail()
	}
}

func (r *relativeMouse) rawInput(hwnd w32.HWND, data uintptr) {
	if r.id == 0 {
		return
	}
	if w32.GetForegroundWindow() != hwnd {
		r.stop(true)
		return
	}
	raw, ok := w32.GetRawInputData(w32.HRAWINPUT(data), w32.RID_INPUT)
	if !ok || raw.Header.Type != w32.RIM_TYPEMOUSE {
		return
	}
	mouse := raw.GetMouse()
	if mouse.Flags&w32.MOUSE_MOVE_ABSOLUTE != 0 || !r.lock.confirm() {
		r.fail()
		return
	}
	r.move(mouse.LastX, mouse.LastY)
}

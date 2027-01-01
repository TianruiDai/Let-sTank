//go:build windows

// The standalone player hosts the same offline game as the web build.
// Only fixed renderer, input, settings and window messages are accepted. No server or global hotkeys.
package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unsafe"

	"github.com/gonutz/w32/v2"
	"github.com/wailsapp/go-webview2/pkg/edge"
	"github.com/wailsapp/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

const title = "Let’s Tank · 国王大道"
const runtimeHint = "请安装或更新 Microsoft Edge WebView2 运行时后重新打开游戏。\nhttps://developer.microsoft.com/microsoft-edge/webview2/"

//go:embed desktop.html
var game string

func report(err error) {
	log.Printf("LetsTank: %v", err)
	w32.MessageBox(0, err.Error(), title+" · 启动失败", w32.MB_ICONERROR|w32.MB_OK)
}

// Turn off the WebView's browser accelerators before loading any content.
// Ctrl+W must reach the game just like W, in either key order.
func configure(view *edge.Chromium) error {
	settings, err := view.GetSettings()
	if err != nil {
		return err
	}
	defer settings.Release()
	for _, set := range []func(bool) error{
		settings.PutAreDefaultContextMenusEnabled,
		settings.PutAreDevToolsEnabled,
		settings.PutIsStatusBarEnabled,
		settings.PutIsZoomControlEnabled,
	} {
		if err := set(false); err != nil {
			return err
		}
	}
	ext := settings.GetICoreWebView2Settings3()
	if ext == nil {
		return fmt.Errorf("%s", runtimeHint)
	}
	defer ext.Vtbl.Release.Call(uintptr(unsafe.Pointer(ext)))
	// go-webview2 v1.0.23's Settings3 setter passes a *bool. COM takes
	// BOOL by value, so call that same method with a literal FALSE instead.
	hr, _, _ := ext.Vtbl.PutAreBrowserAcceleratorKeysEnabled.Call(uintptr(unsafe.Pointer(ext)), 0)
	if hr != 0 {
		return fmt.Errorf("无法关闭浏览器快捷键 (0x%08x)。\n%s", hr, runtimeHint)
	}
	if on, err := ext.GetAreBrowserAcceleratorKeysEnabled(); err != nil || on {
		return fmt.Errorf("浏览器快捷键设置未生效。\n%s", runtimeHint)
	}
	return nil
}

const maxControls = 2048

var bindingCode = regexp.MustCompile(`^(Key[A-Z]|Digit[0-9]|ShiftLeft|Tab|Space|Backquote)$`)
var invalidNameChars = regexp.MustCompile(`[<>\x00-\x1f\x7f-\x9f\x{200b}\x{200e}\x{200f}\x{202a}-\x{202e}\x{2066}-\x{2069}]`)

// A malformed optional name must not discard a player's key layout. Match
// identity.js's character filter and byte cap here. Let its Intl.Segmenter
// enforce the 12-grapheme limit without splitting joined emoji.
type vehicleName string

func (name *vehicleName) UnmarshalJSON(raw []byte) error {
	*name = ""
	var text string
	if json.Unmarshal(raw, &text) != nil {
		return nil
	}
	text = invalidNameChars.ReplaceAllString(text, "")
	text = strings.Join(strings.Fields(strings.ReplaceAll(text, "\ufeff", " ")), " ")
	if len(text) <= 192 {
		*name = vehicleName(text)
	}
	return nil
}

// Accept the same physical codes and gain range as controls.js. Re-encode
// only typed, validated fields, both at the message boundary and on startup.
func cleanControls(raw []byte) string {
	var prefs struct {
		Look          float64           `json:"look"`
		Aim           float64           `json:"aim"`
		Bindings      map[string]string `json:"bindings"`
		Character     string            `json:"character,omitempty"`
		ThirdPerson   bool              `json:"thirdPerson,omitempty"`
		StandardMouse bool              `json:"standardMouse,omitempty"`
		VehicleName   vehicleName       `json:"vehicleName,omitempty"`
	}
	if len(raw) > maxControls || json.Unmarshal(raw, &prefs) != nil ||
		prefs.Look < .2 || prefs.Look > 3 || prefs.Aim < .2 || prefs.Aim > 3 || len(prefs.Bindings) == 0 {
		return ""
	}
	if prefs.Character != "player" && prefs.Character != "ceobe" && prefs.Character != "crew" && prefs.Character != "tide" && prefs.Character != "kokoro" && prefs.Character != "miyabi" {
		prefs.Character = ""
	}
	seen := make(map[string]bool)
	for action, key := range prefs.Bindings {
		if !bindingCode.MatchString(action) || !bindingCode.MatchString(key) || seen[key] {
			return ""
		}
		seen[key] = true
	}
	clean, err := json.Marshal(prefs)
	if err != nil || len(clean) > maxControls {
		return ""
	}
	return string(clean)
}

func loadControls(path string) string {
	f, err := os.Open(path)
	if err == nil {
		defer f.Close()
		if raw, err := io.ReadAll(io.LimitReader(f, maxControls+1)); err == nil {
			if prefs := cleanControls(raw); prefs != "" {
				return prefs
			}
		}
	}
	return "{}"
}

// A short write or a failed rename must leave the previous settings intact.
func saveControls(path, prefs string) error {
	f, err := os.CreateTemp(filepath.Dir(path), "controls-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, writeErr := f.WriteString(prefs)
	err = f.Close()
	if writeErr != nil {
		return writeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

// Give the page a concrete origin and avoid NavigateToString's interim
// about:blank document. Each instance owns only its own temporary HTML.
func writePage(root, controlsPath string) (string, func(), error) {
	if err := os.MkdirAll(root, 0700); err != nil {
		return "", nil, err
	}
	f, err := os.CreateTemp(root, "cabin-*.html")
	if err != nil {
		return "", nil, err
	}
	remove := func() { _ = os.Remove(f.Name()) }
	// Initialize only this temporary launch page, before the game scripts run.
	init := "<script>window.swiftControls=" + loadControls(controlsPath) + ";window.swiftRelativeAvailable=true;</script>"
	_, writeErr := f.WriteString(strings.Replace(game, "</head>", init+"</head>", 1))
	err = f.Close()
	if writeErr != nil {
		err = writeErr
	}
	if err != nil {
		remove()
		return "", nil, err
	}
	u := url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(f.Name())}
	return u.String(), remove, nil
}

// Keep the same HWND and WebView controller when switching modes. The saved
// placement also remembers a maximized window and its normal restore bounds.
type windowMode struct {
	fullscreen bool
	placement  w32.WINDOWPLACEMENT
	style      int32
}

const frameFlags = w32.SWP_FRAMECHANGED | w32.SWP_NOACTIVATE | w32.SWP_NOZORDER | w32.SWP_NOOWNERZORDER

func coverMonitor(hwnd w32.HWND) bool {
	var info w32.MONITORINFO
	monitor := w32.MonitorFromWindow(hwnd, w32.MONITOR_DEFAULTTONEAREST)
	if !w32.GetMonitorInfo(monitor, &info) {
		return false
	}
	r := info.RcMonitor
	return w32.SetWindowPos(hwnd, 0, int(r.Left), int(r.Top), int(r.Width()), int(r.Height()), frameFlags)
}

func (m *windowMode) set(hwnd w32.HWND, want bool) {
	if m.fullscreen == want {
		return
	}
	if want {
		m.style = w32.GetWindowLong(hwnd, w32.GWL_STYLE)
		if m.style == 0 || !w32.GetWindowPlacement(hwnd, &m.placement) {
			return
		}
		if w32.SetWindowLong(hwnd, w32.GWL_STYLE, m.style&^w32.WS_OVERLAPPEDWINDOW) == 0 {
			return
		}
		m.fullscreen = true
		if coverMonitor(hwnd) {
			return
		}
		// Fall through and restore the frame if the monitor disappeared.
	}
	if w32.SetWindowLong(hwnd, w32.GWL_STYLE, m.style) == 0 {
		return
	}
	m.fullscreen = false
	if !w32.SetWindowPlacement(hwnd, &m.placement) {
		log.Print("LetsTank: could not restore window placement")
	}
	w32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, frameFlags|w32.SWP_NOMOVE|w32.SWP_NOSIZE)
}

func run() error {
	if version, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(""); err != nil || version == "" {
		return fmt.Errorf("%s", runtimeHint)
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	controlsPath := filepath.Join(cache, "LetsTank", "Rainbird07", "controls.json")
	page, remove, err := writePage(filepath.Join(cache, "LetsTank", "Rainbird07", "Game"), controlsPath)
	if err != nil {
		return fmt.Errorf("无法准备离线车舱资源。%w", err)
	}
	defer remove()
	view := edge.NewChromium()
	view.DataPath = filepath.Join(cache, "LetsTank", "Rainbird07", "Player")
	view.SetErrorCallback(report)
	ready, loaded, minimized := false, false, false
	const checkStartup = w32.WM_APP + 11
	const failedFrame = w32.WM_APP + 12
	const setFullscreen = w32.WM_APP + 13
	const flushSettings = w32.WM_APP + 14
	// Coalesce changes during a slider drag. Keep all writes on the UI
	// thread and flush a final edit even when closing the window immediately.
	var pending string
	var saveTimer *time.Timer
	flush := func() {
		if pending == "" {
			return
		}
		if err := saveControls(controlsPath, pending); err != nil {
			log.Printf("LetsTank: save controls: %v", err)
			if ready {
				view.Eval("window.dispatchEvent(new Event('swiftsettingsfailed'))")
			}
		}
		pending = ""
	}
	defer func() {
		if saveTimer != nil {
			saveTimer.Stop()
		}
		flush()
	}()
	var mode windowMode
	var mouse relativeMouse
	var stage = "初始化车舱"
	bg := w32.CreateSolidBrush(0x232617)
	// Embed runs its own pump while creating the controller.
	var starting = true
	handle := func(hwnd w32.HWND, msg uint32, w, l uintptr) uintptr {
		switch msg {
		case w32.WM_PAINT:
			var paint w32.PAINTSTRUCT
			dc := w32.BeginPaint(hwnd, &paint)
			rect := w32.GetClientRect(hwnd)
			w32.FillRect(dc, rect, bg)
			w32.SetTextColor(dc, 0xc8f1ff)
			w32.SetBkMode(dc, w32.TRANSPARENT)
			w32.DrawText(dc, "Let’s Tank  ·  正在载入…", rect, w32.DT_CENTER|w32.DT_VCENTER|w32.DT_SINGLELINE)
			w32.EndPaint(hwnd, &paint)
			return 0
		case w32.WM_TIMER:
			if w == mouseWatchdog {
				mouse.watch(hwnd)
				return 0
			}
		case w32.WM_ACTIVATEAPP, w32.WM_SHOWWINDOW:
			if w == 0 {
				mouse.stop(true)
			}
		case w32.WM_CANCELMODE, w32.WM_ENTERMENULOOP, w32.WM_ENTERSIZEMOVE:
			mouse.stop(true)
		case w32.WM_INPUT:
			if w == 0 && !minimized { // RIM_INPUT, then DefWindowProc for cleanup.
				mouse.rawInput(hwnd, l)
			}
		case w32.WM_ACTIVATE:
			if uint16(w) == w32.WA_INACTIVE {
				mouse.stop(true)
			}
		case w32.WM_KEYDOWN:
			if w == w32.VK_ESCAPE {
				mouse.stop(true)
			}
		case w32.WM_CLOSE:
			mouse.stop(false)
			if starting {
				os.Exit(0)
			}
		case w32.WM_SIZE:
			minimized = w == w32.SIZE_MINIMIZED
			if ready {
				if minimized {
					mouse.stop(true)
					_ = view.Hide()
				} else {
					mouse.reposition(hwnd)
					view.Resize()
					_ = view.Show()
				}
			}
		case flushSettings:
			flush()
			return 0
		case setFullscreen:
			if !ready {
				return 0
			}
			if !minimized && w32.GetForegroundWindow() == hwnd {
				mode.set(hwnd, w != 0)
				mouse.reposition(hwnd)
				view.Resize()
				// Leave the active WebView child alone if it retained focus.
				if focus := w32.GetFocus(); (focus == 0 || focus == hwnd) && w32.GetForegroundWindow() == hwnd {
					view.Focus()
				}
			}
			view.Eval(fmt.Sprintf("window.dispatchEvent(new CustomEvent('swiftfullscreen',{detail:%t}))", mode.fullscreen))
			return 0
		case w32.WM_DISPLAYCHANGE:
			if ready && mode.fullscreen && !minimized {
				coverMonitor(hwnd)
			}
			mouse.reposition(hwnd)
		case checkStartup, failedFrame:
			if !ready || (msg == checkStartup && loaded) {
				return 0
			}
			if minimized {
				time.AfterFunc(5*time.Second, func() { w32.PostMessage(hwnd, msg, 0, 0) })
				return 0
			}
			mouse.stop(false)
			ready = false
			log.Printf("LetsTank: startup failed at %s", stage)
			w32.MessageBox(hwnd, "车舱没有完成渲染（"+stage+"）。\n请确认显卡驱动和 WebView2 运行时支持 WebGL 2 后重试。", title, w32.MB_ICONERROR|w32.MB_OK)
			w32.PostMessage(hwnd, w32.WM_CLOSE, 0, 0)
			return 0
		case w32.WM_MOVE:
			mouse.reposition(hwnd)
			if ready {
				_ = view.NotifyParentWindowPositionChanged()
			}
		case w32.WM_SETFOCUS:
			if ready {
				view.Focus()
			}
		case w32.WM_DESTROY:
			mouse.stop(false)
			ready = false
			view.ShuttingDown()
			w32.PostQuitMessage(0)
			return 0
		}
		return w32.DefWindowProc(hwnd, msg, w, l)
	}
	instance := w32.GetModuleHandle("")
	className, _ := windows.UTF16PtrFromString("LetsTank.Rainbird07")
	label, _ := windows.UTF16PtrFromString(title + " · 正在载入")
	class := w32.WNDCLASSEX{
		Instance: instance, ClassName: className, WndProc: windows.NewCallback(handle),
		Cursor: w32.LoadCursor(0, w32.MakeIntResource(w32.IDC_ARROW)),
		Icon:   w32.LoadIcon(instance, w32.MakeIntResource(1)),
	}
	class.Size = uint32(unsafe.Sizeof(class))
	if w32.RegisterClassEx(&class) == 0 {
		return fmt.Errorf("无法注册游戏窗口")
	}
	sw, sh := w32.GetSystemMetrics(w32.SM_CXSCREEN), w32.GetSystemMetrics(w32.SM_CYSCREEN)
	width, height := min(1440, sw*9/10), min(900, sh*9/10)
	hwnd := w32.CreateWindowEx(0, className, label, w32.WS_OVERLAPPEDWINDOW|w32.WS_CLIPCHILDREN,
		(sw-width)/2, (sh-height)/2, width, height, 0, 0, instance, nil)
	if hwnd == 0 {
		return fmt.Errorf("无法创建游戏窗口")
	}
	mouse = newRelativeMouse(hwnd, view.Eval)
	defer mouse.stop(false)
	w32.ShowWindow(hwnd, w32.SW_SHOW)
	w32.UpdateWindow(hwnd)
	view.NavigationCompletedCallback = func(_ *edge.ICoreWebView2, _ *edge.ICoreWebView2NavigationCompletedEventArgs) {
		mouse.stop(false)
		log.Print("LetsTank: navigation complete")
	}
	view.ProcessFailedCallback = func(_ *edge.ICoreWebView2, args *edge.ICoreWebView2ProcessFailedEventArgs) {
		mouse.stop(false)
		kind, err := args.GetProcessFailedKind()
		log.Printf("LetsTank: process failed %d %v", kind, err)
	}
	launchURL, _ := url.Parse(page)
	view.MessageCallback = func(message string, _ *edge.ICoreWebView2, args *edge.ICoreWebView2WebMessageReceivedEventArgs) {
		if strings.HasPrefix(message, "cabin:settings-") || strings.HasPrefix(message, "cabin:relative-") {
			if !ready || len(message) > maxControls+len("cabin:settings-") {
				return
			}
			source, err := args.GetSource()
			if err != nil {
				return
			}
			u, err := url.Parse(source)
			if err != nil || u.Scheme != "file" || u.Host != "" || !strings.EqualFold(u.Path, launchURL.Path) {
				return
			}
			if command, ok := strings.CutPrefix(message, "cabin:relative-"); ok {
				mouse.command(command, !minimized && w32.GetForegroundWindow() == hwnd)
				return
			}
			data := strings.TrimPrefix(message, "cabin:settings-")
			if prefs := cleanControls([]byte(data)); prefs != "" {
				pending = prefs
				const delay = 180 * time.Millisecond
				if saveTimer == nil {
					saveTimer = time.AfterFunc(delay, func() { w32.PostMessage(hwnd, flushSettings, 0, 0) })
				} else {
					saveTimer.Reset(delay)
				}
			}
			return
		}
		switch message {
		case "cabin:page":
			stage = "启动 3D 引擎"
		case "cabin:frame":
			loaded = true
			w32.SetWindowText(hwnd, title)
		case "cabin:fullscreen-on", "cabin:fullscreen-off":
			// Defer window sizing until after the WebView COM callback.
			var want uintptr
			if message == "cabin:fullscreen-on" {
				want = 1
			}
			w32.PostMessage(hwnd, setFullscreen, want, 0)
		case "cabin:webgl", "cabin:blank", "cabin:script":
			stage = map[string]string{"cabin:webgl": "WebGL 2 初始化", "cabin:blank": "首帧空白", "cabin:script": "游戏脚本"}[message]
			w32.PostMessage(hwnd, failedFrame, 0, 0)
		default:
			return
		}
		log.Print("LetsTank: ", message)
	}
	// go-webview2 releases non-nil object collections only through this callback.
	// Route them through the same validation, including high-rate movement ACKs.
	view.MessageWithAdditionalObjectsCallback = view.MessageCallback
	if !view.Embed(uintptr(hwnd)) {
		return fmt.Errorf("无法初始化游戏画面。\n%s", runtimeHint)
	}
	if err := configure(view); err != nil {
		return err
	}
	starting = false
	ready = true
	stage = "加载本地页面"
	view.SetBackgroundColour(23, 38, 35, 255)
	view.Resize()
	if !minimized {
		if err := view.Show(); err != nil {
			return err
		}
	}
	bounds, err := view.GetController().GetBounds()
	if err != nil {
		return err
	}
	log.Printf("LetsTank: viewport %+v", bounds)
	view.Navigate(page)
	timer := time.AfterFunc(75*time.Second, func() { w32.PostMessage(hwnd, checkStartup, 0, 0) })
	defer timer.Stop()
	if w32.GetForegroundWindow() == hwnd {
		view.Focus()
	}
	var msg w32.MSG
	for {
		switch int32(w32.GetMessage(&msg, 0, 0, 0)) {
		case -1:
			return fmt.Errorf("窗口消息读取失败")
		case 0:
			return nil
		}
		w32.TranslateMessage(&msg)
		w32.DispatchMessage(&msg)
	}
}

// pkg/edge initializes COM and pins this goroutine to the UI thread.
func main() {
	if err := run(); err != nil {
		report(err)
		os.Exit(1)
	}
}

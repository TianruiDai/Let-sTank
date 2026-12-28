//go:build windows

// The standalone player hosts the same offline game as the web build.
// Only fixed renderer status messages are accepted. No server or global hotkeys.
package main

import (
	_ "embed"
	"fmt"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"time"
	"unsafe"

	"github.com/gonutz/w32/v2"
	"github.com/wailsapp/go-webview2/pkg/edge"
	"github.com/wailsapp/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

const title = "雨燕号  ·  Let’s Tank"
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

// Give the page a concrete origin and avoid NavigateToString's interim
// about:blank document. Each instance owns only its own temporary HTML.
func writePage(root string) (string, func(), error) {
	if err := os.MkdirAll(root, 0700); err != nil {
		return "", nil, err
	}
	f, err := os.CreateTemp(root, "cabin-*.html")
	if err != nil {
		return "", nil, err
	}
	remove := func() { _ = os.Remove(f.Name()) }
	_, writeErr := f.WriteString(game)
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

func run() error {
	if version, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(""); err != nil || version == "" {
		return fmt.Errorf("%s", runtimeHint)
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	page, remove, err := writePage(filepath.Join(cache, "LetsTank", "Game"))
	if err != nil {
		return fmt.Errorf("无法准备离线车舱资源。%w", err)
	}
	defer remove()
	view := edge.NewChromium()
	view.DataPath = filepath.Join(cache, "LetsTank", "Player")
	view.SetErrorCallback(report)
	ready, loaded, minimized := false, false, false
	const checkStartup = w32.WM_APP + 11
	const failedFrame = w32.WM_APP + 12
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
			w32.DrawText(dc, "雨燕号  ·  正在进入车舱…", rect, w32.DT_CENTER|w32.DT_VCENTER|w32.DT_SINGLELINE)
			w32.EndPaint(hwnd, &paint)
			return 0
		case w32.WM_CLOSE:
			if starting {
				os.Exit(0)
			}
		case w32.WM_SIZE:
			minimized = w == w32.SIZE_MINIMIZED
			if ready {
				if minimized {
					_ = view.Hide()
				} else {
					view.Resize()
					_ = view.Show()
				}
			}
		case checkStartup, failedFrame:
			if !ready || (msg == checkStartup && loaded) {
				return 0
			}
			if minimized {
				time.AfterFunc(5*time.Second, func() { w32.PostMessage(hwnd, msg, 0, 0) })
				return 0
			}
			ready = false
			log.Printf("LetsTank: startup failed at %s", stage)
			w32.MessageBox(hwnd, "车舱没有完成渲染（"+stage+"）。\n请打开工程包根目录的「开始游戏.html」使用浏览器离线试玩。", title, w32.MB_ICONERROR|w32.MB_OK)
			w32.PostMessage(hwnd, w32.WM_CLOSE, 0, 0)
			return 0
		case w32.WM_MOVE:
			if ready {
				_ = view.NotifyParentWindowPositionChanged()
			}
		case w32.WM_SETFOCUS:
			if ready {
				view.Focus()
			}
		case w32.WM_DESTROY:
			ready = false
			view.ShuttingDown()
			w32.PostQuitMessage(0)
			return 0
		}
		return w32.DefWindowProc(hwnd, msg, w, l)
	}
	instance := w32.GetModuleHandle("")
	className, _ := windows.UTF16PtrFromString("LetsTank.Swift")
	label, _ := windows.UTF16PtrFromString(title + " · 正在进入车舱")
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
	w32.ShowWindow(hwnd, w32.SW_SHOW)
	w32.UpdateWindow(hwnd)
	view.NavigationCompletedCallback = func(_ *edge.ICoreWebView2, _ *edge.ICoreWebView2NavigationCompletedEventArgs) {
		log.Print("LetsTank: navigation complete")
	}
	view.ProcessFailedCallback = func(_ *edge.ICoreWebView2, args *edge.ICoreWebView2ProcessFailedEventArgs) {
		kind, err := args.GetProcessFailedKind()
		log.Printf("LetsTank: process failed %d %v", kind, err)
	}
	view.MessageCallback = func(message string, _ *edge.ICoreWebView2, _ *edge.ICoreWebView2WebMessageReceivedEventArgs) {
		switch message {
		case "cabin:page":
			stage = "启动 3D 引擎"
		case "cabin:frame":
			loaded = true
			w32.SetWindowText(hwnd, title)
		case "cabin:webgl", "cabin:blank", "cabin:script":
			stage = map[string]string{"cabin:webgl": "WebGL 2 初始化", "cabin:blank": "首帧空白", "cabin:script": "游戏脚本"}[message]
			w32.PostMessage(hwnd, failedFrame, 0, 0)
		default:
			return
		}
		log.Print("LetsTank: ", message)
	}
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
	timer := time.AfterFunc(30*time.Second, func() { w32.PostMessage(hwnd, checkStartup, 0, 0) })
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

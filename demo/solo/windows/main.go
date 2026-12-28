//go:build windows

// The standalone player hosts the same offline game as the web build.
// There is no local server, external browser, global hotkey or JS-to-Go API.
package main

import (
	_ "embed"
	"fmt"
	"os"
	"path/filepath"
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
		settings.PutIsWebMessageEnabled,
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

func run() error {
	if version, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(""); err != nil || version == "" {
		return fmt.Errorf("%s", runtimeHint)
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	view := edge.NewChromium()
	view.DataPath = filepath.Join(cache, "LetsTank", "WebView2")
	view.SetErrorCallback(report)
	ready := false
	handle := func(hwnd w32.HWND, msg uint32, w, l uintptr) uintptr {
		switch msg {
		case w32.WM_SIZE:
			if ready && w != w32.SIZE_MINIMIZED {
				view.Resize()
			}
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
	label, _ := windows.UTF16PtrFromString(title)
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
	if !view.Embed(uintptr(hwnd)) {
		return fmt.Errorf("无法初始化游戏画面。\n%s", runtimeHint)
	}
	if err := configure(view); err != nil {
		return err
	}
	ready = true
	view.Resize()
	view.NavigateToString(game)
	w32.ShowWindow(hwnd, w32.SW_SHOW)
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

package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"unicode/utf8"
)

type preferences struct {
	Look        float64           `json:"look"`
	Aim         float64           `json:"aim"`
	Bindings    map[string]string `json:"bindings"`
	Character   string            `json:"character,omitempty"`
	ThirdPerson bool              `json:"thirdPerson,omitempty"`
	VehicleName string            `json:"vehicleName,omitempty"`
}

func full() preferences {
	defaults := strings.Fields("KeyW KeyS KeyA KeyD ShiftLeft KeyC Space KeyE KeyF KeyR KeyM KeyY KeyQ Tab KeyV KeyZ KeyX KeyB Digit1 Digit2 Digit3 Digit4")
	keys := map[string]string{}
	for _, k := range defaults {
		keys[k] = k
	}
	keys["KeyW"], keys["KeyS"] = "KeyS", "KeyW"
	keys["KeyF"] = "KeyJ"
	return preferences{.2, 3, keys, "tide", true, ""}
}
func enc(t *testing.T, p any) []byte {
	t.Helper()
	b, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	return b
}
func verify(t *testing.T, raw []byte, want preferences) string {
	t.Helper()
	clean := cleanControls(raw)
	if clean == "" {
		t.Fatalf("rejected all preferences (size=%d)", len(raw))
	}
	if cleanControls([]byte(clean)) != clean {
		t.Fatal("second cleanup unstable")
	}
	var got preferences
	if err := json.Unmarshal([]byte(clean), &got); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("prefs differ: got %+v, want %+v", got, want)
	}
	if !utf8.ValidString(clean) || strings.ContainsAny(clean, "<>&\u2028\u2029") {
		t.Fatalf("unsafe inline payload: %q", clean)
	}
	return clean
}

func TestNamesAndBindings(t *testing.T) {
	for _, c := range []struct{ label, raw, want string }{
		{"chinese", "　雨燕二号　", "雨燕二号"},
		{"complexEmoji", "银燕 👩🏼‍🚀🏳️‍🌈」「", "银燕 👩🏼‍🚀🏳️‍🌈」「"},
		{"maxByteBoundary", strings.Repeat("👨‍👩‍👧‍👦", 7) + "👩‍🚀雪☀", strings.Repeat("👨‍👩‍👧‍👦", 7) + "👩‍🚀雪☀"},
		{"over192Bytes", strings.Repeat("👨‍👩‍👧‍👦", 8), ""},
		{"longCJK", strings.Repeat("雪", 100), ""},
		{"blank", "　\t \r\n", ""},
		{"separator", "雪\u2028\u2029 /  号", "雪 / 号"},
		{"invisible", "银\u0000燕\u202e\u200F号\u200b\n\t", "银燕号"},
		{"punctuation", "'油\\枪\"&↔/弩", "'油\\枪\"&↔/弩"},
		{"htmlTags", "</script><x>", "/scriptx"},
	} {
		t.Run(c.label, func(t *testing.T) {
			p := full()
			p.VehicleName = c.raw
			raw := enc(t, p)
			p.VehicleName = c.want
			clean := verify(t, raw, p)
			path := filepath.Join(t.TempDir(), "按键与视角.json")
			if err := saveControls(path, clean); err != nil {
				t.Fatal(err)
			}
			if got := loadControls(path); got != clean {
				t.Fatalf("reloaded %s, want %s", got, clean)
			}
		})
	}
}
func TestOldLayoutAndUnknownFields(t *testing.T) {
	old := []byte(`{"look":1.2,"aim":0.55,"bindings":{"KeyW":"Backquote","Backquote":"KeyI","Space":"Digit4"},"old":42}`)
	want := preferences{Look: 1.2, Aim: .55, Bindings: map[string]string{"KeyW": "Backquote", "Backquote": "KeyI", "Space": "Digit4"}}
	clean := verify(t, old, want)
	if strings.Contains(clean, "vehicleName") || strings.Contains(clean, "old") {
		t.Fatal("unexpected fields")
	}
	p := full()
	p.Character = "removed"
	p.VehicleName = "甲"
	raw := enc(t, p)
	p.Character = ""
	verify(t, raw, p)
}

func TestBadOptionalNameKeepsBindings(t *testing.T) {
	for _, s := range []string{"null", "125", `{"value":"雪"}`, "true", `["a"]`} {
		t.Run(s, func(t *testing.T) {
			p := full()
			raw := strings.TrimSuffix(string(enc(t, p)), "}") + `,"vehicleName":` + s + "}"
			clean := verify(t, []byte(raw), p)
			if strings.Contains(clean, "vehicleName") {
				t.Fatal("bad name was retained")
			}
		})
	}
}

func TestBrokenFilesAndMalformedControls(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if loadControls(path) != "{}" {
		t.Fatal("missing file")
	}
	for _, broken := range []string{
		"", "{", "null", "{}",
		`{"look":1,"aim":1,"bindings":{}}`,
		`{"look":1,"aim":3.1,"bindings":{"KeyA":"KeyQ"}}`,
		`{"look":0.1,"aim":1,"bindings":{"KeyA":"KeyQ"}}`,
		`{"look":1,"aim":1,"bindings":{"KeyA":"KeyQ","KeyB":"KeyQ"}}`,
		`{"look":1,"aim":1,"bindings":{"Escape":"KeyQ"}}`,
		`{"look":1,"aim":1,"bindings":{"KeyA":"ShiftRight"}}`,
		`{"look":1,"aim":1,"bindings":{"KeyA":"KeyQ"},"vehicleName":"燕"}}`,
		string(enc(t, full())) + strings.Repeat(" ", 2048),
	} {
		if cleanControls([]byte(broken)) != "" {
			t.Fatalf("accepted invalid data %.64s", broken)
		}
		if err := os.WriteFile(path, []byte(broken), 0600); err != nil {
			t.Fatal(err)
		}
		if got := loadControls(path); got != "{}" {
			t.Fatalf("fallback failed: %s", got)
		}
	}
}
func TestAtomicReplaceAndFailedSave(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "controls.json")
	p := full()
	for _, name := range []string{"", "白鸥", "雪域👩‍🚀", ""} {
		p.VehicleName = name
		cleaned := verify(t, enc(t, p), p)
		if err := saveControls(file, cleaned); err != nil {
			t.Fatal(err)
		}
		if got := loadControls(file); got != cleaned {
			t.Fatal("replace did not reload")
		}
	}
	// A directory cannot be replaced by a regular temporary file.
	blocker := filepath.Join(dir, "blocked")
	if err := os.Mkdir(blocker, 0700); err != nil {
		t.Fatal(err)
	}
	if saveControls(blocker, "{}") == nil {
		t.Fatal("rename over directory succeeded")
	}
	if saveControls(filepath.Join(dir, "missing", "controls.json"), "{}") == nil {
		t.Fatal("missing parent directory accepted")
	}
	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 2 {
		t.Fatalf("temporary file leaked: %v, %v", files, err)
	}
	verify(t, []byte(loadControls(file)), p)
}

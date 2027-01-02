package main

import (
	"encoding/json"
	"path/filepath"
	"testing"
)

func TestModesSurviveGameRestart(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "controls.json")
	original := `{"look":1.35,"aim":0.65,"vehicleName":"雨燕","bindings":{"ShiftLeft":"KeyK","KeyC":"KeyG"}}`
	var data map[string]any
	if err := json.Unmarshal([]byte(original), &data); err != nil {
		t.Fatal(err)
	}
	check := func(sprint, crouch bool) {
		t.Helper()
		raw, err := json.Marshal(data)
		if err != nil {
			t.Fatal(err)
		}
		clean := cleanControls(raw)
		if clean == "" {
			t.Fatal("save rejected")
		}
		if err := saveControls(path, clean); err != nil {
			t.Fatal(err)
		}
		var loaded struct {
			ToggleSprint, ToggleCrouch bool
			Look, Aim                  float64
			VehicleName                string
			Bindings                   map[string]string
		}
		if err := json.Unmarshal([]byte(loadControls(path)), &loaded); err != nil {
			t.Fatal(err)
		}
		if loaded.ToggleSprint != sprint || loaded.ToggleCrouch != crouch || loaded.VehicleName != "雨燕" || loaded.Look != 1.35 || loaded.Aim != .65 || loaded.Bindings["ShiftLeft"] != "KeyK" || loaded.Bindings["KeyC"] != "KeyG" {
			t.Fatalf("wrong settings after restart: %+v", loaded)
		}
	}
	check(false, false)
	for _, pair := range [][2]bool{{true, false}, {false, true}, {true, true}, {false, false}} {
		data["toggleSprint"], data["toggleCrouch"] = pair[0], pair[1]
		check(pair[0], pair[1])
	}
}

func TestGooseWardrobe(t *testing.T) {
	jsonIn := []byte(`{"look":1,"aim":1,"bindings":{"KeyE":"KeyE"},"bird":{"name":"白羽","color":7,"eyes":3,"hat":4,"outfit":1}}`)
	var p struct {
		Bird *plumage `json:"bird"`
	}
	if err := json.Unmarshal([]byte(cleanControls(jsonIn)), &p); err != nil || p.Bird == nil || p.Bird.Name != "白羽" || p.Bird.Hat != 4 || p.Bird.Eyes != 3 || p.Bird.Color != 7 || p.Bird.Outfit != 1 {
		t.Fatal("Wardrobe settings did not round-trip", err)
	}
}

// Shared by the WebView2 host and portable save/load tests.
package main

import (
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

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
type plumage struct {
	Name   vehicleName `json:"name"`
	Color  int         `json:"color"`
	Eyes   int         `json:"eyes"`
	Hat    int         `json:"hat"`
	Outfit int         `json:"outfit"`
}

func cleanControls(raw []byte) string {
	var prefs struct {
		Bird          *plumage          `json:"bird,omitempty"`
		Look          float64           `json:"look"`
		Aim           float64           `json:"aim"`
		Bindings      map[string]string `json:"bindings"`
		Character     string            `json:"character,omitempty"`
		ThirdPerson   bool              `json:"thirdPerson,omitempty"`
		StandardMouse bool              `json:"standardMouse,omitempty"`
		ToggleSprint  bool              `json:"toggleSprint,omitempty"`
		ToggleCrouch  bool              `json:"toggleCrouch,omitempty"`
		VehicleName   vehicleName       `json:"vehicleName,omitempty"`
	}
	if len(raw) > maxControls || json.Unmarshal(raw, &prefs) != nil ||
		prefs.Look < .2 || prefs.Look > 3 || prefs.Aim < .2 || prefs.Aim > 3 || len(prefs.Bindings) == 0 {
		return ""
	}
	if prefs.Character != "player" && prefs.Character != "ceobe" && prefs.Character != "crew" && prefs.Character != "tide" && prefs.Character != "kokoro" && prefs.Character != "miyabi" {
		prefs.Character = ""
	}
	if b := prefs.Bird; b != nil && (b.Color < 0 || b.Color > 9 || b.Eyes < 0 || b.Eyes > 3 || b.Hat < 0 || b.Hat > 4 || b.Outfit < 0 || b.Outfit > 3) {
		prefs.Bird = nil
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

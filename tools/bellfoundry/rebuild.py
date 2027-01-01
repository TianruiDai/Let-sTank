"""One-click regeneration of the Bellfoundry M1 and M2 art sets.

Run from the repository root:
    python tools/bellfoundry/rebuild.py [--skip-unity] [--unity PATH] [--blender PATH]

Steps:
  1. Regenerate the six shared texture sets (albedo, normal, mask).
  2. Run Blender headless to export the 23 modules, 33 building variants and the art manifest.
  3. Run Unity in batch mode to import settings, build the eight slot materials and
     save the module prefabs (LetsTank.Editor.BellfoundryArtSetup.SetupAll).
Close the Unity editor for this project before step 3.
"""
import argparse
import glob
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ART = ROOT / "art" / "bellfoundry"
UNITY_PROJECT = ROOT / "Unity"
LOG_DIR = ROOT / ".lets-tank" / "work"
UNITY_SETUP_METHOD = "LetsTank.Editor.BellfoundryArtSetup.SetupAll"
if str(ART) not in sys.path:
    sys.path.insert(0, str(ART))

import textures  # noqa: E402


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Rebuild the Bellfoundry M1 art assets.")
    parser.add_argument("--skip-unity", action="store_true",
                        help="Only regenerate textures, FBX models and the manifest.")
    parser.add_argument("--unity", help="Path to Unity.exe (default: UNITY env var or an installed editor).")
    parser.add_argument("--blender", help="Path to blender (default: BLENDER env var or an installed Blender).")
    return parser.parse_args(argv)


def _existing_file(path, label, hint):
    if Path(path).is_file():
        return os.fspath(path)
    raise FileNotFoundError(f"{label} not found at {path}. {hint}")


def find_blender(explicit=None):
    if explicit:
        return _existing_file(explicit, "Blender", "Pass --blender <path to blender>.")
    env = os.environ.get("BLENDER")
    if env:
        return _existing_file(env, "Blender", "Fix BLENDER or pass --blender.")
    found = shutil.which("blender")
    if found:
        return found
    patterns = [
        os.path.join(os.environ.get("ProgramFiles", "C:/Program Files"),
                     "Blender Foundation", "Blender *", "blender.exe"),
        "/Applications/Blender.app/Contents/MacOS/Blender",
    ]
    for pattern in patterns:
        matches = sorted(glob.glob(pattern), reverse=True)
        if matches:
            return matches[0]
    raise FileNotFoundError("Blender was not found. Pass --blender <path to blender>.")


def project_unity_version():
    text = (UNITY_PROJECT / "ProjectSettings" / "ProjectVersion.txt").read_text(encoding="utf-8")
    for line in text.splitlines():
        if line.startswith("m_EditorVersion:"):
            return line.split(":", 1)[1].strip()
    raise ValueError("Missing m_EditorVersion in ProjectSettings/ProjectVersion.txt")


def find_unity(explicit=None):
    if explicit:
        return _existing_file(explicit, "Unity", "Pass --unity <path to Unity.exe>.")
    env = os.environ.get("UNITY")
    if env:
        return _existing_file(env, "Unity", "Fix UNITY or pass --unity.")
    if os.name == "nt":
        version = project_unity_version()
        candidates = [
            os.path.join(os.environ.get("ProgramFiles", "C:/Program Files"),
                         "Unity", "Hub", "Editor", version, "Editor", "Unity.exe"),
            os.path.join("D:/Unity/Editors", version, "Editor", "Unity.exe"),
        ]
        for candidate in candidates:
            if os.path.isfile(candidate):
                return candidate
    found = shutil.which("Unity") or shutil.which("unity-editor")
    if found:
        return found
    raise FileNotFoundError("Unity editor was not found. Pass --unity <path to Unity.exe>.")


def blender_command(blender):
    return [os.fspath(blender), "-b", "--factory-startup", "--python-exit-code", "1", "-P", str(ART / "build_blender.py")]


def unity_command(unity, log_path):
    return [
        os.fspath(unity), "-batchmode", "-quit", "-projectPath", str(UNITY_PROJECT),
        "-buildTarget", "Win64", "-logFile", os.fspath(log_path),
        "-executeMethod", UNITY_SETUP_METHOD,
    ]


def main(argv=None):
    args = parse_args(argv)
    written = textures.generate_all(textures.DEFAULT_OUT)
    print(f"LT_BF_REBUILD_TEXTURES files={len(written)}")

    blender = find_blender(args.blender)
    subprocess.run(blender_command(blender), check=True)
    subprocess.run([os.fspath(blender), "-b", "--factory-startup", "--python-exit-code", "1",
                    "-P", str(ART / "street_props.py")], check=True)
    from prepare_variants import prepare
    prepare()
    print("LT_BF_REBUILD_MODELS ok")

    if args.skip_unity:
        print("LT_BF_REBUILD_SKIPPED_UNITY")
        return 0

    unity = find_unity(args.unity)
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    log_path = LOG_DIR / "bellfoundry_art_setup.log"
    subprocess.run(unity_command(unity, log_path), check=True)
    log_text = log_path.read_text(encoding="utf-8", errors="replace") if log_path.exists() else ""
    if "LT_BELLFOUNDRY_ART_SETUP_READY" not in log_text:
        raise RuntimeError(f"Unity art setup did not report LT_BELLFOUNDRY_ART_SETUP_READY. Check {log_path}")
    print(f"LT_BF_REBUILD_UNITY log={log_path}")
    print("LT_BF_REBUILD_OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

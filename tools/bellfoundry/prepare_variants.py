"""Bootstrap prefab variants and Unity importer metadata before first import.

Use the existing M1 Unity 6 templates. Variants inherit their geometry, LODGroup
and materials from their source FBX. Never replace existing artist overrides.
"""
import json
from pathlib import Path
import re
import uuid

ROOT = Path(__file__).resolve().parents[2] / "Unity/Assets/LetsTank/Art/Bellfoundry"


def identity(path):
    return uuid.uuid5(uuid.NAMESPACE_URL, "lets-tank/bellfoundry/" + path.relative_to(ROOT).as_posix()).hex


def save_new(path, text):
    if not path.exists():
        path.write_text("\n".join(line.rstrip() for line in text.splitlines()) + "\n", encoding="utf-8")


def prepare():
    models = ROOT / "Models/Buildings"
    prefabs = ROOT / "Resources/BellfoundryBuildings"
    manifest = json.loads((ROOT / "Settings/BellfoundryArtManifest.json").read_text(encoding="utf-8"))
    for directory in (models, prefabs):
        directory.mkdir(parents=True, exist_ok=True)
        save_new(Path(str(directory) + ".meta"), "fileFormatVersion: 2\nguid: " + identity(directory)
                 + "\nfolderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n")
    source = (ROOT / "Models/window_sash.fbx.meta").read_text(encoding="utf-8")
    source_guid = re.search(r"^guid: (\w+)", source, re.M)[1]
    variant = (ROOT / "Prefabs/Modules/window_sash.prefab").read_text(encoding="utf-8")
    library = [models / (item["name"] + ".fbx") for item in manifest["buildings"]]
    street = ROOT / "Models/Street"
    save_new(Path(str(street) + ".meta"), "fileFormatVersion: 2\nguid: " + identity(street)
             + "\nfolderAsset: yes\nDefaultImporter:\n  externalObjects: {}\n")
    for model in library + sorted(street.glob("*.fbx")):
        name = model.stem
        if not model.is_file():
            raise FileNotFoundError(model)
        model_meta = model.with_suffix(".fbx.meta")
        save_new(model_meta, source.replace(source_guid, identity(model)))
        guid = re.search(r"^guid: (\w+)", model_meta.read_text(encoding="utf-8"), re.M)[1]
        prefab = prefabs / (name + ".prefab")
        save_new(prefab, variant.replace(source_guid, guid).replace("value: window_sash", "value: " + name))
        save_new(prefab.with_suffix(".prefab.meta"), "fileFormatVersion: 2\nguid: " + identity(prefab)
                 + "\nPrefabImporter:\n  externalObjects: {}\n")


if __name__ == "__main__":
    prepare()

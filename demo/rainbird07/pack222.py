"""Rebuild the reviewed Rainbird 0.22.2 packages from the release checkout."""
from argparse import ArgumentParser
from shutil import copytree, copyfile
from tempfile import TemporaryDirectory
from subprocess import PIPE, check_output, run
from sys import executable
from datetime import datetime, timedelta
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

BASE_TREE = "260c3d4dd6037364ff2d336938568ab645044093"  # 15f23e3
NAME = "LetsTank-Rainbird07-0.22.2"
UNITY_NOTE = "雨燕07_界面与地图.md"
EXE = "LetsTank-Rainbird07-win-x64.exe"

# Recreate the reviewed ZIP entry times, independent of runner clock and timezone.
# Each item gives a two-second offset from the first timestamp, optionally *count.
UNITY_TIMES = """
16 15 0 16 0 15 0*6 16*2 0*2 92 0*14 92 0 311 0*13 92 0*11 1062 0 1079 0*21
636 0*12 92 0 993 0 160 0 1094 0*5 692 0*8 636 0*3 1081 0*4 16*5 0*19 782
0*10 16*2 0 16*2 17*2 0*2 17 0 17*7 0 18*8 0*2 238 33*8 311 698 692 238*23
107*6 34 33 34*2 33 34 33*2 107 0*201 18 0 18 238 0*6 238 0*8 19*4 0*8 337 0*12 1221
"""
WIN_TIMES = "1231 1232 1221 1231 1232 1165 1231 1232 1231*50"


def dates(times):
    for item in times.split():
        offset, _, count = item.partition("*")
        dt = datetime(2026, 12, 30, 13, 28, 46) + timedelta(seconds=int(offset)*2)
        for _ in range(int(count or 1)):
            yield dt.timetuple()[:6]


def verify(data, expected, label):
    digest = sha256(data).hexdigest()
    if digest != expected:
        raise ValueError(f"{label} differs from the approved file ({digest})")
    print(digest, label)
    return data


def pack(dst, files, times, level, checksum):
    with ZipFile(dst, "w") as archive:
        for (name, data), date in zip(files, dates(times), strict=True):
            entry = ZipInfo(name, date)
            entry.create_system = 3
            entry.external_attr = (0o100755 if name == EXE else 0o100644) << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=level)
    verify(dst.read_bytes(), checksum, dst.name)


def main(repo, desktop, exe, out):
    def git(*args):
        return check_output(["git", "-C", repo, *args])

    def project():
        # Only the original project paths are shipped. Read them from this checkout.
        paths = git("ls-tree", "-rz", "--name-only", BASE_TREE).decode().rstrip("\0").split("\0")
        for name in sorted(paths):
            yield f"{NAME}/{name}", (repo / name).read_bytes()
        yield f"{NAME}/{UNITY_NOTE}", (desktop / UNITY_NOTE).read_bytes()

    def windows():
        build = desktop / "Build"
        yield EXE, verify(exe.read_bytes(), "38c35fec670b6f9c350d0a99109deb757bc31b952e9246e0259259e2f8f442b7", EXE)
        yield "开始试玩.txt", (desktop / "开始试玩.txt").read_bytes()
        patch = git("diff", "--full-index", "--binary", BASE_TREE, "--", "Unity", "art/rainbird07")
        yield "Build/Rainbird07-UI.patch", verify(patch, "0ea1a2b94eceb2afa20073d41b28b48353b0ec1f8f646481f2514fc71e89d3aa", "UI patch")
        yield "Build/liner.json", (repo / "art/rainbird07/liner.json").read_bytes()
        for name in ("manifest.json", "rebuild.py", "settings_test.go", "复现.txt"):
            yield "Build/" + name, (build / name).read_bytes()
        for path in sorted((build / "overlay").rglob("*"), key=lambda p: (len(p.parts), p)):
            if path.is_file():
                yield path.relative_to(desktop).as_posix(), path.read_bytes()

    out.mkdir(parents=True, exist_ok=True)
    pack(out / f"{NAME}-Unity.zip", project(), UNITY_TIMES, 6,
         "645d1f5193a8951585cc0ffdeeeace5d05b47bcfa165d335ce51a4ae174f9ce7")
    pack(out / f"{NAME}-win-x64.zip", windows(), WIN_TIMES, 9,
         "299411c7da4846271f4d319eed208ecd48496a89dd231bd114ff5fc72ca83825")


def rebuild(repo, desktop):
    # Keep the downstream kit verbatim. Supply its shared input outside the checkout.
    with TemporaryDirectory() as tmp:
        build = copytree(desktop / "Build", Path(tmp) / "Build")
        copyfile(repo / "art/rainbird07/liner.json", build / "liner.json")
        result = run([executable, build / "rebuild.py", repo], text=True, stdout=PIPE, check=True)
        print(result.stdout, end="")
        return Path(result.stdout.strip().splitlines()[-1])


if __name__ == "__main__":
    desktop = Path(__file__).resolve().parent
    repo = desktop.parents[1]
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--exe", type=Path, help="reuse a previously built executable")
    parser.add_argument("--out", type=Path, default=repo / ".lets-tank/v0.22.2")
    args = parser.parse_args()
    exe = args.exe or rebuild(repo, desktop)
    main(repo, desktop, exe, args.out)
    assets = [args.out / f"{NAME}-{suffix}.zip" for suffix in ("win-x64", "Unity")]
    (args.out / "SHA256SUMS").write_text(
        "".join(f"{sha256(f.read_bytes()).hexdigest()}  {f.name}\n" for f in assets),
        encoding="ascii"
    )

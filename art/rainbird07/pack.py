"""Validate stock packs, or install a complete set of validated Blender exports."""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
import gzip
import subprocess
import sys

HERE = Path(__file__).resolve().parent
LIVE = HERE.parent / 'runtime' / 'rainbird07'
NAMES = ('sherman', 'cabin', 'crew', 'hands', 'guns', 'items', 'oasis', 'opposition')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, nargs='?', help='Directory of raw GLBs')
    parser.add_argument('--write', action='store_true', help='Replace only the eight Rainbird packs')
    args = parser.parse_args()
    if args.write and not args.folder:
        parser.error('Specify a source directory to write')
    if not __debug__:
        parser.error('Validation requires Python assertions')
    with TemporaryDirectory() as tmp:
        raw = Path(tmp)
        for name in NAMES:
            target = raw / (name + '.glb')
            if args.folder:
                data = (args.folder / target.name).read_bytes()
            else:
                data = gzip.decompress((LIVE / (target.name + '.gz')).read_bytes())
            target.write_bytes(data)
        for test in ('tools/verify_static.py', 'crew/verify_crew.py'):
            subprocess.run([sys.executable, HERE / 'src' / test, raw], check=True)
        if args.write:
            LIVE.mkdir(exist_ok=True, parents=True)
            with TemporaryDirectory(dir=LIVE) as dest:
                for name in NAMES:
                    data = (raw / (name + '.glb')).read_bytes()
                    (Path(dest) / (name + '.glb.gz')).write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
                for path in list(Path(dest).iterdir()):
                    path.replace(LIVE / path.name)


if __name__ == '__main__':
    main()

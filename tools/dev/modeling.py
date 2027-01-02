"""Cache the user's pinned 3D reference locally without installing or executing it."""
from pathlib import Path
import shutil
import subprocess
import tempfile

SOURCE = 'https://github.com/xiao-saku/xsaku-astra63-modeling.git'
PIN = 'f5d189e95b2d6496cad165823a4cd526ae427bb8'
NAME = 'xsaku-astra63-modeling-270101v3'


def prepare(root, source=SOURCE):
    cache = root / '.lets-tank' / 'skills'
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / NAME
    if target.exists():
        marker = target / '.upstream-revision'
        if not (target / 'SKILL.md').is_file() or not marker.is_file() or marker.read_text().strip() != PIN:
            raise SystemExit(f'Existing cache differs, leaving untouched: {target}')
        return target
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        repo = Path(tmp) / 'ref'
        subprocess.run(['git', 'clone', '--no-checkout', '--no-tags', source, repo], check=True)
        subprocess.run(['git', '-C', repo, 'checkout', '--detach', PIN], check=True)
        if subprocess.check_output(['git', '-C', repo, 'rev-parse', 'HEAD'], text=True).strip() != PIN:
            raise SystemExit('Unexpected upstream revision')
        src = repo / NAME
        if not (src / 'SKILL.md').is_file() or src.is_symlink() or any(f.is_symlink() for f in src.rglob('*')):
            raise SystemExit('Invalid guide directory')
        staged = Path(tmp) / 'guide'
        shutil.copytree(src, staged)
        (staged / '.upstream-revision').write_text(PIN + '\n')
        staged.rename(target)
    return target


if __name__ == '__main__':
    print(prepare(Path(__file__).resolve().parents[2]) / 'SKILL.md')

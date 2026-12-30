"""Build the Windows preview in a clean, separate copy of the public player."""
from pathlib import Path
from tempfile import mkdtemp
import json, sys, hashlib, shutil, subprocess, os

here=Path(__file__).resolve().parent
repo=Path(sys.argv[1]).resolve()
manifest=json.loads((here/'manifest.json').read_text(encoding='utf8'))
files={repo/'art'/'runtime'/'rainbird07'/name:h for name,h in manifest['runtime'].items()}
files[here/'liner.json']=manifest['liner']
for p,h in files.items():
    if hashlib.sha256(p.read_bytes()).hexdigest()!=h:
        raise ValueError('Expected the release revision of '+str(p))
local=repo/'.lets-tank'
local.mkdir(exist_ok=True)
stage=Path(mkdtemp(dir=local,prefix='rainbird07-'))
shutil.copytree(repo/'demo'/'solo', stage, dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('node_modules','dist','*.syso','desktop.html'))
shutil.copytree(here/'overlay', stage, dirs_exist_ok=True)
env=os.environ.copy()
env.pop('RAINBIRD_ART',None)
env['RAINBIRD_LINER']=str(here/'liner.json')
for cmd in ([shutil.which('npm') or 'npm','ci','--no-fund','--no-audit'],
            ['node','--test','rainbird_name.test.mjs','rainbird_meter.test.mjs','rainbird_ui.test.mjs'],
            ['node','trial_mesh_test.mjs'], ['node','trial_lod_test.mjs'],
            ['node','build.mjs','--windows'], ['node','windows/build.mjs']):
    subprocess.run(cmd, cwd=stage, check=True, env=env)
print(stage/'dist'/manifest['executable'])

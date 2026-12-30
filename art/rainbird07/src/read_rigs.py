"""Read the three original public skeleton/axis source packs from a local Git checkout."""
from pathlib import Path
import sys,subprocess,gzip
sha='6178d96bb6a0039f59f216043fcbb93452005d05'
out=Path(__file__).resolve().parent/'baseline'
for p in ('crew','hands','opposition'):
    b=gzip.decompress(subprocess.check_output(['git','-C',sys.argv[1],'show',sha+':art/runtime/'+p+'.glb.gz']))
    if b[:4]!=b'glTF':raise ValueError('Missing GLB header')
    target=out/(p+'.glb')
    if target.exists() and target.read_bytes()!=b:raise FileExistsError('Refusing to replace '+str(target))
    if not target.exists():target.write_bytes(b)
    print(p,len(b))

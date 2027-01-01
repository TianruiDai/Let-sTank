"""Planted behind cover or on street edges, these never create gameplay obstacles."""
import json
from pathlib import Path
from random import Random
repo=Path(__file__).resolve().parents[2]
root=repo/'Unity/Assets/LetsTank'

def build():
    rng=Random(1218)
    props=[]
    def add(model,x,z,yaw,scale=1):
        props.append(dict(model=model,x=round(x,2),z=round(z,2),yaw=round(yaw,1),scale=round(scale,2)))
    # A shattered skyline visible between city blocks, outside the driveable area.
    for x,z in [(-47,-21),(-2,-69),(28,-78),(62,-28),(0,29),(-49,21)]:
        add('ruin_spire',x,z,rng.choice([0,90,180]),rng.uniform(.68,1.16))
    for i in range(104):
        side=i%4
        x,z=[(rng.uniform(-74,69),rng.uniform(-103,-85)),(rng.uniform(-68,-54),rng.uniform(-84,44)),
             (rng.uniform(66,85),rng.uniform(-93,37)),(rng.uniform(-51,52),rng.uniform(51,70))][side]
        add(rng.choice(['dead_ash','dead_oak']),x,z,360*rng.random(),rng.uniform(1.05,2.28))
    sites=json.loads((root/'Resources/Maps/bellfoundry-front.json').read_text())['sites']
    for s in sites:
        if s['kind']=='wall' and rng.random()<.31:
            add('barbed_wire',s['x'],s['z'],s['angle'],.96)
    for i,(x,z) in enumerate([(-39,30),(-25.32,22.9),(-39.25,17),(-26,12.45),(-38,1.8),(-21.7,-3.2),
                               (-19.9,8),(-5,8.8),(12,9),(-32,-19.8),(-30,-36.4),(-4,-40),(12,-21),
                               (2,-43),(20,-32),(31,-46),(49,-31),(49,-46),(35,-58),(50,-65)]):
        add(['dead_oak','dead_ash'][i%2],x,z,360*rng.random(),rng.uniform(.65,1.3))
        if i%3:
            add('wreck_heap',x,z-.74,rng.uniform(60,120),rng.uniform(.68,1))
    for x,z,d in [(-29,22,1),(-35,12.6,.85),(-28.5,4.8,.65),(-17,1,.76),(-4,5.5,1.12),
                  (5,-6,.66),(11,-23,.9),(-19,-19,.94),(-22,-34,.78),(1,-33,1.1),
                  (20,-42,.76),(27,-39,.66),(44,-41,1.12),(43,-53,.9),(39,-66,.82)]:
        add('shell_crater',x,z,rng.random()*360,d)
    return {'props':props}

if __name__=='__main__':
    (root/'Art/Bellfoundry/Resources/FrontDress.json').write_text(json.dumps(build(),indent=2)+'\n')

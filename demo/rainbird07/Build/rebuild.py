"""Build the Windows preview in a clean, separate copy of the public player."""
from pathlib import Path
from tempfile import mkdtemp
import json, sys, hashlib, shutil, subprocess, os

here=Path(__file__).resolve().parent
repo=Path(sys.argv[1]).resolve()
manifest=json.loads((here/'manifest.json').read_text(encoding='utf8'))
files={repo/'art'/'runtime'/'rainbird07'/name:h for name,h in manifest['runtime'].items()}
liner=repo/'art'/'rainbird07'/'liner.json'
files[liner]=manifest['liner']
for p,h in files.items():
    if hashlib.sha256(p.read_bytes()).hexdigest()!=h:
        raise ValueError('Expected the release revision of '+str(p))
local=repo/'.lets-tank'
local.mkdir(exist_ok=True)
stage=Path(mkdtemp(dir=local,prefix='rainbird07-'))
shutil.copytree(repo/'demo'/'solo', stage, dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('node_modules','dist','*.syso','desktop.html'))
shutil.copytree(here/'overlay', stage, dirs_exist_ok=True)
assets=repo/'Unity'/'Assets'/'LetsTank'
shutil.copy2(assets/'Resources'/'Maps'/'bellfoundry-front.json',stage/'src')
shutil.copy2(assets/'Art'/'Bellfoundry'/'Resources'/'BellfoundryLocks.json',stage/'src')
shutil.copy2(assets/'Art'/'Bellfoundry'/'Resources'/'BellfoundryStreet.json', stage/'src')
shutil.copy2(assets/'Art'/'Bellfoundry'/'Resources'/'FrontDress.json',stage/'src')
env=os.environ.copy()
env.pop('RAINBIRD_ART',None)
env['RAINBIRD_LINER']=str(liner)
for cmd in ([shutil.which('npm') or 'npm','ci','--no-fund','--no-audit'],
            ['node','--test','bird.test.mjs','birdHands.test.mjs','birdMate.test.mjs','combatFeel.test.mjs','battleAudio.test.mjs','optic.test.mjs','slide.test.mjs',
             'infantryMotion.test.mjs','crewDelta.test.mjs','enemyManoeuvre.test.mjs','cannonEffects.test.mjs','tests/crewReload.test.mjs','tests/crewLink.test.mjs','tests/crewSignaling.test.mjs','tests/longarm.test.mjs','tests/northbankFinish.test.mjs','tests/newArms.test.mjs','tests/newGlass.test.mjs','tests/northbank63.test.mjs','tests/drill.test.mjs','tests/kit.test.mjs','tests/repair.test.mjs','tests/reload.test.mjs','tests/reloadMotion.test.mjs',
             'wire.test.mjs','wirePosts.test.mjs','armourRelief.test.mjs','airRelief.test.mjs','alertness.test.mjs','reliefCrew.test.mjs','slowDrive.test.mjs','rackFocus.test.mjs','woodland.test.mjs','streetBlocks.test.mjs','reinforcements.test.mjs','naturalPose.test.mjs','tests/armMotion.test.mjs','grounding.test.mjs','enemySight.test.mjs','escapeCrew.test.mjs','escapeMap.test.mjs','escapeSupply.test.mjs','escapeOpposition.test.mjs','escapeMission.test.mjs','escapeDrive.test.mjs','moveModes.test.mjs','uniformConstruction.test.mjs','streetFinish.test.mjs',
             'fieldArmour.test.mjs','workshopModels.test.mjs','tests/eagle.test.mjs','tests/pause.test.mjs',
             'rainbird_name.test.mjs','rainbird_meter.test.mjs','rainbird_ui.test.mjs','bellfoundry.test.mjs','tactics.test.mjs','aftermath.test.mjs','fallen.test.mjs','collapse.test.mjs','breech.test.mjs','crewBreech.test.mjs','loaderHands.test.mjs','streetMission.test.mjs','crewStreet.test.mjs','frontEffects.test.mjs','frontlineCombat.test.mjs','fieldCrew.test.mjs','fieldDetail.test.mjs','weaponTouch.test.mjs','forgeMotion.test.mjs','forgeHands.test.mjs','tests/controls.test.mjs','tests/mouselook.test.mjs','tests/handling.test.mjs','tests/hatch.test.mjs','tests/walk.test.mjs','tests/movement.test.mjs','stride.test.mjs','response.test.mjs','frameBudget.test.mjs','armourSound.test.mjs','heavy.test.mjs','driveWeight.test.mjs','tests/mg.test.mjs','tests/weapons.test.mjs','tests/impacts.test.mjs'],
            ['node','trial_mesh_test.mjs'], ['node','trial_lod_test.mjs'],
            ['node','build.mjs','--windows'], ['node','arsenal/build.mjs'], ['node','windows/build.mjs']):
    subprocess.run(cmd, cwd=stage, check=True, env=env)
print(stage/'dist'/'LetsTank-Bellfoundry-win-x64.exe')

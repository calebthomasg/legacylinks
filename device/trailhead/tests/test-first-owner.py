"""Physical pilot source checks. The shared simulator keeps its old developer controls."""
from pathlib import Path
base=Path(__file__).resolve().parents[1]/'firmware/TrailheadFirstBoot'
files=[p.read_text() for p in base.glob('*.h')]+[(base/'TrailheadFirstBoot.ino').read_text()]
src='\n'.join(files)
for key in ('starterPet','petCat','fieldFinds','fieldNfcIntro','fit1'):
    assert '"'+key+'"' not in src,key
for key,n in [('ownStarter1',1),('ownCat1',3),('ownFinds1',3),('ownNfcIntro1',2),('of01',1)]:
    assert src.count('"'+key+'"')==n,key
assert 'startIntro(true)' not in src and 'Replay Intro' not in src
assert 'prefs.clear(' not in src
assert 'wifiKnown' in src and 'fieldCompass' in src
print('Physical pilot uses fresh gameplay keys and has no replay entry point')

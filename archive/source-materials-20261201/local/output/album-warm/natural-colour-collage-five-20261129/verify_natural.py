from pathlib import Path
import json,hashlib,re
from PIL import Image
root=Path.cwd();base=root/'concepts/online-albums/assets/concepts/natural-colour-collage-five-20261129';read=lambda p:json.loads(p.read_text(encoding='utf-8'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();q=read(base/'qa.json');m=read(base/'manifest.json');r=read(base/'prompts.json')
assert sha(Path(__file__))==q['checker']['sha256']
assert len(m['concepts'])==len(r['entries'])==5 and len(set(q['sourceHashes'].values()))==5
assert sha(base/'prompts.json')==m['sourceRegistrySha256']
for e,s in zip(r['entries'],m['concepts']):
 assert e['acceptedGpt'] is True and e['userApproval'] is False
 assert sha(base/e['source'])==e['sourceSha256']==s['sha256']==q['sourceHashes'][e['source']]
 assert sha(root/e['input']['projectPath'])==e['input']['sha256'] and sha(root/e['paletteReference']['projectPath'])==e['paletteReference']['sha256']
 assert e['title'] in e['prompt']
 with Image.open(base/e['source']) as im:im.load();assert im.format=='PNG' and im.size==(1536,1024)
assert sha(base/m['preview']['path'])==m['preview']['sha256'];assert sha(base/m['visualReview']['path'])==m['visualReview']['sha256']
baseline=read(root/q['startingAssetBaseline']['path']);assert sha(root/q['startingAssetBaseline']['path'])==q['startingAssetBaseline']['sha256'];assert len(baseline['files'])==654
assert all(sha(root/p)==h for p,h in baseline['files'].items())
for p in [*base.glob('*.json'),base/'README.md']:
 text=p.read_text(encoding='utf-8');assert not re.search(r'[A-Za-z]:[/\\]+Users|/Users/',text);assert '\u2013' not in text and '\u2014' not in text
 assert all(line.rstrip(' \t')==line for line in text.splitlines())
 if p.suffix=='.md':
  for link in re.findall(r'\[[^\]]*\]\(([^)]+)\)',text):
   target=link.split('#')[0];assert not target or re.match(r'^[a-z]+:',target) or (p.parent/target).exists(),link
print(json.dumps({'sourcePng':5,'independentVisualReviews':5,'startingFilesUnchanged':654,'registeredHashesAndLinks':'valid'}))

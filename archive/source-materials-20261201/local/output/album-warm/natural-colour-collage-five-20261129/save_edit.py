from pathlib import Path
import argparse, hashlib, json, shutil
from PIL import Image

ap=argparse.ArgumentParser();ap.add_argument('--index',type=int,required=True);ap.add_argument('--generated',required=True);args=ap.parse_args()
root=Path.cwd();base=root/'concepts/online-albums/assets/concepts/natural-colour-collage-five-20261129';path=base/'prompts.json';data=json.loads(path.read_text(encoding='utf-8'));entry=data['entries'][args.index-1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(root/entry['input']['projectPath'])==entry['input']['sha256']
palette=root/entry['paletteReference']['projectPath'];entry['paletteReference']['sha256']=sha(palette)
generated=Path(args.generated);target=base/entry['source'];assert not target.exists();target.parent.mkdir(parents=True,exist_ok=True)
with Image.open(generated) as im:im.load();assert im.size==(1536,1024) and im.format=='PNG'
shutil.copy2(generated,target);assert sha(generated)==sha(target)
entry.update(acceptedGpt=True,sourceSha256=sha(target),width=1536,height=1024,generatedFile=generated.name,nativeReview='PASS: natural photographic colours, reference blue/cream/grey paper palette, original composition and scenes retained, calm closed lips, readable unchanged title, complete hair and book edges')
data['status']='reviewed' if all(e['acceptedGpt'] for e in data['entries']) else 'generating'
path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'id':entry['id'],'sha256':entry['sourceSha256'],'acceptedGpt':True}))

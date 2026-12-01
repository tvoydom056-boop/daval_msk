from pathlib import Path
import json,hashlib,shutil
from PIL import Image,ImageDraw,ImageFont
root=Path.cwd();base=root/'concepts/online-albums/assets/concepts/natural-colour-collage-five-20261129';out=root/'output/album-warm/natural-colour-collage-five-20261129';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();read=lambda p:json.loads(p.read_text(encoding='utf-8'));write=lambda p,d:p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
registry=read(base/'prompts.json');entries=registry['entries'];assert len(entries)==5 and all(e['acceptedGpt'] for e in entries)
receipt=read(out/'independent-review.json');assert str(receipt.get('status')).upper()=='PASS';assert all(e['sourceSha256'] in json.dumps(receipt) for e in entries)
shutil.copy2(out/'independent-review.json',base/'independent-review.json')
sheet=Image.new('RGB',(2400,1160),'#ede9df');draw=ImageDraw.Draw(sheet);font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',32);positions=[(25,10),(825,10),(1625,10),(425,585),(1225,585)];records=[]
for e,(x,y) in zip(entries,positions):
 p=base/e['source'];assert sha(p)==e['sourceSha256'];assert sha(root/e['input']['projectPath'])==e['input']['sha256'];assert sha(root/e['paletteReference']['projectPath'])==e['paletteReference']['sha256']
 with Image.open(p) as im:
  im.load();assert im.size==(1536,1024) and im.format=='PNG';preview=im.convert('RGB');preview.thumbnail((750,500),Image.Resampling.LANCZOS);sheet.paste(preview,(x,y+48))
 draw.text((x,y),e['label']+'. '+e['title'],font=font,fill='#36434d');records.append({'id':e['id'],'label':e['label'],'fromLabel':e['fromLabel'],'title':e['title'],'source':e['source'],'width':1536,'height':1024,'bytes':p.stat().st_size,'sha256':sha(p),'input':e['input'],'paletteReference':e['paletteReference'],'tool':e['tool'],'fictionalPeople':True,'userApproval':False,'promptRef':{'path':'prompts.json','entryId':e['id']}})
sheet.save(base/'preview-five.jpg',quality=94)
write(base/'manifest.json',{'schemaVersion':1,'date':'2026-11-29','kind':'natural-photographic-colour-edits','conceptCount':5,'concepts':records,'preview':{'path':'preview-five.jpg','width':2400,'height':1160,'sha256':sha(base/'preview-five.jpg')},'sourceRegistrySha256':sha(base/'prompts.json'),'visualReview':{'path':'independent-review.json','sha256':sha(base/'independent-review.json'),'scope':'GPT native-image review, not user approval or command/browser QA'},'userApproval':False})
checker=out/'verify_natural.py'
write(base/'qa.json',{'schemaVersion':1,'date':'2026-11-29','scope':'Static five-image colour edits; exact PNG, provenance and visual review bindings','sourceCount':5,'nativeReviewCount':5,'independentNativeReviewCount':5,'userApproval':False,'sourceHashes':{e['source']:e['sourceSha256'] for e in entries},'startingAssetBaseline':{'path':(out/'baseline.json').relative_to(root).as_posix(),'sha256':sha(out/'baseline.json'),'files':654},'checker':{'path':checker.relative_to(root).as_posix(),'sha256':sha(checker)},'commandCheckNames':['natural-colour-assets','natural-colour-diff'],'commandReceiptPolicy':'Only current PASS from code-checks status counts; visual review is separate','limitations':['Static trial images, no browser/editor/page-animation/print/PDF checks','Plausible colours of fictional photos, not documented historical colour restoration'],'branch':'site/album-collage-trials'})
table='| Версия | Название | Исходный вариант | PNG |\n| --- | --- | --- | --- |\n'+''.join(f'| {e["label"]} | {e["title"]} | {e["fromLabel"]} | [Оригинал]({e["source"]}) |\n' for e in entries)
rp=base/'README.md';rp.write_text(rp.read_text(encoding='utf-8').replace('<!-- ORIGINALS_TABLE -->',table),encoding='utf-8')
write(out/'STATE.json',{'status':'AWAITING_FINAL_CHECKS','task':'natural-colour-five','sourceCount':5,'scope':'Natural colour edits of B1-B5 using courtyard-blue01 palette','branch':'site/album-collage-trials','next':'Run asset and diff checks through code-checks, confirm current status PASS, deliver five previews'})
print('Prepared five-image registry and labelled preview; ready for final verification')

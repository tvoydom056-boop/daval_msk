import hashlib, json, pathlib, subprocess, sys, urllib.parse
ROOT=pathlib.Path(r'<user-home>\Desktop\tmka')
OUT=pathlib.Path(__file__).parent
BASE='http://127.0.0.1:8793/'
labels={}
ALBUM_REFERENCES='output/album-warm/design-studies-2026-11-28'
album_references={}
album_variations=set()
for name in ['PROMPTS.json','PROMPTS-11-20.json','PROMPTS-21-56.json']:
    data=json.loads((ROOT/ALBUM_REFERENCES/name).read_text(encoding='utf-8'))
    for row in data['variants']:
        rel=f"{ALBUM_REFERENCES}/{row['file']}"
        title=f"{row['number']:02d}. {row['title']}"
        if name=='PROMPTS-21-56.json':
            title+=f" ({row['sourceTitle']}, {row['variant']})"
            album_variations.add(rel)
        album_references[rel]=title
labels.update(album_references)
OCCASION_SITES='output/album-warm/occasion-sites-2026-11-28'
occasion_sites={}
occasion_manifest=ROOT/OCCASION_SITES/'manifest.json'
if occasion_manifest.is_file():
    for row in json.loads(occasion_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{OCCASION_SITES}/{row['file']}"
        occasion_sites[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(occasion_sites)
CALM_TRAVEL='output/album-warm/calm-travel-2026-11-28'
calm_travel={}
calm_manifest=ROOT/CALM_TRAVEL/'manifest.json'
if calm_manifest.is_file():
    for row in json.loads(calm_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{CALM_TRAVEL}/{row['file']}"
        calm_travel[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(calm_travel)
OCCASION_STYLES='output/album-warm/occasion-styles-2026-11-29'
occasion_styles={}
styles_manifest=ROOT/OCCASION_STYLES/'manifest.json'
if styles_manifest.is_file():
    for row in json.loads(styles_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{OCCASION_STYLES}/{row['file']}"
        occasion_styles[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(occasion_styles)
BRIGHT_FIVE='output/album-warm/bright-five-2026-11-29'
bright_five={}
bright_manifest=ROOT/BRIGHT_FIVE/'manifest.json'
if bright_manifest.is_file():
    for row in json.loads(bright_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{BRIGHT_FIVE}/{row['file']}"
        bright_five[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(bright_five)
POVOD_SOFT_FIVE='output/album-warm/povod-soft-five-2026-11-29'
povod_soft_five={}
soft_manifest=ROOT/POVOD_SOFT_FIVE/'manifest.json'
if soft_manifest.is_file():
    for row in json.loads(soft_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{POVOD_SOFT_FIVE}/{row['file']}"
        povod_soft_five[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(povod_soft_five)
LETOPIS_PAPER_THREE='output/album-warm/letopis-paper-three-2026-11-29'
letopis_paper_three={}
paper_manifest=ROOT/LETOPIS_PAPER_THREE/'manifest.json'
if paper_manifest.is_file():
    for row in json.loads(paper_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_PAPER_THREE}/{row['file']}"
        letopis_paper_three[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_paper_three)
POVOD_TEN_DIRECTIONS='output/album-warm/povod-ten-directions-2026-11-29'
povod_ten_directions={}
povod_calm_new=set()
directions_manifest=ROOT/POVOD_TEN_DIRECTIONS/'manifest.json'
if directions_manifest.is_file():
    for row in json.loads(directions_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{POVOD_TEN_DIRECTIONS}/{row['file']}"
        if 31<=row['number']<=50:povod_calm_new.add(rel)
        povod_ten_directions[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(povod_ten_directions)
LETOPIS_THIRTY='output/album-warm/letopis-thirty-2026-11-29'
letopis_thirty={}
thirty_manifest=ROOT/LETOPIS_THIRTY/'manifest.json'
if thirty_manifest.is_file():
    for row in json.loads(thirty_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_THIRTY}/{row['file']}"
        letopis_thirty[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_thirty)
LETOPIS_TWENTY_MORE='output/album-warm/letopis-twenty-more-2026-11-29'
letopis_twenty_more={}
twenty_more_manifest=ROOT/LETOPIS_TWENTY_MORE/'manifest.json'
if twenty_more_manifest.is_file():
    for row in json.loads(twenty_more_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_TWENTY_MORE}/{row['file']}"
        letopis_twenty_more[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_twenty_more)
LETOPIS_PANEL_FIVE='output/album-warm/letopis-panel-five-2026-11-29'
letopis_panel_five={}
panel_five_manifest=ROOT/LETOPIS_PANEL_FIVE/'manifest.json'
if panel_five_manifest.is_file():
    for row in json.loads(panel_five_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_PANEL_FIVE}/{row['file']}"
        letopis_panel_five[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_panel_five)
LETOPIS_SPRITE_FIVE='output/album-warm/letopis-sprite-five-2026-11-29'
letopis_sprite_five={}
sprite_five_manifest=ROOT/LETOPIS_SPRITE_FIVE/'manifest.json'
if sprite_five_manifest.is_file():
    for row in json.loads(sprite_five_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_SPRITE_FIVE}/{row['file']}"
        letopis_sprite_five[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_sprite_five)
POVOD_TIME_RECEIPTS='output/album-warm/povod-time-receipts-2026-11-29'
povod_time_receipts={}
povod_time_variations=set()
povod_receipt_variations=set()
time_receipts_manifest=ROOT/POVOD_TIME_RECEIPTS/'manifest.json'
if time_receipts_manifest.is_file():
    for row in json.loads(time_receipts_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{POVOD_TIME_RECEIPTS}/{row['file']}"
        povod_time_receipts[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
        if row['theme']=='Время':povod_time_variations.add(rel)
        if row['theme']=='Чек':povod_receipt_variations.add(rel)
labels.update(povod_time_receipts)
POVOD_CALM_ALBUMS='output/album-warm/povod-calm-albums-2026-11-29'
povod_calm_albums={}
calm_albums_manifest=ROOT/POVOD_CALM_ALBUMS/'manifest.json'
if calm_albums_manifest.is_file():
    for row in json.loads(calm_albums_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{POVOD_CALM_ALBUMS}/{row['file']}"
        povod_calm_albums[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(povod_calm_albums)
POVOD_IDEA_THREE='output/album-warm/povod-idea-three-2026-11-29'
povod_idea_three={}
idea_three_manifest=ROOT/POVOD_IDEA_THREE/'manifest.json'
if idea_three_manifest.is_file():
    for row in json.loads(idea_three_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{POVOD_IDEA_THREE}/{row['file']}"
        povod_idea_three[rel]=f"{row['number']:02d}. {row['title']} ({row['theme']}, вариант {row['variant']})"
labels.update(povod_idea_three)
LETOPIS_SCATTERED_FIVE='output/album-warm/letopis-scattered-five-2026-11-29'
letopis_scattered_five={}
scattered_five_manifest=ROOT/LETOPIS_SCATTERED_FIVE/'manifest.json'
if scattered_five_manifest.is_file():
    for row in json.loads(scattered_five_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_SCATTERED_FIVE}/{row['file']}"
        letopis_scattered_five[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_scattered_five)
LETOPIS_PINTEREST_NEW='output/album-warm/letopis-pinterest-new-2026-11-29'
letopis_pinterest_new={}
pinterest_new_manifest=ROOT/LETOPIS_PINTEREST_NEW/'manifest.json'
if pinterest_new_manifest.is_file():
    for row in json.loads(pinterest_new_manifest.read_text(encoding='utf-8'))['entries']:
        rel=f"{LETOPIS_PINTEREST_NEW}/{row['file']}"
        letopis_pinterest_new[rel]=f"{row['number']:02d}. {row['title']}"
labels.update(letopis_pinterest_new)
for folder in ['assets/collections','assets/medals','assets/professions','assets/collections/people-events-50','assets/collections/photo-concepts-20']:
    d=json.loads((ROOT/folder/'catalog.json').read_text(encoding='utf-8-sig'))
    for row in d.get('items',d.get('assets',[])):
        rel=(pathlib.PurePosixPath(folder)/row['file']).as_posix()
        labels[rel]=row.get('title_ru') or row.get('name') or row.get('id')
def category(path):
    p=path.lower()
    if p in povod_idea_three:return 'Повод: три идеи'
    if p in povod_calm_albums:return 'Повод: спокойные альбомы'
    if p in povod_time_receipts:return 'Повод: время и чеки'
    if p in letopis_pinterest_new:return 'Летопись: новые направления'
    if p in letopis_scattered_five:return 'Летопись: детали между строк'
    if p in letopis_sprite_five:return 'Летопись: двор в миниатюре'
    if p in letopis_panel_five:return 'Летопись: пять историй двора'
    if p in letopis_twenty_more:return 'Летопись: ещё 20 стилистик'
    if p in letopis_thirty:return 'Летопись: 30 стилистик'
    if p in povod_ten_directions:return 'Повод: 50 разных концепций'
    if p in letopis_paper_three:return 'Летопись: бумажные концепты'
    if p in povod_soft_five:return 'Повод: мягкие акценты'
    if p in bright_five:return 'Яркие без аудио'
    if p in occasion_styles:return 'Новые стилистики'
    if p in calm_travel:return 'Спокойные путешествия'
    if p in occasion_sites:return 'Сайты по поводам'
    if p in album_references:return 'Референсы альбомов'
    segments=pathlib.PurePosixPath(p).with_suffix('').parts
    if any(part in ['qa','screens','screenshots','report','codex'] or part.endswith('-qa') or any(token in part for token in ['crop-review','contact','rejected','retake']) for part in segments):return 'Проверочные кадры'
    if p.startswith('assets/stories/mothers-recipe/') or p.startswith('concepts/online-albums/assets/images/recipe-'):return 'Мамин рецепт'
    if pathlib.PurePosixPath(p).suffix in ['.mp4','.webm','.mov']:return 'Видео'
    if pathlib.PurePosixPath(p).suffix in ['.mp3','.wav','.ogg']:return 'Аудио'
    if p.startswith(('concepts/online-albums/','output/album-warm/')):return 'Онлайн-альбомы'
    if p.endswith('.gif'):return 'Анимации'
    if 'people-events-50/' in p or 'photo-concepts-20/' in p:return 'Люди и события'
    if p.startswith(('assets/medals/','assets/professions/','assets/collections/')):return 'PNG и спрайты'
    if p.startswith('research/') and ('/generated/' in p or '/images/' in p):return 'Семейные истории'
    if p.startswith('output/'):return 'Пробы и концепты'
    return 'Медиа сайтов'
def recipe_title(path):
    if category(path)!='Мамин рецепт':return None
    stem=pathlib.PurePosixPath(path).stem
    names={'01':'Готовим вместе','02':'Её рецепт','03':'Мамины руки','04':'Чай после выпечки'}
    return next((title for number,title in names.items() if stem.startswith(number) or stem.startswith('recipe-'+number)),None)
def item_order(item):
    path=item['path'].lower()
    if path in povod_idea_three:return (-17,path)
    if path in povod_calm_albums:return (-15,path)
    if path in povod_time_receipts:return (-13,path)
    if path in letopis_pinterest_new:return (-16,path)
    if path in letopis_scattered_five:return (-14,path)
    if path in letopis_sprite_five:return (-12,path)
    if path in letopis_panel_five:return (-11,path)
    if path in letopis_twenty_more:return (-10,path)
    if path in letopis_thirty:return (-9,path)
    if path in povod_ten_directions:return (-8,path)
    if path in letopis_paper_three:return (-7,path)
    if path in povod_soft_five:return (-6,path)
    if path in bright_five:return (-5,path)
    if path in occasion_styles:return (-4,path)
    if path in calm_travel:return (-3,path)
    if path in occasion_sites:return (-2,path)
    if path in album_references:return (-1,path)
    if item['categories']==['Проверочные кадры']:return (4,path)
    if 'Мамин рецепт' in item['categories']:return (0,path)
    if path.startswith('assets/') or path.startswith(('letopis/','povod/','v3/','letopis-scrapbook/','concepts/')) or (path.startswith('research/') and ('/generated/' in path or '/images/' in path)):return (1,path)
    return (3 if path.startswith(('output/','archive/')) else 2,path)
groups={}; count=0
paths=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode('utf-8').split('\0')
paths+=subprocess.check_output(['git','ls-files','--others','--exclude-standard','-z'],cwd=ROOT).decode('utf-8').split('\0')
paths+=list(album_references)
paths+=list(occasion_sites)
paths+=list(calm_travel)
paths+=list(occasion_styles)
paths+=list(bright_five)
paths+=list(povod_soft_five)
paths+=list(letopis_paper_three)
paths+=list(povod_ten_directions)
paths+=list(letopis_thirty)
paths+=list(letopis_pinterest_new)
paths+=list(letopis_scattered_five)
paths+=list(letopis_sprite_five)
paths+=list(letopis_panel_five)
paths+=list(letopis_twenty_more)
paths+=list(povod_time_receipts)
paths+=list(povod_calm_albums)
paths+=list(povod_idea_three)
paths=sorted(set(p for p in paths if not p.startswith(('open-antigravity-patcher-audit/','assets/album-sprites/'))))
for rel in paths:
    p=ROOT/rel
    if p.suffix.lower() not in ['.png','.jpg','.jpeg','.webp','.gif','.svg','.mp4','.webm','.mov','.mp3','.wav','.ogg'] or not p.is_file():continue
    raw=p.read_bytes(); digest=hashlib.sha256(raw).hexdigest();count+=1
    if digest not in groups:
        kind='video' if p.suffix.lower() in ['.mp4','.webm','.mov'] else 'audio' if p.suffix.lower() in ['.mp3','.wav','.ogg'] else 'image'
        groups[digest]={'path':rel,'url':BASE+urllib.parse.quote(rel,safe='/'),'title':recipe_title(rel) or labels.get(rel,p.stem.replace('-',' ')),'categories':[],'copies':0,'bytes':len(raw),'kind':kind}
    g=groups[digest];g['copies']+=1;c=category(rel)
    if c not in g['categories']:g['categories'].append(c)
    if rel in povod_time_variations and 'Время: 5 вариаций' not in g['categories']:g['categories'].append('Время: 5 вариаций')
    if rel in povod_receipt_variations and 'Чеки: 5 вариаций' not in g['categories']:g['categories'].append('Чеки: 5 вариаций')
    if rel in povod_calm_new and 'Повод: новые спокойные 31-50' not in g['categories']:g['categories'].append('Повод: новые спокойные 31-50')
    if rel in album_variations and 'Новая серия альбомов' not in g['categories']:g['categories'].append('Новая серия альбомов')
    if rel in labels:
        g.update(path=rel,url=BASE+urllib.parse.quote(rel,safe='/'),title=labels[rel])
    if recipe_title(rel):
        g.update(path=rel,url=BASE+urllib.parse.quote(rel,safe='/'),title=recipe_title(rel))
items=sorted(groups.values(),key=item_order)
sites=[('Повод - актуальный','http://127.0.0.1:5174/'),('Летопись - основная',BASE+'letopis/'),('Летопись v3','http://127.0.0.1:5173/'),('Семейный альбом',BASE+'letopis-scrapbook/'),('Альбом и голос',BASE+'v3/letopis-voice/'),('Пять концептов Повода',BASE+'concepts/povod-calm-five/'),('Летопись с анимацией',BASE+'prototypes/letopis-photo-animation/letopis/'),('Каталог 120 историй',BASE+'research/letopis-catalog.html'),('Прежний Повод',BASE+'prototypes/povod-redesign/povod/'),('Сохранённый черновик',BASE+'prototypes/povod-growth-stash/povod/')]
if (ROOT/'concepts/online-albums/index.html').is_file():sites.insert(0,('Онлайн-альбомы - локальный черновик',BASE+'concepts/online-albums/'))
subprocess.run([sys.executable,str(ROOT/'concepts/album-sprites/build_library.py'),'--output',str(OUT/'sprite-library')],check=True)
html='''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Все сайты и материалы - итоговая ветка</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f4ef;color:#222b25;font:16px/1.5 system-ui,sans-serif}header,main{max-width:1480px;margin:auto;padding:28px 36px}header{border-bottom:1px solid #d1d6cc}small{color:#687466}h1{font-size:clamp(26px,4vw,46px);font-weight:550;letter-spacing:-.04em;margin:8px 0}h2{font-size:20px;font-weight:550;margin:28px 0 12px}.sites{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}.sites a{padding:13px 16px;border:1px solid #c4cdbc;text-decoration:none;color:inherit;background:white}.sites a:hover{background:#e5eadf}nav{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}button,input{font:inherit}button{border:1px solid #b8c3b2;background:#fff;padding:9px 13px;color:#263824;cursor:pointer}button.active{background:#344d30;color:white}input{padding:11px 14px;border:1px solid #b8c3b2;max-width:650px;width:100%;background:white}#count{margin:12px 0;color:#60705d}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(225px,1fr));gap:18px}.card{margin:0;background:#fff;border:1px solid #d9ddd4;min-width:0;cursor:zoom-in}.picture{height:240px;background-color:#f8f8f8;background-image:linear-gradient(45deg,#e6e8e4 25%,transparent 25%),linear-gradient(-45deg,#e6e8e4 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e6e8e4 75%),linear-gradient(-45deg,transparent 75%,#e6e8e4 75%);background-size:20px 20px;background-position:0 0,0 10px,10px -10px,-10px 0}.picture img{width:100%;height:100%;object-fit:contain}.caption{padding:12px}.caption strong{font-weight:550;display:block}.caption small{display:block;overflow-wrap:anywhere;font-size:11px;margin-top:5px}#more{display:block;margin:28px auto}dialog{border:0;padding:16px;max-width:96vw;width:1100px;background:#f5f4ef}dialog::backdrop{background:#172017dc}.modaltools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#original{margin-left:auto;color:#243c23}#large{display:block;max-height:75vh;max-width:100%;margin:14px auto;object-fit:contain}#detail{overflow-wrap:anywhere;font-size:13px}@media(max-width:600px){header,main{padding:20px 16px}.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.picture{height:180px}.caption{padding:8px}.caption strong{font-size:13px}}</style>
<style>.grid.album-references{grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr))}.grid.album-references .picture{height:auto;aspect-ratio:3/2}.grid.album-references .caption strong{font-size:16px}[hidden]{display:none!important}.picture video{width:100%;height:100%;object-fit:contain}.picture audio{width:100%;margin-top:80px}#large-video{display:block;max-height:75vh;max-width:100%;margin:14px auto}#large-audio{display:block;width:100%;margin:30px auto}</style>
<style>.grid.album-variations{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.album-variations .picture{height:auto;aspect-ratio:3/2}.grid.album-variations .caption strong{font-size:16px}@media(min-width:1100px){.grid.album-variations{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:650px){.grid.album-variations{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.occasion-sites{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.occasion-sites .picture{height:auto}.grid.occasion-sites .picture img{display:block;height:auto}.grid.occasion-sites .caption strong{font-size:16px}@media(max-width:650px){.grid.occasion-sites{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.calm-travel{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.calm-travel .picture{height:auto}.grid.calm-travel .picture img{display:block;height:auto}.grid.calm-travel .caption strong{font-size:16px}@media(min-width:1100px){.grid.calm-travel{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:650px){.grid.calm-travel{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.occasion-styles{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.occasion-styles .picture{height:auto}.grid.occasion-styles .picture img{display:block;height:auto}.grid.occasion-styles .caption strong{font-size:16px}@media(max-width:650px){.grid.occasion-styles{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.bright-five{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.bright-five .picture{height:auto}.grid.bright-five .picture img{display:block;height:auto}.grid.bright-five .caption strong{font-size:16px}@media(max-width:650px){.grid.bright-five{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.povod-soft-five{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.povod-soft-five .picture{height:auto}.grid.povod-soft-five .picture img{display:block;height:auto}.grid.povod-soft-five .caption strong{font-size:16px}@media(max-width:650px){.grid.povod-soft-five{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-pinterest-new{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-pinterest-new .picture{height:auto}.grid.letopis-pinterest-new .picture img{display:block;height:auto}.grid.letopis-pinterest-new .caption strong{font-size:16px}@media(max-width:650px){.grid.letopis-pinterest-new{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-scattered-five{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-scattered-five .picture{height:auto}.grid.letopis-scattered-five .picture img{display:block;height:auto}.grid.letopis-scattered-five .caption strong{font-size:16px}@media(max-width:650px){.grid.letopis-scattered-five{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-sprite-five{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-sprite-five .picture{height:auto}.grid.letopis-sprite-five .picture img{display:block;height:auto}.grid.letopis-sprite-five .caption strong{font-size:16px}@media(max-width:650px){.grid.letopis-sprite-five{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-panel-five{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-panel-five .picture{height:auto}.grid.letopis-panel-five .picture img{display:block;height:auto}.grid.letopis-panel-five .caption strong{font-size:16px}@media(max-width:650px){.grid.letopis-panel-five{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-twenty-more{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-twenty-more .picture{height:auto}.grid.letopis-twenty-more .picture img{display:block;height:auto}.grid.letopis-twenty-more .caption strong{font-size:16px}@media(min-width:1100px){.grid.letopis-twenty-more{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:650px){.grid.letopis-twenty-more{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-thirty{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-thirty .picture{height:auto}.grid.letopis-thirty .picture img{display:block;height:auto}.grid.letopis-thirty .caption strong{font-size:16px}@media(min-width:1100px){.grid.letopis-thirty{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:650px){.grid.letopis-thirty{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.letopis-paper-three{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.letopis-paper-three .picture{height:auto}.grid.letopis-paper-three .picture img{display:block;height:auto}.grid.letopis-paper-three .caption strong{font-size:16px}@media(max-width:650px){.grid.letopis-paper-three{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.povod-ten-directions{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.povod-ten-directions .picture{height:auto}.grid.povod-ten-directions .picture img{display:block;height:auto}.grid.povod-ten-directions .caption strong{font-size:16px}@media(max-width:650px){.grid.povod-ten-directions{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.povod-time-receipts{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.povod-time-receipts .picture{height:auto}.grid.povod-time-receipts .picture img{display:block;height:auto}.grid.povod-time-receipts .caption strong{font-size:16px}@media(max-width:650px){.grid.povod-time-receipts{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.povod-calm-albums{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.povod-calm-albums .picture{height:auto}.grid.povod-calm-albums .picture img{display:block;height:auto}.grid.povod-calm-albums .caption strong{font-size:16px}@media(max-width:650px){.grid.povod-calm-albums{grid-template-columns:minmax(0,1fr)}}</style>
<style>.grid.povod-idea-three{grid-template-columns:repeat(2,minmax(0,1fr))}.grid.povod-idea-three .picture{height:auto}.grid.povod-idea-three .picture img{display:block;height:auto}.grid.povod-idea-three .caption strong{font-size:16px}@media(max-width:650px){.grid.povod-idea-three{grid-template-columns:minmax(0,1fr)}}</style>
<style>.sprite-library-link{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:88px;margin:22px 0;padding:20px 24px;border:1px solid #c9bca1;background:#f5ecda;color:#253c49;text-decoration:none;overflow-wrap:anywhere}.sprite-library-link strong{font-size:22px;font-weight:550}.sprite-library-link span{font-size:14px;color:#6e684e}.sprite-library-link:hover{background:#efe3cd;border-color:#9c946b}.sprite-library-link:focus-visible{outline:3px solid #53613f;outline-offset:4px}@media(max-width:600px){.sprite-library-link{align-items:flex-start;flex-direction:column;gap:8px;padding:18px 20px}}</style>
<header><small>site/unified-work · локальный просмотр</small><h1>Сайты и все собранные материалы</h1><p>Открой сайт или выбери материал ниже. Нажми на картинку, чтобы увеличить её. GIF воспроизводятся автоматически, видео и аудио запускаются кнопкой.</p><a class="sprite-library-link" href="./sprite-library/"><strong>Спрайты для альбомов</strong><span>12 стилистик + общие детали</span></a><div class="sites" id="sites"></div></header>
<main><h2>Картинки, PNG, видео и аудио</h2><input id="search" type="search" placeholder="Поиск по названию или пути файла" aria-label="Поиск материалов"><nav id="filters"></nav><div id="count" aria-live="polite"></div><p><small>Проверочные кадры и черновики выделены фильтрами; новые файлы появятся после обновления каталога.</small></p><div class="grid" id="grid"></div><button id="more">Показать ещё</button><p><small>Счётчик включает форматы, размеры и проверочные кадры. Точные файловые копии объединены; один сюжет может встречаться в нескольких версиях. Прозрачность PNG видна на клетчатом фоне.</small></p></main>
<dialog id="modal"><div class="modaltools"><button id="close">Закрыть</button><button id="prev">Назад</button><button id="next">Дальше</button><a id="original" target="_blank" rel="noopener">Открыть оригинал</a></div><img id="large" alt=""><video id="large-video" controls playsinline hidden></video><audio id="large-audio" controls hidden></audio><div id="detail"></div></dialog>
<script>const DATA=__DATA__, SITES=__SITES__, SOURCE_COUNT=__COUNT__;
const view=new URLSearchParams(location.search).get('view');const el=id=>document.getElementById(id);let category=view==='povod-idea-three'?'Повод: три идеи':view==='letopis-pinterest-new'?'Летопись: новые направления':view==='povod-calm-albums'?'Повод: спокойные альбомы':view==='letopis-scattered-five'?'Летопись: детали между строк':view==='povod-time-receipts'?'Повод: время и чеки':view==='povod-time'?'Время: 5 вариаций':view==='povod-receipts'?'Чеки: 5 вариаций':view==='letopis-sprite-five'?'Летопись: двор в миниатюре':view==='letopis-panel-five'?'Летопись: пять историй двора':view==='letopis-twenty-more'?'Летопись: ещё 20 стилистик':view==='letopis-thirty'?'Летопись: 30 стилистик':view==='povod-calm-new'?'Повод: новые спокойные 31-50':['povod-ten-directions','povod-directions'].includes(view)?'Повод: 50 разных концепций':view==='letopis-paper-three'?'Летопись: бумажные концепты':view==='povod-soft-five'?'Повод: мягкие акценты':view==='bright-five'?'Яркие без аудио':view==='occasion-styles'?'Новые стилистики':view==='calm-travel'?'Спокойные путешествия':view==='occasion-sites'?'Сайты по поводам':view==='album-variations'?'Новая серия альбомов':view==='album-references'?'Референсы альбомов':'Все',filtered=[],limit=80,selected=0;
for(const [title,url] of SITES){let a=document.createElement('a');a.textContent=title;a.href=url;a.target='_blank';a.rel='noopener';el('sites').append(a)}
const categories=['Все',...new Set(DATA.flatMap(x=>x.categories))];for(const c of categories){let b=document.createElement('button');b.textContent=c;b.dataset.category=c;b.onclick=()=>{category=c;limit=80;render()};el('filters').append(b)}
function render(){el('grid').classList.toggle('povod-idea-three',category==='Повод: три идеи');el('grid').classList.toggle('letopis-pinterest-new',category==='Летопись: новые направления');el('grid').classList.toggle('povod-calm-albums',category==='Повод: спокойные альбомы');el('grid').classList.toggle('letopis-scattered-five',category==='Летопись: детали между строк');el('grid').classList.toggle('povod-time-receipts',['Повод: время и чеки','Время: 5 вариаций','Чеки: 5 вариаций'].includes(category));el('grid').classList.toggle('letopis-sprite-five',category==='Летопись: двор в миниатюре');el('grid').classList.toggle('letopis-panel-five',category==='Летопись: пять историй двора');el('grid').classList.toggle('letopis-twenty-more',category==='Летопись: ещё 20 стилистик');el('grid').classList.toggle('letopis-thirty',category==='Летопись: 30 стилистик');el('grid').classList.toggle('povod-ten-directions',['Повод: 50 разных концепций','Повод: новые спокойные 31-50'].includes(category));el('grid').classList.toggle('letopis-paper-three',category==='Летопись: бумажные концепты');el('grid').classList.toggle('povod-soft-five',category==='Повод: мягкие акценты');el('grid').classList.toggle('bright-five',category==='Яркие без аудио');el('grid').classList.toggle('occasion-styles',category==='Новые стилистики');el('grid').classList.toggle('calm-travel',category==='Спокойные путешествия');el('grid').classList.toggle('occasion-sites',category==='Сайты по поводам');el('grid').classList.toggle('album-references',category==='Референсы альбомов');el('grid').classList.toggle('album-variations',category==='Новая серия альбомов');let q=el('search').value.toLocaleLowerCase();filtered=DATA.filter(x=>(category==='Все'||x.categories.includes(category))&&(!q||(x.title+' '+x.path).toLocaleLowerCase().includes(q)));for(const b of el('filters').children)b.classList.toggle('active',b.dataset.category===category);el('grid').replaceChildren();for(const [i,x] of filtered.slice(0,limit).entries()){let f=document.createElement('figure');f.className='card';f.tabIndex=0;let p=document.createElement('div');p.className='picture';let media=document.createElement(x.kind==='image'?'img':x.kind);media.src=x.url;if(x.kind==='image'){media.alt=x.title;media.loading='lazy'}else{media.controls=true;media.preload='none';if(x.kind==='video'){media.muted=true;media.playsInline=true}}p.append(media);let cap=document.createElement('figcaption');cap.className='caption';let title=document.createElement('strong');title.textContent=x.title;let path=document.createElement('small');path.textContent=x.path;cap.append(title,path);f.append(p,cap);f.onclick=e=>{if(!e.target.closest('video,audio'))open(i)};f.onkeydown=e=>{if(e.key==='Enter'&&e.target===f)open(i)};el('grid').append(f)}el('count').textContent=`Найдено ${filtered.length}. Показано ${Math.min(limit,filtered.length)} · Всего ${DATA.length} различающихся медиафайлов из ${SOURCE_COUNT} файлов.`;el('more').hidden=limit>=filtered.length}
function stop(){el('large-video').pause();el('large-audio').pause()}
function open(i){stop();selected=(i+filtered.length)%filtered.length;let x=filtered[selected];el('large').hidden=x.kind!=='image';el('large-video').hidden=x.kind!=='video';el('large-audio').hidden=x.kind!=='audio';let target=el(x.kind==='image'?'large':x.kind==='video'?'large-video':'large-audio');target.src=x.url;if(x.kind==='image')target.alt=x.title;el('original').href=x.url;el('detail').textContent=x.title+' · '+x.path+(x.copies>1?' · Встречается в '+x.copies+' местах':'');if(!el('modal').open)el('modal').showModal()}
el('search').oninput=()=>{limit=80;render()};el('more').onclick=()=>{limit+=80;render()};el('close').onclick=()=>el('modal').close();el('modal').onclose=stop;el('prev').onclick=()=>open(selected-1);el('next').onclick=()=>open(selected+1);el('modal').onkeydown=e=>{if(e.key==='ArrowLeft')open(selected-1);if(e.key==='ArrowRight')open(selected+1)};render();</script></html>'''
html=html.replace('__DATA__',json.dumps(items,ensure_ascii=False).replace('</','<\\/')).replace('__SITES__',json.dumps(sites,ensure_ascii=False)).replace('__COUNT__',str(count))
(OUT/'index.html').write_text(html,encoding='utf-8')
counts={kind:sum(x['kind']==kind for x in items) for kind in ['image','video','audio']}
(OUT/'index-summary.json').write_text(json.dumps({'branch':'site/unified-work','media_files':count,'unique_media':len(items),'kinds':counts,'site_links':len(sites)},indent=2),encoding='utf-8')
print(json.dumps({'files':count,'unique':len(items),'kinds':counts,'sites':len(sites)}))

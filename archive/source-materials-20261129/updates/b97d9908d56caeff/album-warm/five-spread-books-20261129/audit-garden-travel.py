import hashlib
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).parent
BASE = ROOT / 'concepts/online-albums/styles/assets/book-pages-20261129'
state_path = OUT / 'garden-travel-state.json'
state = json.loads(state_path.read_text(encoding='utf-8'))
mapping = json.loads((OUT / 'garden-travel-copy-map.json').read_text(encoding='utf-8'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
assert len(mapping) == len(state['entries']) == 40
assert len({r['id'] for r in mapping}) == 40
albums = sorted({r['albumId'] for r in state['entries']})
for album_id in albums:
    p = BASE / 'prompts' / (album_id + '.json')
    d = json.loads(p.read_text(encoding='utf-8'))
    assert d['albumId'] == album_id and len(d['entries']) == 4
    assert [r['page'] for r in d['entries']] == [2, 3, 4, 5]
    for r in d['entries']:
        assert r['accepted'] is True and r['fictional_people'] is True
        assert "NEW PAGE TITLE: '" + r['title'] + "'" in r['prompt']
        assert not Path(r['source']).is_absolute()
        assert all((ROOT / ref).is_file() for ref in r['references'])
        assert '\u2014' not in json.dumps(r, ensure_ascii=False) and '\u2013' not in json.dumps(r, ensure_ascii=False)
for r in mapping:
    source, copied = Path(r['defaultSource']), ROOT / r['projectPath']
    digest = sha(copied)
    assert source.is_file() and sha(source) == digest
    record = next(e for e in state['entries'] if e['id'] == r['id'])
    assert record['accepted'] and record['sha256'] == digest
    with Image.open(copied) as im:
        im.load()
        assert im.format == 'PNG' and im.size == (1536, 1024)
protected = json.loads((OUT / 'baseline.json').read_text(encoding='utf-8'))['protectedFiles']
first_refs = [r for r in protected if any(r['path'] == 'concepts/online-albums/styles/assets/art-20261129/originals/' + album_id + '.png' for album_id in albums)]
assert len(first_refs) == 10
assert all(sha(ROOT / r['path']) == r['sha256'] for r in first_refs)
assert len({r['sha256'] for r in state['entries']}) == 40
state['checks'] = {'acceptedPngs':40,'pngDimensions':'1536x1024','byteIdenticalToBuiltInOutput':40,'metadataTitlesAndRelativeReferences':40,'protectedFirstOriginalsUnchanged':10,'fivePageContactSheets':10,'visualReview':'Each output inspected individually; every five-page contact inspected. This is GPT art review, not user approval or browser QA.'}
state_path.write_text(json.dumps(state, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'checks':state['checks'],'stateSha256':sha(state_path),'totalSourceBytes':sum(r['bytes'] for r in state['entries'])},ensure_ascii=True))

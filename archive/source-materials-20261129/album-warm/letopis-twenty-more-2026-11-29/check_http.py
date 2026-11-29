import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
manifest = json.loads((HERE / 'manifest.json').read_text(encoding='utf-8'))
base = 'http://127.0.0.1:8793/output/album-warm/letopis-twenty-more-2026-11-29/'
checks = []
for row in manifest['entries']:
    with urlopen(base + row['file'], timeout=15) as response:
        data = response.read()
        digest = hashlib.sha256(data).hexdigest()
        assert response.status == 200 and digest == row['sha256']
        checks.append({'number': row['number'], 'status': response.status, 'sha256': digest})
with urlopen(base + 'letopis-20-more-concepts.zip', timeout=30) as response:
    data = response.read()
    assert response.status == 200
    assert data == (HERE / 'letopis-20-more-concepts.zip').read_bytes()
with urlopen('http://127.0.0.1:8794/?view=letopis-twenty-more', timeout=15) as response:
    html = response.read().decode('utf-8')
    assert response.status == 200
scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
assert len(scripts) == 1
script_path = HERE / 'catalog-inline-check.js'
script_path.write_text(scripts[0], encoding='utf-8')
subprocess.run(['node', '--check', str(script_path)], check=True)
data_match = re.search(r'const DATA=(.*?), SITES=', scripts[0], re.S)
catalog = json.loads(data_match[1])
selected = [x for x in catalog if 'Летопись: ещё 20 стилистик' in x['categories']]
assert len(selected) == 20
assert [int(x['title'][:2]) for x in selected] == list(range(31, 51))
report = {'date': '2026-11-29', 'images': checks, 'zipHttp200AndIdentical': True,
          'catalogHttp200': True, 'inlineJsSyntax': 'PASS', 'newCategoryCount': len(selected)}
(HERE / 'http-qa.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({key: value for key, value in report.items() if key != 'images'}, ensure_ascii=False))

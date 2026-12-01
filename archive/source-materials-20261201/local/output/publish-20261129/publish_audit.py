import ast
import hashlib
import json
import pathlib
import re
import subprocess
import sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
STAGED = '--staged' in sys.argv
def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

if STAGED:
    names = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').decode('utf-8').split('\0')
else:
    names = git('diff', 'HEAD', '--name-only', '--diff-filter=ACMR', '-z').decode('utf-8').split('\0')
    names += git('ls-files', '--others', '--exclude-standard', '-z').decode('utf-8').split('\0')
names = sorted(set(filter(None, names)))
issues = []
counts = {'files': len(names), 'json': 0, 'javascript': 0, 'python': 0, 'png': 0, 'bytes': 0}
patterns = {
    'github-token': re.compile(r'(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})'),
    'api-secret': re.compile(r'\bsk-[A-Za-z0-9_-]{24,}'),
    'aws-key': re.compile(r'\bAKIA[A-Z0-9]{16}\b'),
    'telegram-bot-token': re.compile(r'\b[0-9]{7,12}:[A-Za-z0-9_-]{30,}\b'),
    'private-key': re.compile(r'-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----'),
    'personal-path': re.compile(r'(?i)(?:[a-z]:[\\/]+Users[\\/]+|/Users/[^/\s]+/|/home/[^/\s]+/)'),
    'long-dash': re.compile('[\u2013\u2014]'),
}
text_suffixes = {'.md', '.json', '.js', '.mjs', '.css', '.html', '.py', '.svg', '.txt', '.yml', '.yaml'}
for name in names:
    local = ROOT / name
    raw = git('show', ':' + name) if STAGED else local.read_bytes()
    counts['bytes'] += len(raw)
    if len(raw) >= 100 * 1024 * 1024:
        issues.append({'file': name, 'rule': '100-MiB-file'})
    if any(part in {'.env', 'node_modules', '__pycache__', '.taste-skill'} for part in pathlib.PurePosixPath(name).parts):
        issues.append({'file': name, 'rule': 'local-service-file'})
    suffix = local.suffix.lower()
    if suffix in text_suffixes:
        text = raw.decode('utf-8-sig')
        for rule, pattern in patterns.items():
            match = pattern.search(text)
            if match:
                issues.append({'file': name, 'rule': rule, 'line': text.count('\n', 0, match.start()) + 1})
        if suffix == '.json':
            json.loads(text)
            counts['json'] += 1
        elif suffix == '.py':
            ast.parse(text)
            counts['python'] += 1
        elif suffix in {'.js', '.mjs'}:
            result = subprocess.run(['node', '--check', str(local)], cwd=ROOT, capture_output=True, text=True)
            if result.returncode:
                issues.append({'file': name, 'rule': 'javascript-syntax'})
            counts['javascript'] += 1
    elif suffix == '.png':
        with Image.open(local) as image:
            image.verify()
        counts['png'] += 1

for folder in ['research/letopis-paper-concepts-2026-11-29', 'research/letopis-thirty-styles-2026-11-29']:
    manifest_path = folder + '/manifest.json'
    manifest = json.loads((git('show', ':' + manifest_path) if STAGED else (ROOT / manifest_path).read_bytes()).decode('utf-8'))
    for item in manifest['entries']:
        relative = folder + '/' + item['file']
        raw = git('show', ':' + relative) if STAGED else (ROOT / relative).read_bytes()
        if hashlib.sha256(raw).hexdigest() != item['sha256']:
            issues.append({'file': relative, 'rule': 'manifest-sha256'})
    for reference in manifest['origin']['sourceImages']:
        if not (ROOT / folder / reference).resolve().is_file():
            issues.append({'file': manifest_path, 'rule': 'source-reference'})
    readme = (ROOT / folder / 'README.md').read_text(encoding='utf-8')
    for target in re.findall(r'\]\(([^)#]+)\)', readme):
        if '://' not in target and not (ROOT / folder / target).is_file():
            issues.append({'file': folder + '/README.md', 'rule': 'broken-local-link'})

print(json.dumps({'staged': STAGED, 'counts': counts, 'issues': issues}, ensure_ascii=False))
sys.exit(bool(issues))

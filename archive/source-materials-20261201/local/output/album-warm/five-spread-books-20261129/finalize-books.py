from pathlib import Path
import hashlib
import json
import re
from datetime import datetime, timezone

root = Path.cwd()
base = root / 'concepts/online-albums/styles'
out = root / 'output/album-warm/five-spread-books-20261129'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
read = lambda p: json.loads(p.read_text(encoding='utf-8'))
write = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
runtime_path = out / 'qa-final/results.json'
runtime = read(runtime_path)
assert runtime['status'] == 'PASS' and len(runtime['checks']) == 103 and not runtime['failures']
assert not [p for p, h in runtime['sourceHashes'].items() if sha(root / p) != h]
assert runtime['sourceHashes'] == runtime['sourceHashesAfter']
assert sha(root / runtime['baselineSnapshot']['path']) == runtime['baselineSnapshot']['sha256']
assert all(sha(root / p['path']) == p['sha256'] for p in runtime['baselineSnapshot']['protectedFiles'])
manifest = read(base / 'assets-manifest.json')
assert manifest['complete'] and manifest['readySpreadCount'] == 200 and manifest['readyAlbumCount'] == 40

visual_path = out / 'animation-visual-review.json'
visual = read(visual_path)
assert str(visual.get('status', '')).upper() == 'PASS'
assert not re.search(r'[A-Za-z]:[/\\]+Users|/Users/', json.dumps(visual))
frames = sorted((out / 'qa-final/previews').glob('turn-*.png'))
assert len(frames) == 48
animation = {
    'schemaVersion': 1, 'date': '2026-11-29', 'status': 'PASS', 'userApproval': False,
    'scope': 'Visual comparison of48 paused frames: two representative books, two directions, two viewport widths, six moments; not a physical paper simulation test',
    'reviewer': 'Codex GPT project_album_context', 'sourceReceipt': visual,
    'receiptArtifact': visual_path.relative_to(root).as_posix(), 'receiptSha256': sha(visual_path),
    'frameHashes': {p.relative_to(root).as_posix(): sha(p) for p in frames},
    'rootSpotChecks': ['first-stitches next25/49/75 desktop1440', 'courtyard-blue prev51 mobile375', 'Final real IAB forward turn, mobile zoom and zoom reset'],
    'limitations': ['GPT visual review is not user approval', 'Normal-motion paused frames cover two representative materials; all40 books have runtime page-state coverage']
}
write(base / 'qa/animation-review.json', animation)
results_path = base / 'qa/RESULTS.md'
results_text = results_path.read_text(encoding='utf-8')
results_text = results_text.replace('\u041e\u0442\u0434\u0435\u043b\u044c\u043d\u043e \u043f\u0440\u043e\u0432\u0435\u0440\u044f\u044e\u0442\u0441\u044f', '\u041e\u0442\u0434\u0435\u043b\u044c\u043d\u043e \u043f\u0440\u043e\u0432\u0435\u0440\u0435\u043d\u044b \u0432\u0441\u0435 48')
results_path.write_text(results_text, encoding='utf-8')
archive_path = base / 'qa/SINGLE-SPREAD-RESULTS.md'
archive_path.write_text(archive_path.read_text(encoding='utf-8').replace('(verification.json)', '(SINGLE-SPREAD-verification.json)'), encoding='utf-8')
jev = read(out / 'jev-review.json')
assert sha(root / jev['plan']) == jev['planSha256']
reviews = ['qa/artwork-review.json', 'qa/code-review.json', 'qa/animation-review.json']
doc_paths = ['HANDOFF.md', 'HANDOFF_HISTORY.md', 'concepts/online-albums/README.md', 'concepts/online-albums/styles/README.md', 'concepts/online-albums/styles/qa/RESULTS.md']
verification = {
    'schemaVersion': 3, 'status': 'PASS', 'date': '2026-11-29',
    'branch': runtime['branch'], 'head': runtime['head'], 'startingHead': 'f9de8b63c27c317242d5aba712fc7efbcb6b2994',
    'versionScope': 'Current tracked, unstaged and new task files; exact bytes bound by sourceHashes. Shared HEAD included a parallel in-progress snapshot.',
    'strictPreparation': {'command': 'python concepts/online-albums/styles/prepare_books.py --extra-count 10', 'albums': 40, 'spreads': 200, 'mode': 'complete', 'sourcePngPreserved': True},
    'runtime': {'startedAt': runtime['startedAt'], 'finishedAt': runtime['finishedAt'], 'browser': runtime['browser'], 'checks': 103, 'failed': 0, 'openings': 80, 'spreadStates': 400, 'registeredImages': 600, 'mobileZoomStates': 200, 'screenshots': 78, 'pausedTurnFrames': 48, 'viewports': runtime['viewports'], 'checkResults': [{'name': x['name'], 'status': x['status']} for x in runtime['checks']]},
    'unexpectedEvents': {k: len(runtime[k]) for k in ['consoleErrors', 'warnings', 'badResponses', 'failedRequests', 'externalRequests', 'networkWrites', 'webSockets', 'storageWrites']},
    'expectedResourceFaultEvents': len(runtime['expectedResourceFaults']),
    'resultsArtifact': runtime_path.relative_to(root).as_posix(), 'resultsSha256': sha(runtime_path),
    'sourceHashes': runtime['sourceHashes'], 'sourceHashesAfter': runtime['sourceHashesAfter'],
    'baselineSnapshot': runtime['baselineSnapshot'], 'currentBytesRecheckedAt': datetime.now(timezone.utc).isoformat(),
    'reviews': [{'projectPath': (base / p).relative_to(root).as_posix(), 'sha256': sha(base / p)} for p in reviews],
    'documentationHashes': {p: sha(root / p) for p in doc_paths},
    'rootIab': {'status': 'PASS', 'viewports': [1440, 375], 'scenarios': ['Final40-book gallery', 'Retro filter10', 'New retro album page1->2->3', 'Mobile split-leaf zoom', 'Page transition resets zoom', 'Separate album/page counters', 'No console error/warn', 'Viewport reset and deliverable tab retained']},
    'additionalChecks': ['node --check for atlas.js,book-turn.js,concepts.js,book-pages.js,qa/check_books.mjs', 'python -m py_compile prepare_books.py', 'git diff --check', 'Negative sourceSHA fixture rejects before decode/encode'],
    'planReview': {'backend': 'codex-gpt-via-cli', 'plan': jev['plan'], 'planSha256': jev['planSha256'], 'finalizeScore': 0.99, 'scope': 'Advisory approval of reviewed plan only'},
    'limitations': ['Fictional generated demonstration collages, not client media or an editable photo service', 'Perspective turn uses a flat two-sided leaf, not physical curvature simulation', 'Edge runtime and separate IAB spot checks; Safari/Firefox/print/PDF not checked', 'GPT art review is not user approval', 'No commit,push or deploy performed by this task']
}
write(base / 'qa/verification.json', verification)
write(out / 'STATE.json', {
    'task': 'album-five-spreads-retro-20261129', 'status': 'COMPLETE', 'branch': runtime['branch'], 'head': runtime['head'],
    'scope': {'albums': 40, 'spreadsPerAlbum': 5, 'totalSpreads': 200, 'newRetroAlbums': 10, 'newSourcePng': 170, 'reusedFirstSpreads': 30},
    'decisions': ['Keep30accepted first-spread source/full/small bytes', 'Separate page controls from album controls', 'Stationary cover and two-sided moving leaf', 'All work local, no publication'],
    'paths': ['concepts/online-albums/styles/README.md', 'concepts/online-albums/styles/assets-manifest.json', 'concepts/online-albums/styles/qa/RESULTS.md', 'concepts/online-albums/styles/qa/verification.json', 'HANDOFF.md'],
    'checks': {'runtime': '103PASS0FAIL,400states,600images,644stableSHA,140protected', 'artwork': '200source review bindings and40five-page comparisons', 'animation': '48paused frames reviewed independently', 'rootIab': '1440/375 final retro collection and zoom/turn'},
    'verificationSha256': sha(base / 'qa/verification.json'), 'nextStep': 'User chooses preferred album styles from the complete local collection'
})
print(json.dumps({'status': 'PASS', 'sourceHashes': len(runtime['sourceHashes']), 'protected': len(runtime['baselineSnapshot']['protectedFiles']), 'verificationSha256': sha(base / 'qa/verification.json')}))

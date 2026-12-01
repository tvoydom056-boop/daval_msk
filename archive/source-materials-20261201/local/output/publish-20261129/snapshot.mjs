import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = process.cwd();
const destination = path.join(root, 'output/publish-20261129/repository');
const list = (...args) => execFileSync('git', args, {cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const files = [...new Set([...list('diff','--name-only','-z','HEAD'),...list('ls-files','--others','--exclude-standard','-z')])];
const sha = value => createHash('sha256').update(value).digest('hex');
const entries = [];
for (const file of files) {
  const source = path.join(root,file);
  if (!fs.statSync(source).isFile()) throw new Error(`Unexpected non-file: ${file}`);
  const bytes = fs.readFileSync(source);
  const target = path.join(destination,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,bytes);
  entries.push({path:file,bytes:bytes.length,sha256:sha(bytes)});
}
const changed = entries.filter(e => sha(fs.readFileSync(path.join(root,e.path))) !== e.sha256).map(e=>e.path);
const result = {capturedAt:new Date().toISOString(),head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),entries,changedDuringCapture:changed};
fs.writeFileSync(path.join(root,'output/publish-20261129/snapshot.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({files:entries.length,bytes:entries.reduce((s,e)=>s+e.bytes,0),changedDuringCapture:changed}));
if(changed.length) process.exitCode=1;

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = process.cwd();
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const paths = [...new Set([...git('diff', '--name-only', '-z', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard', '-z')])].filter(p => fs.statSync(path.join(root, p)).isFile());
const textFiles = paths.filter(p => /\.(md|txt|json|html|css|js|mjs|py|svg)$/.test(p) || path.basename(p) === '.gitignore');
const patterns = {
  personalPath: /(?:[A-Za-z]:[\\/](?:Users|home)[\\/]|(?:^|[\s"'(])\/(?:Users|home)\/)/gm,
  privateUrl: /(?:https?:\/\/[^\s"'<>]*(?:share|preview)[^\s"'<>]*[?&](?:token|key|auth|signature)=|https?:\/\/chatgpt\.com\/[^\s"'<>]*)/gi,
  credential: /(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{25,}|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|\b\d{8,12}:[A-Za-z0-9_-]{30,})/g,
  dash: /[\u2013\u2014]/g,
};
const findings = [];
for (const file of textFiles) {
  const content = fs.readFileSync(path.join(root, file), 'utf8');
  for (const [kind, pattern] of Object.entries(patterns)) {
    const matches = [...content.matchAll(pattern)];
    if (matches.length) findings.push({file, kind, count: matches.length, lines: [...new Set(matches.map(m => content.slice(0, m.index).split('\n').length))].slice(0, 12)});
  }
  if (file.endsWith('.json')) { try { JSON.parse(content); } catch (e) { findings.push({file, kind: 'invalidJson', message: e.message}); } }
}
const report = { files: paths.length, textFiles: textFiles.length, bytes: paths.reduce((s,p)=>s+fs.statSync(path.join(root,p)).size,0), findings };
fs.mkdirSync(path.join(root,'output/publish-20261129'),{recursive:true});
fs.writeFileSync(path.join(root,'output/publish-20261129/audit.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));

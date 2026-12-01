import json
import subprocess

def git(*args):
    return subprocess.check_output(['git',*args],encoding='utf-8').strip()

branch=git('branch','--show-current')
head=git('rev-parse','HEAD')
assert branch=='site/album-collage-trials',branch
assert not git('status','--porcelain=v1','-uall'),'Working tree is not clean'
upstream=git('rev-parse','--abbrev-ref','--symbolic-full-name','@{u}')
assert upstream=='origin/'+branch,upstream
remote=git('ls-remote','--exit-code','origin','refs/heads/'+branch).split()[0]
assert remote==head,(head,remote)
print(json.dumps({'branch':branch,'localCommit':head,'remoteCommit':remote,'upstream':upstream,'workingTree':'clean'}))

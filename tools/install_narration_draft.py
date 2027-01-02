#!/usr/bin/env python3
"""Install a technically checked, explicitly selected narration draft only."""
from __future__ import annotations
import argparse, json, math, re, shutil, subprocess
from pathlib import Path
from local_narration import sha, digest, script_for, seconds


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('manifest',type=Path)
    p.add_argument('--site',type=Path,required=True)
    p.add_argument('--story',required=True,help='Exact story ID to install')
    approval=p.add_mutually_exclusive_group(required=True)
    approval.add_argument('--accept-live-pilot',action='store_true',help='Owner explicitly requested this live audition')
    approval.add_argument('--approved-listening',action='store_true',help='Every scene and reference voice has been approved')
    a=p.parse_args()
    data=json.loads(a.manifest.read_text(encoding='utf-8'))
    assert re.fullmatch(r'[a-z0-9-]+',a.story) and data['story']==a.story, 'Manifest does not match explicitly selected story'
    assert data['settings']['engine']=='SILMA TTS'
    meta=data['narration']; filename=Path(meta['src']).name
    assert meta['src']=='assets/audio/'+filename and re.fullmatch(re.escape(a.story)+r'-local-[0-9a-f]{12}\.m4a',filename)
    audio=a.manifest.parent/filename
    assert sha(audio)==data['audio_sha256'] and audio.stat().st_size>1000 and filename.endswith(data['audio_sha256'][:12]+'.m4a')
    src=a.site/'stories.js'; raw=src.read_text(encoding='utf-8')
    m=re.search(r'window\.STORIES\s*=\s*(\[.*\])\s*;\s*$',raw,re.S)
    assert m,'Unexpected stories.js format'
    stories=json.loads(m[1]); story=next(s for s in stories if s['id']==a.story)
    starts=meta['starts']; count=len(story['scenes'])
    assert len(starts)==count and count>0 and starts[0]==0 and all(math.isfinite(x) for x in starts)
    assert all(y>x for x,y in zip(starts,starts[1:])) and starts[-1]<meta['duration']
    assert abs(seconds(audio)-meta['duration'])<0.1
    for i in range(1,count+1):
        scene=json.loads((a.manifest.parent/f'scene-{i:02d}.json').read_text(encoding='utf-8'))
        assert scene['text_sha256']==digest(script_for(story,i)),f'Scene {i} script has changed'
        assert scene['settings']==data['settings'],f'Scene {i} voice settings mismatch'
        end=starts[i] if i<count else meta['duration']
        assert abs(end-starts[i-1]-scene['duration']-(0.65 if i<count else 0))<0.11
    subprocess.run(['ffmpeg','-v','error','-i',str(audio),'-f','null','-'],check=True)
    index=a.site/'index.html'; html=index.read_text(encoding='utf-8')
    html2,n=re.subn(r'(stories\.js\?v=)([0-9]+)',lambda m:m[1]+str(int(m[2])+1),html,count=1)
    assert n==1,'Expected cache-busting version'
    story['narration']=meta
    dest=a.site/meta['src']; dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(audio,dest)
    src.write_text(raw[:m.start(1)]+json.dumps(stories,ensure_ascii=False,indent=2)+raw[m.end(1):],encoding='utf-8')
    index.write_text(html2,encoding='utf-8')
    print(f'Prepared {dest}: {dest.stat().st_size} bytes, {meta["duration"]:.3f}s; {count} cue starts. Local draft installed. Confirm the requested approval mode and review before committing.')

if __name__=='__main__': main()

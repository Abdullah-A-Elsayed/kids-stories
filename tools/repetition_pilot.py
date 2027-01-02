#!/usr/bin/env python3
"""Controlled SILMA experiment; all output is draft-only, not a site installer."""
import argparse
import json
from pathlib import Path
import re
import sys
import local_narration as n

VARIANTS = {
    "faster": (0.85, False),
    "single-pass": (0.72, True),
    "single-pass-faster": (0.85, True),
}

def render(args):
    speed, single = VARIANTS[args.variant]
    story = n.story_from_file("mercy-to-animals")
    text = n.script_for(story, args.scene)
    # Experimental: keep one complete scene only for a modest-length test
    # so the official 120-character heuristic can be compared in isolation.
    if single and len(text) > 240:
        raise ValueError("Single-pass pilot limited to 240 characters")
    settings = argparse.Namespace(story="mercy-to-animals", scene=args.scene,
        demo_voice=True, reference_audio=None, reference_text_file=None,
        cache_dir=n.DEFAULT_CACHE, download_models=True, work_dir=args.output/args.variant,
        device="cpu", speed=speed, steps=32, seed=42007, force=True)
    n.prepare_models(settings.cache_dir, True)
    settings.download_models = False
    if single:
        from silma_tts.infer import utils_infer
        original=utils_infer.chunk_text
        utils_infer.chunk_text=lambda text,max_chars=120:[text.strip()]
        try:
            n.render(settings)
        finally:
            utils_infer.chunk_text=original
    else:
        n.render(settings)
    folder=settings.work_dir/"mercy-to-animals"
    n.dump(folder/f"scene-{args.scene:02d}-experiment.json",{
        "variant":args.variant,"scene":args.scene,"speed":speed,
        "single_pass":single,"status":"experimental-no-publication",
    })

def tokens(text):
    text=re.sub(r"[\u064b-\u065f\u0670\u0640]", "", text)
    text=re.sub("[أإآٱ]","ا",text).replace("ى","ي")
    return re.findall(r"[\u0621-\u064a]+",text)

def align(ref,hyp):
    # Unit-cost Levenshtein with explicit insertions/deletions/substitutions.
    d=[[0]*(len(hyp)+1) for _ in range(len(ref)+1)]
    for i in range(len(ref)+1):d[i][0]=i
    for j in range(len(hyp)+1):d[0][j]=j
    for i in range(1,len(ref)+1):
        for j in range(1,len(hyp)+1):
            d[i][j]=min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(ref[i-1]!=hyp[j-1]))
    i,j=len(ref),len(hyp); edits=[]
    while i or j:
        if i and j and d[i][j]==d[i-1][j-1]+(ref[i-1]!=hyp[j-1]):
            if ref[i-1]!=hyp[j-1]:edits.append({"op":"sub","expected":ref[i-1],"heard":hyp[j-1],"word_index":j-1})
            i-=1;j-=1
        elif j and d[i][j]==d[i][j-1]+1:
            edits.append({"op":"insert","heard":hyp[j-1],"word_index":j-1});j-=1
        else:
            edits.append({"op":"delete","expected":ref[i-1],"reference_index":i-1});i-=1
    return {"word_errors":d[-1][-1],"reference_words":len(ref),"edits":list(reversed(edits))}

def qa(args):
    from faster_whisper import WhisperModel
    # Local CPU speech recognition, Arabic, no text prompt so no leakage from target.
    model=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=4)
    story=n.story_from_file("mercy-to-animals")
    reports=[]
    for clip in sorted(args.input.rglob("scene-*.mp3")):
        m=re.fullmatch(r"scene-(\d+)\.mp3",clip.name)
        if not m:continue
        scene=int(m[1]); expected=n.script_for(story,scene)
        segments,_=model.transcribe(str(clip),language="ar",beam_size=5,
            word_timestamps=True,condition_on_previous_text=False,vad_filter=False)
        segments=list(segments)
        heard=" ".join(s.text.strip() for s in segments)
        words=[{"text":w.word,"start":round(w.start,3),"end":round(w.end,3)}
               for s in segments for w in (s.words or [])]
        report={"clip":str(clip.relative_to(args.input)),"scene":scene,
                "expected":expected,"asr_text":heard,"duration":n.seconds(clip),
                "comparison":align(tokens(expected),tokens(heard)),"word_timestamps":words}
        reports.append(report);print(json.dumps(report,ensure_ascii=False),flush=True)
    if not reports:raise ValueError("No pilot MP3 files available for QA")
    n.dump(args.output,{"status":"ASR is a screening signal, not proof of pronunciation or syllable-level fluency",
                       "results":reports})

def main():
    p=argparse.ArgumentParser();s=p.add_subparsers(dest="command",required=True)
    r=s.add_parser("render");r.add_argument("--scene",type=int,required=True)
    r.add_argument("--variant",choices=VARIANTS,required=True)
    r.add_argument("--output",type=Path,default=Path("repetition-out"))
    q=s.add_parser("qa");q.add_argument("--input",type=Path,required=True)
    q.add_argument("--output",type=Path,required=True)
    a=p.parse_args();(render if a.command=="render" else qa)(a)

if __name__=="__main__":main()

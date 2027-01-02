#!/usr/bin/env python3
"""Local ASR QA with explicit FFmpeg decoding (no PyAV API dependency)."""
import argparse,json,re
from pathlib import Path
import local_narration as n
from repetition_pilot import tokens,align

def qa(args):
    from faster_whisper import WhisperModel
    import numpy as np
    import subprocess
    # Local CPU speech recognition, Arabic, no text prompt so no leakage from target.
    model=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=4)
    story=n.story_from_file("mercy-to-animals")
    reports=[]
    for clip in sorted(args.input.rglob("scene-*.mp3")):
        m=re.fullmatch(r"scene-(\d+)\.mp3",clip.name)
        if not m:continue
        scene=int(m[1]); expected=n.script_for(story,scene)
        audio=np.frombuffer(subprocess.check_output(["ffmpeg","-v","error","-i",str(clip),"-f","f32le","-ac","1","-ar","16000","-"]),dtype="<f4").copy()
        segments,_=model.transcribe(audio,language="ar",beam_size=5,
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

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--input",type=Path,required=True);p.add_argument("--output",type=Path,required=True);qa(p.parse_args())

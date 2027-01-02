"""Offline, dependency-free timing and validation tests (no TTS inference)."""
import argparse
from array import array
import json
import math
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch

import local_narration as n


class NarrationTests(unittest.TestCase):
    def test_pilot_source(self):
        s = n.story_from_file("mercy-to-animals")
        self.assertEqual(len(s["scenes"]), 12)
        self.assertIn("تَتَخَيَّلُ", n.script_for(s, 1))
        self.assertIn("صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ", n.script_for(s, 1))

    def test_coherent_policy_preserves_text(self):
        story = n.story_from_file("mercy-to-animals")
        for i in range(1, 13):
            script = n.script_for(story, i)
            chunks = n.coherent_chunks(script)
            self.assertEqual(" ".join(chunks), " ".join(script.split()))
            self.assertTrue(all(len(c) <= 240 for c in chunks))
            if i < 12:
                self.assertEqual(len(chunks), 1)
            else:
                self.assertEqual(len(chunks), 2)
                self.assertTrue(chunks[0].endswith("."))
        with self.assertRaises(ValueError):
            n.coherent_chunks("كَلِمَةٌ " * 60)

    def test_assemble_cues_and_stale_detection(self):
        story = {"id": "fixture", "scenes": [{"text": "قِصَّةٌ."}, {"text": "نِهَايَةٌ."}]}
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "fixture"
            folder.mkdir()
            # Synthetic technical signal only, not delivered or published as narration.
            for i, length in [(1, 1.25), (2, 1.5)]:
                wav, _, metadata = n.scene_paths(folder, i)
                frames = round(length * n.SAMPLE_RATE)
                values = array("h", (round(1200 * math.sin(2 * math.pi * 170 * j / n.SAMPLE_RATE))
                                     for j in range(frames)))
                with wave.open(str(wav), "wb") as out:
                    out.setnchannels(1); out.setsampwidth(2); out.setframerate(n.SAMPLE_RATE)
                    out.writeframes(values.tobytes())
                n.dump(metadata, {"text_sha256": n.digest(n.script_for(story, i)),
                                  "wav_sha256": n.sha(wav), "settings": {"engine": "test"}})
            with patch.object(n, "story_from_file", return_value=story):
                args = argparse.Namespace(story="fixture", work_dir=Path(tmp), gap=0.65)
                n.assemble(args)
                data = json.loads((folder / "narration.json").read_text())
                self.assertEqual(data["narration"]["starts"], [0, 1.9])
                self.assertAlmostEqual(data["narration"]["duration"], 3.4, delta=0.1)
                self.assertEqual(data["status"], "needs-listening-review")
                self.assertTrue((folder / Path(data["narration"]["src"]).name).exists())
                story["scenes"][1]["text"] = "نَصٌّ جَدِيدٌ."
                with self.assertRaisesRegex(ValueError, "stale"):
                    n.assemble(args)


if __name__ == "__main__":
    unittest.main()

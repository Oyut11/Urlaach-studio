import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

// Exercises scripts/assemble_master.py pure helpers and the audio provenance
// seam through the real interpreter. FFmpeg/ffprobe-dependent probes are only
// asserted when the binaries exist on PATH.

const PY = process.platform === "win32" ? "python" : "python3";
const SCRIPT = path.resolve("scripts/assemble_master.py");

function pyEval(expr) {
  const code = [
    "import sys, json",
    `sys.path.insert(0, ${JSON.stringify(path.resolve("scripts"))})`,
    "import assemble_master as m",
    `print(json.dumps(${expr}))`,
  ].join("\n");
  const out = execFileSync(PY, ["-c", code], { encoding: "utf8" });
  return JSON.parse(out.trim().split("\n").pop());
}

const hasFfmpeg = spawnSync(PY, ["-c", "import shutil,sys;sys.exit(0 if shutil.which('ffmpeg') else 1)"]).status === 0;

test("python + PIL import of assemble_master succeeds", () => {
  const ok = pyEval("True");
  assert.equal(ok, true);
});

test("dimensions_for_aspect covers portrait, square, and cinema ratios", () => {
  assert.deepEqual(pyEval('m.dimensions_for_aspect("16:9", "1080p")'), [1920, 1080]);
  assert.deepEqual(pyEval('m.dimensions_for_aspect("9:16", "1080p")'), [1080, 1920]);
  assert.deepEqual(pyEval('m.dimensions_for_aspect("1:1", "720p")'), [720, 720]);
  // "4K" sets the short side to 2160; 4:5 portrait -> 2160x2700.
  assert.deepEqual(pyEval('m.dimensions_for_aspect("4:5", "4K")'), [2160, 2700]);
  // Unknown aspect falls back to 9:16 portrait.
  assert.deepEqual(pyEval('m.dimensions_for_aspect("bogus", "1080p")'), [1080, 1920]);
});

test("dynamic_range_grade returns expected CRF and grade per preset", () => {
  const [vfStd, crfStd] = pyEval('m.dynamic_range_grade("standard")');
  assert.equal(vfStd, "");
  assert.equal(crfStd, "17");
  const [vfHdr, crfHdr] = pyEval('m.dynamic_range_grade("hdr")');
  assert.ok(vfHdr.includes("eq="));
  assert.equal(crfHdr, "16");
  const [, crfDv] = pyEval('m.dynamic_range_grade("dolby_vision")');
  assert.equal(crfDv, "15");
});

test("probe_tts_voice_actor resolves provenance from jobs metadata", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tts-jobs-"));
  try {
    const hash = "0123456789abcdef";
    writeFileSync(
      path.join(dir, `tts-${hash}.json`),
      JSON.stringify({ voiceActorId: "actor-7", phoneticSource: "duut-lab" }),
    );
    const audio = path.join(dir, `tts-${hash}.wav`);
    writeFileSync(audio, "RIFF");
    assert.equal(pyEval(`m.probe_tts_voice_actor(${JSON.stringify(audio)}, ${JSON.stringify(dir)})`), "actor-7");
    // Non-TTS filename -> no provenance.
    const other = path.join(dir, "voiceover.wav");
    writeFileSync(other, "RIFF");
    assert.equal(pyEval(`m.probe_tts_voice_actor(${JSON.stringify(other)}, ${JSON.stringify(dir)})`), null);
    // Missing jobs dir -> None.
    assert.equal(pyEval(`m.probe_tts_voice_actor(${JSON.stringify(audio)}, None)`), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("probe_mean_volume_db returns None for unreadable input", { skip: !hasFfmpeg }, () => {
  const missing = path.join(tmpdir(), "urlaach-no-such-audio-zzz.wav");
  assert.equal(pyEval(`m.probe_mean_volume_db(${JSON.stringify(missing)})`), null);
});

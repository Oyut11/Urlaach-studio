import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FORBIDDEN_PROVENANCE_TOKENS = (
    "aigc",
    "c2pa",
    "contentproducer",
    "jumbf",
    "madewithai",
    "aigc_info",
)


def _font_dirs() -> list[Path]:
    """Candidate font directories, honoring URLAACH_FONT_DIR first."""
    dirs: list[Path] = []
    env_dir = os.environ.get("URLAACH_FONT_DIR", "").strip()
    if env_dir:
        dirs.append(Path(env_dir))
    if sys.platform == "win32":
        dirs.append(Path(r"C:\Windows\Fonts"))
    else:
        dirs.extend(
            [
                Path("/usr/share/fonts"),
                Path("/usr/local/share/fonts"),
                Path.home() / ".fonts",
                Path.home() / "Library" / "Fonts",
            ]
        )
    return dirs


_FONT_NAMES = ("segoeuib.ttf", "arialbd.ttf", "calibrib.ttf", "DejaVuSans-Bold.ttf")


def load_font(size: int):
    for fonts_dir in _font_dirs():
        if not fonts_dir.is_dir():
            continue
        for name in _FONT_NAMES:
            p = fonts_dir / name
            if p.exists():
                return ImageFont.truetype(str(p), size=size)
        # Fonts commonly live in subdirectories (e.g. truetype/dejavu/).
        for name in _FONT_NAMES:
            try:
                match = next(fonts_dir.rglob(name), None)
            except OSError:
                match = None
            if match is not None:
                return ImageFont.truetype(str(match), size=size)
    return ImageFont.load_default()


def wrap_lines(text: str, draw: ImageDraw.ImageDraw, font: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words = text.strip().split()
    if not words:
        return []
    lines: list[str] = []
    cur = words[0]
    for w in words[1:]:
        test = f"{cur} {w}"
        box = draw.textbbox((0, 0), test, font=font)
        if (box[2] - box[0]) <= max_w:
            cur = test
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines[:3]


def render_subtitle_png(text: str, w: int, h: int, out_path: Path):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    short_edge = min(w, h)
    base_size = 44 if h > w else 38
    font_size = max(24, int(round(base_size * (short_edge / 1080.0))))
    font = load_font(font_size)
    lines = wrap_lines(text, draw, font, int(w * 0.80))
    if not lines:
        img.save(out_path, format="PNG")
        return

    metrics = []
    max_tw = 0
    total_th = 0
    gap = 14
    for line in lines:
        box = draw.textbbox((0, 0), line, font=font)
        tw, th = box[2] - box[0], box[3] - box[1]
        metrics.append((line, tw, th, box[1]))
        max_tw = max(max_tw, tw)
        total_th += th
    total_th += gap * (len(lines) - 1)

    pad_x, pad_y = 42, 22
    bw, bh = max_tw + pad_x * 2, total_th + pad_y * 2
    center_y = int(h * (0.76 if h > w else 0.84))
    x0 = (w - bw) // 2
    y0 = center_y - bh // 2
    x1, y1 = x0 + bw, y0 + bh

    draw.rounded_rectangle(
        (x0, y0, x1, y1),
        radius=24,
        fill=(18, 16, 15, 185),
        outline=(245, 158, 11, 200),
        width=2,
    )

    cur_y = y0 + pad_y
    for line, tw, th, top_off in metrics:
        tx = (w - tw) // 2
        draw.text((tx + 2, cur_y - top_off + 2), line, font=font, fill=(0, 0, 0, 140))
        draw.text((tx, cur_y - top_off), line, font=font, fill=(252, 248, 240, 255))
        cur_y += th + gap

    img.save(out_path, format="PNG")


def probe_duration(path: str) -> float:
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nk=1:nw=1", path],
        capture_output=True,
        text=True,
    )
    try:
        return max(0.5, float(res.stdout.strip()))
    except ValueError:
        return 5.0


def probe_has_audio(path: str) -> bool:
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", path],
        capture_output=True,
        text=True,
    )
    return bool(res.stdout.strip())


def probe_mean_volume_db(path: str) -> float | None:
    """Integrated mean volume (dBFS) of an audio file via ffmpeg volumedetect."""
    res = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", res.stderr or "")
    return float(m.group(1)) if m else None


def probe_tts_voice_actor(audio_path: str, jobs_dir: str | None) -> str | None:
    """Reads provenance for Duut/OpenRouter TTS outputs (outputs/tts-<hash>.wav -> jobs/tts-<hash>.json)."""
    if not jobs_dir:
        return None
    name = Path(audio_path).name
    m = re.match(r"^tts-([0-9a-f]{16})\.wav$", name)
    if not m:
        return None
    meta_path = Path(jobs_dir) / f"tts-{m.group(1)}.json"
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        actor = meta.get("voiceActorId")
        return actor if isinstance(actor, str) and actor else None
    except Exception:
        return None


def verify_clean_metadata(out_path: str) -> bool:
    """Verifies via ffprobe that zero AI provenance tags (AIGC, C2PA, ContentProducer) remain."""
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format_tags:stream_tags", "-of", "json", out_path],
        capture_output=True,
        text=True,
        check=True,
    )
    payload_lower = (res.stdout or "").lower()
    for token in FORBIDDEN_PROVENANCE_TOKENS:
        if token in payload_lower:
            raise RuntimeError(f"AI provenance metadata leaked into output: {token}")
    return True


def _even(n: float) -> int:
    return max(2, int(round(n / 2.0)) * 2)


def dimensions_for_aspect(aspect: str, resolution: str = "1080p") -> tuple[int, int]:
    short_side = 720 if resolution == "720p" else (2160 if resolution == "4K" else 1080)
    ratios: dict[str, tuple[float, float]] = {
        "21:9": (21.0, 9.0),
        "16:9": (16.0, 9.0),
        "4:3": (4.0, 3.0),
        "1:1": (1.0, 1.0),
        "3:4": (3.0, 4.0),
        "4:5": (4.0, 5.0),
        "9:16": (9.0, 16.0),
    }
    rw, rh = ratios.get((aspect or "16:9").strip(), (9.0, 16.0))
    if rw >= rh:
        return _even(short_side * (rw / rh)), _even(short_side)
    return _even(short_side), _even(short_side * (rh / rw))


def dynamic_range_grade(dynamic_range: str) -> tuple[str, str]:
    """Returns (optional Rec.709 color-grade filter, x264 CRF) for Standard / Cinema / Vivid presets."""
    if dynamic_range == "hdr":
        return "eq=contrast=1.06:saturation=1.10:gamma=1.03", "16"
    if dynamic_range == "dolby_vision":
        return "eq=contrast=1.10:brightness=-0.01:saturation=1.14:gamma=1.04", "15"
    return "", "17"


def build_master_audio(
    tmp_dir: Path,
    total_dur: float,
    shot_voices: list[dict],
    voiceover_path: str | None,
    bgm_path: str | None,
    target_lufs: float,
) -> Path | None:
    """Mixes per-shot voice acting or master voiceover + smooth-ducked BGM + LUFS mastering.

    Each shot_voices entry: {"start": float, "path": str, "gainDb": float}.
    """
    dialogue_wav: Path | None = None

    if shot_voices:
        cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-t", f"{total_dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        filters = []
        mix_inputs = ["[0:a]"]
        for i, voice in enumerate(shot_voices, start=1):
            vpath = voice["path"]
            gain_db = float(voice.get("gainDb") or 0.0)
            cmd += ["-i", vpath]
            delay_ms = max(0, int(round(float(voice["start"]) * 1000)))
            gain_filter = f",volume={gain_db:.2f}dB" if abs(gain_db) > 0.05 else ""
            filters.append(
                f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo{gain_filter},adelay={delay_ms}|{delay_ms}[v{i}]"
            )
            mix_inputs.append(f"[v{i}]")
        filters.append(f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:duration=first:normalize=0[dlg]")
        dialogue_wav = tmp_dir / "dialogue_mix.wav"
        cmd += ["-filter_complex", ";".join(filters), "-map", "[dlg]", "-c:a", "pcm_s16le", str(dialogue_wav)]
        subprocess.run(cmd, check=True)
    elif voiceover_path and Path(voiceover_path).exists():
        dialogue_wav = tmp_dir / "dialogue_vo.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", voiceover_path, "-t", f"{total_dur:.3f}", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(dialogue_wav)],
            check=True,
        )

    has_bgm = bool(bgm_path and Path(bgm_path).exists())
    if not dialogue_wav and not has_bgm:
        return None

    master_wav = tmp_dir / "master_audio.wav"
    if dialogue_wav and has_bgm:
        fg = (
            f"[0:a]asplit=2[dlg_main][dlg_sc];"
            f"[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.38[bgm_base];"
            f"[bgm_base][dlg_sc]sidechaincompress=threshold=0.02:ratio=6:attack=70:release=280:makeup=1[bgm_ducked];"
            f"[dlg_main][bgm_ducked]amix=inputs=2:duration=first:normalize=0,"
            f"loudnorm=I={target_lufs}:TP=-1.2:LRA=11[aout]"
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(dialogue_wav),
                "-stream_loop", "-1", "-t", f"{total_dur:.3f}", "-i", str(bgm_path),
                "-filter_complex", fg, "-map", "[aout]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(master_wav),
            ],
            check=True,
        )
    elif dialogue_wav:
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error", "-i", str(dialogue_wav),
                "-af", f"loudnorm=I={target_lufs}:TP=-1.2:LRA=11",
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(master_wav),
            ],
            check=True,
        )
    else:
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-stream_loop", "-1", "-t", f"{total_dur:.3f}", "-i", str(bgm_path),
                "-af", f"loudnorm=I={target_lufs}:TP=-1.2:LRA=11",
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(master_wav),
            ],
            check=True,
        )
    return master_wav


def run_master_stitch(spec: dict):
    """Stage B: Joins ordered pre-assembled chapter MP4s cleanly with cut/fade/dip_black transitions + LUFS + metadata strip."""
    chapter_paths: list[str] = spec["chapterVideoPaths"]
    out_path: str = spec["outPath"]
    transition: str = spec.get("transition", "fade")
    trans_dur: float = float(spec.get("transitionDurationSec", 0.4))
    bgm_path: str | None = spec.get("bgmPath")
    target_lufs: float = float(spec.get("targetLufs", -16.0))
    resolution: str = str(spec.get("resolution", "1080p"))
    dynamic_range: str = str(spec.get("dynamicRange", "standard"))
    W, H = dimensions_for_aspect(spec.get("aspectRatio", "16:9"), resolution)
    dr_vf, final_crf = dynamic_range_grade(dynamic_range)

    with tempfile.TemporaryDirectory(prefix="urlaach_stitch_") as tmp:
        tmp_dir = Path(tmp)
        norm_chapters: list[Path] = []
        durations: list[float] = []

        # 1. Normalize every chapter to uniform resolution, 24fps, and 48kHz stereo audio (synthesizing silence if a chapter has no audio)
        for idx, src in enumerate(chapter_paths):
            dur = probe_duration(src)
            has_a = probe_has_audio(src)
            norm = tmp_dir / f"ch_norm_{idx:02d}.mp4"
            vf_base = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=24,setsar=1"
            vf = f"{vf_base},{dr_vf}" if dr_vf else vf_base
            if has_a:
                cmd = [
                    "ffmpeg", "-y", "-v", "error", "-i", src,
                    "-vf", vf,
                    "-af", "aresample=48000,aformat=channel_layouts=stereo",
                    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                    str(norm),
                ]
            else:
                cmd = [
                    "ffmpeg", "-y", "-v", "error",
                    "-i", src,
                    "-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo",
                    "-map", "0:v:0", "-map", "1:a:0",
                    "-vf", vf,
                    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                    "-shortest",
                    str(norm),
                ]
            subprocess.run(cmd, check=True)
            norm_chapters.append(norm)
            durations.append(probe_duration(str(norm)))

        # 2. Stitch chapters according to requested transition mode
        stitched = tmp_dir / "stitched.mp4"
        n = len(norm_chapters)
        if n == 1:
            total_dur = durations[0]
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-i", str(norm_chapters[0]),
                    "-c", "copy", str(stitched),
                ],
                check=True,
            )
        elif transition == "cut":
            total_dur = sum(durations)
            cmd = ["ffmpeg", "-y", "-v", "error"]
            for c in norm_chapters:
                cmd += ["-i", str(c)]
            concat_in = "".join(f"[{i}:v][{i}:a]" for i in range(n))
            fg = f"{concat_in}concat=n={n}:v=1:a=1[vout][aout]"
            cmd += [
                "-filter_complex", fg,
                "-map", "[vout]", "-map", "[aout]",
                "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
                str(stitched),
            ]
            subprocess.run(cmd, check=True)
        else:
            # Crossfade ("fade") or Dip-to-Black ("dip_black" -> xfade fadeblack)
            min_dur = min(durations)
            safe_td = max(0.1, min(trans_dur, min_dur / 3.0))
            xfade_kind = "fadeblack" if transition == "dip_black" else "fade"
            cmd = ["ffmpeg", "-y", "-v", "error"]
            for c in norm_chapters:
                cmd += ["-i", str(c)]

            v_filters: list[str] = []
            a_filters: list[str] = []
            cur_v = "[0:v]"
            cur_a = "[0:a]"
            running_dur = durations[0]

            for i in range(1, n):
                offset = max(0.05, running_dur - safe_td)
                next_v = f"[vx{i}]" if i < n - 1 else "[vout]"
                next_a = f"[ax{i}]" if i < n - 1 else "[aout]"
                v_filters.append(
                    f"{cur_v}[{i}:v]xfade=transition={xfade_kind}:duration={safe_td:.3f}:offset={offset:.3f}{next_v}"
                )
                a_filters.append(
                    f"{cur_a}[{i}:a]acrossfade=d={safe_td:.3f}:c1=tri:c2=tri{next_a}"
                )
                cur_v = next_v
                cur_a = next_a
                running_dur = offset + durations[i]

            total_dur = running_dur
            fg = ";".join(v_filters + a_filters)
            cmd += [
                "-filter_complex", fg,
                "-map", "[vout]", "-map", "[aout]",
                "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
                str(stitched),
            ]
            subprocess.run(cmd, check=True)

        # 3. Optional project-level BGM ducking + final LUFS loudness mastering + strict metadata stripping
        has_bgm = bool(bgm_path and Path(bgm_path).exists())
        if has_bgm:
            fg_master = (
                f"[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[ch_main][ch_sc];"
                f"[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.25[bgm_base];"
                f"[bgm_base][ch_sc]sidechaincompress=threshold=0.02:ratio=5:attack=80:release=300:makeup=1[bgm_duck];"
                f"[ch_main][bgm_duck]amix=inputs=2:duration=first:normalize=0,"
                f"loudnorm=I={target_lufs}:TP=-1.2:LRA=11[aout]"
            )
            final_cmd = [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(stitched),
                "-stream_loop", "-1", "-t", f"{total_dur:.3f}", "-i", str(bgm_path),
                "-filter_complex", fg_master,
                "-map", "0:v:0", "-map", "[aout]",
                "-c:v", "libx264", "-preset", "medium", "-crf", final_crf, "-pix_fmt", "yuv420p",
                "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", "24",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact",
                "-flags:v", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart",
                out_path,
            ]
        else:
            final_cmd = [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(stitched),
                "-map", "0:v:0", "-map", "0:a:0",
                "-c:v", "libx264", "-preset", "medium", "-crf", final_crf, "-pix_fmt", "yuv420p",
                "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", "24",
                "-af", f"loudnorm=I={target_lufs}:TP=-1.2:LRA=11",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact",
                "-flags:v", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart",
                out_path,
            ]

        res = subprocess.run(final_cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(res.stderr, file=sys.stderr)
            sys.exit(res.returncode)

    clean_ok = verify_clean_metadata(out_path)
    final_dur = probe_duration(out_path)
    print(json.dumps({"ok": True, "outPath": out_path, "duration": round(final_dur, 2), "metadataClean": clean_ok}))


def run_shots_assembly(spec: dict):
    shots = spec["shots"]
    out_path = spec["outPath"]
    voiceover_path = spec.get("voiceoverPath")
    bgm_path = spec.get("bgmPath")
    target_lufs = float(spec.get("targetLufs", -14.0))
    raw_target_dur = spec.get("targetDurationSec")
    target_duration_cap = float(raw_target_dur) if isinstance(raw_target_dur, (int, float)) and raw_target_dur >= 4 else None
    resolution = str(spec.get("resolution", "1080p"))
    dynamic_range = str(spec.get("dynamicRange", "standard"))
    W, H = dimensions_for_aspect(spec.get("aspectRatio", "9:16"), resolution)
    dr_vf, final_crf = dynamic_range_grade(dynamic_range)

    with tempfile.TemporaryDirectory(prefix="urlaach_asm_") as tmp:
        tmp_dir = Path(tmp)
        norm_clips: list[Path] = []
        sub_events: list[tuple[float, float, Path]] = []
        voice_candidates: list[dict] = []
        warnings: list[str] = []
        cursor = 0.0

        for idx, sh in enumerate(shots):
            src = sh["videoPath"]
            probed_dur = probe_duration(src)
            req_dur = sh.get("durationSec")
            dur = min(probed_dur, float(req_dur)) if isinstance(req_dur, (int, float)) and req_dur > 0 else probed_dur
            if target_duration_cap is not None:
                remaining = target_duration_cap - cursor
                if remaining <= 0.25:
                    break
                dur = min(dur, remaining)
            norm = tmp_dir / f"norm_{idx:02d}.mp4"
            vf_base = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=24,setsar=1"
            vf = f"{vf_base},{dr_vf}" if dr_vf else vf_base
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-i", src,
                    "-t", f"{dur:.3f}",
                    "-vf", vf,
                    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                    "-an", str(norm),
                ],
                check=True,
            )
            norm_clips.append(norm)
            subtitle = (sh.get("subtitle") or "").strip()
            if subtitle:
                png = tmp_dir / f"sub_{idx:02d}.png"
                render_subtitle_png(subtitle, W, H, png)
                sub_events.append((cursor + 0.15, max(cursor + 0.5, cursor + dur - 0.15), png))
            vp = sh.get("voiceAudioPath")
            subtitle_text = (sh.get("subtitle") or "").strip()
            if vp and Path(vp).exists():
                voice_candidates.append(
                    {
                        "shotIndex": idx,
                        "start": cursor,
                        "path": vp,
                        "expectedActor": sh.get("voiceActorId"),
                        "subtitle": subtitle_text,
                        "shotDur": dur,
                    }
                )
            elif subtitle_text:
                warnings.append(f"shot {idx + 1}: has subtitle but no voice audio")
            cursor += dur

        # ---- Audio verification seam: provenance, loudness outliers, overflow ----
        jobs_dir = spec.get("ttsJobsDir")
        measured: list[float] = []
        for vc in voice_candidates:
            vc["meanVolumeDb"] = probe_mean_volume_db(vc["path"])
            vc["voiceDurSec"] = probe_duration(vc["path"])
            vc["actorId"] = probe_tts_voice_actor(vc["path"], jobs_dir)
            vc["actorSource"] = "tts" if vc["actorId"] else "external"
            if isinstance(vc["meanVolumeDb"], float):
                measured.append(vc["meanVolumeDb"])
            if vc["voiceDurSec"] > vc["shotDur"] + 0.75:
                warnings.append(
                    f"shot {vc['shotIndex'] + 1}: voice audio ({vc['voiceDurSec']:.1f}s) "
                    f"exceeds shot duration ({vc['shotDur']:.1f}s) and will be truncated"
                )
            expected = vc.get("expectedActor")
            if expected and vc["actorId"] and vc["actorId"] != expected:
                warnings.append(
                    f"shot {vc['shotIndex'] + 1}: voice actor mismatch "
                    f"(expected {expected}, rendered {vc['actorId']})"
                )

        # Per-shot trim: only correct severe loudness outliers (>8 dB from the
        # chapter median) so intentional acting dynamics (whisper vs command)
        # are preserved while dead-channel/clipping defects are caught.
        shot_voices: list[dict] = []
        median_db = None
        if measured:
            sorted_db = sorted(measured)
            mid = len(sorted_db) // 2
            median_db = (
                sorted_db[mid]
                if len(sorted_db) % 2
                else (sorted_db[mid - 1] + sorted_db[mid]) / 2
            )
        for vc in voice_candidates:
            gain_db = 0.0
            mv = vc.get("meanVolumeDb")
            if isinstance(mv, float) and isinstance(median_db, float):
                dev = median_db - mv
                if abs(dev) > 8.0:
                    gain_db = max(-10.0, min(10.0, dev))
                    vc["gainDb"] = round(gain_db, 2)
                    warnings.append(
                        f"shot {vc['shotIndex'] + 1}: voice loudness outlier "
                        f"({mv:.1f} dB vs chapter median {median_db:.1f} dB), applied {gain_db:+.1f} dB trim"
                    )
            shot_voices.append({"start": vc["start"], "path": vc["path"], "gainDb": vc.get("gainDb", 0.0)})

        audio_report = {
            "shotCount": len(voice_candidates),
            "medianMeanVolumeDb": round(median_db, 2) if isinstance(median_db, float) else None,
            "shots": [
                {
                    "shotIndex": vc["shotIndex"] + 1,
                    "voiceSource": vc["actorSource"],
                    "voiceActorId": vc.get("actorId") or vc.get("expectedActor"),
                    "expectedVoiceActorId": vc.get("expectedActor"),
                    "durationSec": round(vc["voiceDurSec"], 2),
                    "meanVolumeDb": round(vc["meanVolumeDb"], 2)
                    if isinstance(vc.get("meanVolumeDb"), float)
                    else None,
                    "gainDb": vc.get("gainDb", 0.0),
                }
                for vc in voice_candidates
            ],
        }

        concat_txt = tmp_dir / "concat.txt"
        concat_txt.write_text(
            "\n".join(f"file '{str(c).replace(chr(39), chr(39) + chr(92) + chr(39) + chr(39))}'" for c in norm_clips),
            encoding="utf-8",
        )
        merged_v = tmp_dir / "merged_v.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(merged_v)],
            check=True,
        )

        master_audio = build_master_audio(tmp_dir, cursor, shot_voices, voiceover_path, bgm_path, target_lufs)

        cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(merged_v)]
        filter_parts = []
        last_v = "[0:v]"
        input_idx = 1

        for i, (st, en, png) in enumerate(sub_events):
            cmd += ["-loop", "1", "-t", f"{cursor:.3f}", "-i", str(png)]
            fade_out = max(st + 0.1, en - 0.20)
            filter_parts.append(
                f"[{input_idx}:v]format=rgba,fade=t=in:st={st:.3f}:d=0.20:alpha=1,fade=t=out:st={fade_out:.3f}:d=0.20:alpha=1[s{i}]"
            )
            next_v = f"[v{i}]"
            filter_parts.append(f"{last_v}[s{i}]overlay=0:0:enable='between(t,{st:.3f},{en:.3f})'{next_v}")
            last_v = next_v
            input_idx += 1

        audio_map: list[str] = []
        if master_audio and master_audio.exists():
            cmd += ["-i", str(master_audio)]
            audio_map = ["-map", f"{input_idx}:a:0", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest"]

        if filter_parts:
            cmd += ["-filter_complex", ";".join(filter_parts), "-map", last_v]
        else:
            cmd += ["-map", "0:v:0"]

        cmd += audio_map
        cmd += [
            "-c:v", "libx264", "-preset", "medium", "-crf", final_crf, "-pix_fmt", "yuv420p",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", "24",
            "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact",
            "-flags:v", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart",
            out_path,
        ]

        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(res.stderr, file=sys.stderr)
            sys.exit(res.returncode)

    clean_ok = verify_clean_metadata(out_path)
    print(
        json.dumps(
            {
                "ok": True,
                "outPath": out_path,
                "duration": round(cursor, 2),
                "metadataClean": clean_ok,
                "audioReport": audio_report,
                "warnings": warnings,
            }
        )
    )


def main():
    spec_path = Path(sys.argv[1])
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    if spec.get("mode") == "master_stitch":
        run_master_stitch(spec)
    else:
        run_shots_assembly(spec)


if __name__ == "__main__":
    main()

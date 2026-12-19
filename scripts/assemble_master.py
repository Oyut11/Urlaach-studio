import json
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def load_font(size: int) -> ImageFont.FreeTypeFont:
    fonts_dir = Path(r"C:\Windows\Fonts")
    for name in ("segoeuib.ttf", "arialbd.ttf", "calibrib.ttf"):
        p = fonts_dir / name
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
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
    font_size = 44 if h > w else 38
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


def build_master_audio(
    tmp_dir: Path,
    total_dur: float,
    shot_voices: list[tuple[float, str]],
    voiceover_path: str | None,
    bgm_path: str | None,
    target_lufs: float,
) -> Path | None:
    """Mixes per-shot voice acting or master voiceover + smooth-ducked BGM + LUFS mastering."""
    dialogue_wav: Path | None = None

    if shot_voices:
        # Place each shot's voice take at its exact start offset on a 48kHz stereo canvas
        cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-t", f"{total_dur:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        filters = []
        mix_inputs = ["[0:a]"]
        for i, (start_sec, vpath) in enumerate(shot_voices, start=1):
            cmd += ["-i", vpath]
            delay_ms = max(0, int(round(start_sec * 1000)))
            filters.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={delay_ms}|{delay_ms}[v{i}]")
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
        # Smooth cinema sidechain ducking (70ms attack, 280ms release) + LUFS mastering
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


def main():
    spec_path = Path(sys.argv[1])
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    shots = spec["shots"]
    out_path = spec["outPath"]
    voiceover_path = spec.get("voiceoverPath")
    bgm_path = spec.get("bgmPath")
    target_lufs = float(spec.get("targetLufs", -14.0))
    aspect = spec.get("aspectRatio", "9:16")

    if aspect == "16:9":
        W, H = 1920, 1080
    elif aspect == "1:1":
        W, H = 1080, 1080
    else:
        W, H = 1080, 1920

    with tempfile.TemporaryDirectory(prefix="urlaach_asm_") as tmp:
        tmp_dir = Path(tmp)
        norm_clips: list[Path] = []
        sub_events: list[tuple[float, float, Path]] = []
        shot_voices: list[tuple[float, str]] = []
        cursor = 0.0

        for idx, sh in enumerate(shots):
            src = sh["videoPath"]
            dur = probe_duration(src)
            norm = tmp_dir / f"norm_{idx:02d}.mp4"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-i", src,
                    "-vf", f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=24",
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
            if vp and Path(vp).exists():
                shot_voices.append((cursor, vp))
            cursor += dur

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
            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "24",
            "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact",
            "-flags:v", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart",
            out_path,
        ]

        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(res.stderr, file=sys.stderr)
            sys.exit(res.returncode)

    print(json.dumps({"ok": True, "outPath": out_path, "duration": round(cursor, 2)}))


if __name__ == "__main__":
    main()

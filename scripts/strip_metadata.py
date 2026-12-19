import sys
from pathlib import Path
import subprocess

from PIL import Image


def strip_image(src: Path, dst: Path) -> None:
    ext = dst.suffix.lower()
    with Image.open(src) as img:
        if ext in (".jpg", ".jpeg"):
            target_mode = "RGB" if img.mode not in ("RGB", "L") else img.mode
            converted = img.convert(target_mode)
            clean = Image.frombytes(converted.mode, converted.size, converted.tobytes())
            clean.save(dst, format="JPEG", quality=95, optimize=True)
        elif ext == ".webp":
            target_mode = "RGBA" if "A" in img.mode or img.info.get("transparency") is not None else "RGB"
            converted = img.convert(target_mode)
            clean = Image.frombytes(converted.mode, converted.size, converted.tobytes())
            clean.save(dst, format="WEBP", quality=95, method=4)
        else:
            target_mode = "RGBA" if "A" in img.mode or img.info.get("transparency") is not None else (
                "L" if img.mode == "L" else "RGB"
            )
            converted = img.convert(target_mode)
            clean = Image.frombytes(converted.mode, converted.size, converted.tobytes())
            clean.save(dst, format="PNG", optimize=False)


def strip_video(src: Path, dst: Path) -> None:
    ext = dst.suffix.lower()
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(src),
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-c",
        "copy",
        "-fflags",
        "+bitexact",
        "-flags:v",
        "+bitexact",
        "-flags:a",
        "+bitexact",
    ]
    if ext in (".mp4", ".mov"):
        cmd += ["-movflags", "+faststart"]
    cmd.append(str(dst))
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.strip() or f"ffmpeg failed ({res.returncode})")


def main() -> None:
    if len(sys.argv) != 3:
        print("Usage: strip_metadata.py <src> <dst>", file=sys.stderr)
        sys.exit(2)
    src = Path(sys.argv[1])
    dst = Path(sys.argv[2])
    ext = dst.suffix.lower()
    if ext in (".png", ".jpg", ".jpeg", ".webp"):
        strip_image(src, dst)
    elif ext in (".mp4", ".mov", ".webm", ".mkv"):
        strip_video(src, dst)
    else:
        raise RuntimeError(f"Unsupported extension for metadata stripping: {ext}")


if __name__ == "__main__":
    main()

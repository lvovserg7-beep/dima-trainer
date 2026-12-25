"""Cuts the silence around the speech in public/audio/*.mp3 without re-encoding.

Whole MP3 frames are dropped, so running it again changes nothing.
Run by generate-audio.py; can also be run alone after adding your own recordings.
"""

from pathlib import Path

import miniaudio

AUDIO = Path(__file__).resolve().parent.parent / "public" / "audio"

# edge-tts format: MPEG-2 Layer III, 24 kHz, 48 kbit/s, mono.
HEADER = b"\xff\xf3\x64"
FRAME_BYTES = 144
FRAME_SAMPLES = 576
THRESHOLD = 400  # of 32767
MARGIN_FRAMES = 2


def trim(path: Path) -> float:
    """Returns the number of seconds removed. Other MP3 formats are left as they are."""
    data = path.read_bytes()
    if len(data) % FRAME_BYTES or any(data[i : i + 3] != HEADER for i in range(0, len(data), FRAME_BYTES)):
        return 0.0
    pcm = miniaudio.decode(data, nchannels=1, sample_rate=24000).samples
    loud = [i for i, sample in enumerate(pcm) if abs(sample) > THRESHOLD]
    if not loud:
        return 0.0
    frames = len(data) // FRAME_BYTES
    first = max(0, loud[0] // FRAME_SAMPLES - MARGIN_FRAMES)
    last = min(frames, loud[-1] // FRAME_SAMPLES + 1 + MARGIN_FRAMES)
    # Ignore tiny leftovers, so that a second run does not keep nibbling.
    if frames - (last - first) <= MARGIN_FRAMES * 2:
        return 0.0
    path.write_bytes(data[first * FRAME_BYTES : last * FRAME_BYTES])
    return (frames - (last - first)) * FRAME_SAMPLES / 24000


def trim_all() -> None:
    files = sorted(AUDIO.rglob("*.mp3"))
    removed = [trim(path) for path in files]
    print(f"Обрезана тишина: {sum(1 for r in removed if r)} из {len(files)} файлов, {sum(removed):.0f} с")


if __name__ == "__main__":
    trim_all()

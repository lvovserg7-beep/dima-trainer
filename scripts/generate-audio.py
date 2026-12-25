"""Pre-generates MP3 files for words, syllables and phrases with edge-tts.

Run once (internet required): python scripts/generate-audio.py
Re-record everything:         python scripts/generate-audio.py --force
Another voice:                python scripts/generate-audio.py --force --voice ru-RU-DmitryNeural

Listen to the syllables in scripts/audio-review.html. A bad file can be replaced
with your own recording under the same name in public/audio/syllables/.
"""

import argparse
import asyncio
import json
from pathlib import Path

import edge_tts

from trim_audio import trim_all

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "public" / "audio"
DATA = ROOT / "src" / "data"


def syllable_key(syllable: str) -> str:
    # Same rule as syllableKey() in src/audio.ts.
    return "-".join(format(ord(char), "x") for char in syllable)


async def record(text: str, path: Path, voice: str, rate: str) -> None:
    # Write to a temporary file so that an interrupted run leaves no broken MP3.
    temp = path.with_suffix(".part")
    for attempt in range(5):
        try:
            # The service sometimes rejects a very short text, a trailing dot helps.
            phrase = text if attempt % 2 == 0 else f"{text.rstrip('.')}."
            await edge_tts.Communicate(phrase, voice, rate=rate).save(str(temp))
            temp.replace(path)
            return
        except Exception:
            temp.unlink(missing_ok=True)
            if attempt == 4:
                raise
            await asyncio.sleep(3 * (attempt + 1))


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", default="ru-RU-SvetlanaNeural")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    words = json.loads((DATA / "words.json").read_text(encoding="utf-8"))
    phrases = json.loads((DATA / "phrases.json").read_text(encoding="utf-8"))
    syllables = sorted({s for w in words for s in w["syllables"]})

    jobs = [(w["word"].lower(), AUDIO / "words" / f"{w['id']}.mp3", "-15%") for w in words]
    jobs += [(s.lower(), AUDIO / "syllables" / f"{syllable_key(s)}.mp3", "-25%") for s in syllables]
    jobs += [(text, AUDIO / "phrases" / f"{key}.mp3", "-5%") for key, text in phrases.items()]

    failed = []
    created = 0
    limit = asyncio.Semaphore(3)

    async def run(text: str, path: Path, rate: str) -> None:
        nonlocal created
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and not args.force:
            return
        async with limit:
            try:
                await record(text, path, args.voice, rate)
                created += 1
            except Exception as error:
                failed.append(f"{text}: {error}")

    await asyncio.gather(*(run(*job) for job in jobs))

    trim_all()

    rows = "\n".join(
        f'<p><b>{s}</b> <audio controls preload="none" src="../public/audio/syllables/{syllable_key(s)}.mp3"></audio> '
        f"{syllable_key(s)}.mp3</p>"
        for s in syllables
    )
    (ROOT / "scripts" / "audio-review.html").write_text(
        f'<!doctype html><meta charset="utf-8"><title>Слоги</title>{rows}', encoding="utf-8"
    )

    print(f"Создано: {created}, всего: {len(jobs)}, ошибок: {len(failed)}")
    for line in failed:
        print(line)


asyncio.run(main())

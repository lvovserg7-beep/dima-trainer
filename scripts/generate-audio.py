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
NUMBERS = (
    "ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать "
    "четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать двадцать"
).split()


def syllable_key(syllable: str) -> str:
    # Same rule as syllableKey() in src/audio.ts.
    return "-".join(format(ord(char), "x") for char in syllable)


# The voice reads some short syllables wrongly: "ла" comes out as "ло", "по" as "па", "ок" as "окей".
# A doubled vowel keeps the right sound. With "ы" it drifts towards "и", so it is used only for "а" and "о".
# The files in public/audio/syllables were checked by speech recognition, and some had their ends cut off.
# --force records them anew and loses that, so listen to the result in scripts/audio-review.html.
# БУЗ and ЗВЕЗ were cut out of "буззза" and "зве́ззза" to keep the final з voiced.
SYLLABLE_SPEECH = {
    "ОК": "окк", "ОТ": "о́т!", "ЖА": "жа", "ЛО": "ло", "ЗО": "зо", "МО": "мо!", "ЦО": "цо!",
    "БУ": "буу", "ЛЕ": "ле!", "ПЕ": "пее!", "ФЕ": "фе?", "ЦЕ": "цэээ", "СВЕ": "свее", "ЕЗД": "е́зд",
    "НАН": "нан!", "НИТ": "ниит!", "ТЕН": "те́н", "ТЕР": "теер?", "УК": "уук", "ПЧЕ": "пчээ",
}


def syllable_speech(syllable: str) -> str:
    if syllable in SYLLABLE_SPEECH:
        return SYLLABLE_SPEECH[syllable]
    text = syllable.lower()
    if len(text) > 1 and text[-1] in "ао":
        return text + text[-1]
    return text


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
    cards = json.loads((DATA / "cards.json").read_text(encoding="utf-8"))
    truth = json.loads((DATA / "truth.json").read_text(encoding="utf-8"))
    stories = json.loads((DATA / "stories.json").read_text(encoding="utf-8"))
    letters = json.loads((DATA / "letters.json").read_text(encoding="utf-8"))

    # Syllables of the first level: every consonant with every vowel.
    vowels = letters["allVowels"]
    consonants = letters["consonants"] + [x for x in letters["next"] if x not in vowels]
    first_level = {c + v for c in consonants for v in vowels} - set(letters["never"])
    syllables = sorted({s for w in words for s in w["syllables"]} | first_level)

    jobs = [(name, AUDIO / "numbers" / f"{n}.mp3", "-10%") for n, name in enumerate(NUMBERS)]
    jobs += [(c["fact"], AUDIO / "cards" / f"{c['id']}.mp3", "-10%") for c in cards]
    jobs += [(t["text"], AUDIO / "truth" / f"{t['id']}.mp3", "-10%") for t in truth]
    jobs += [(t["why"], AUDIO / "truth" / f"{t['id']}-why.mp3", "-10%") for t in truth]
    jobs += [(s["text"], AUDIO / "stories" / f"{s['id']}.mp3", "-12%") for s in stories]
    jobs += [("батарейка", AUDIO / "words" / "battery.mp3", "-15%")]
    jobs += [(w["word"].lower(), AUDIO / "words" / f"{w['id']}.mp3", "-15%") for w in words]
    jobs += [(syllable_speech(s), AUDIO / "syllables" / f"{syllable_key(s)}.mp3", "-25%") for s in syllables]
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

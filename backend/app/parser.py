"""Pure-Python Japanese subtitle/lyrics extractor and offline JMdict + batch Arabic lookup."""

import re
import sqlite3
from dataclasses import dataclass, replace
from functools import lru_cache

import httpx
from deep_translator import GoogleTranslator, MyMemoryTranslator
from jamdict import Jamdict
from janome.tokenizer import Tokenizer

from app.database import get_connection, utc_now_str

SRT_TIMESTAMP_RE = re.compile(
    r"^\d{1,2}:\d{2}:\d{2}[,\.]\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,\.]\d{3}"
)
LRC_TIMESTAMP_RE = re.compile(r"\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]")
TAG_RE = re.compile(r"<[^>]+>|\{[^}]*\}")
JAPANESE_CHAR_RE = re.compile(r"[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]")
PURE_HIRAGANA_RE = re.compile(r"^[\u3040-\u309Fー]+$")
PURE_KATAKANA_RE = re.compile(r"^[\u30A0-\u30FFー]+$")

EXCLUDED_NOUN_SUBTYPES = frozenset({"非自立", "代名詞", "数", "接尾", "特殊"})

JISHO_API_URL = "https://jisho.org/api/v1/search/words"
JISHO_HEADERS = {"User-Agent": "kanji-srs/1.0 (+https://github.com/jedord4/kanji-srs)"}
JISHO_TIMEOUT_SECONDS = 3.0
FALLBACK_ENGLISH_MEANING = "Definition pending"
FALLBACK_ARABIC_MEANING = "في انتظار الترجمة"


@dataclass(frozen=True)
class ExtractedWord:
    """A unique Japanese vocabulary item extracted from subtitles or lyrics."""

    kanji: str
    reading: str
    meaning: str
    arabic_meaning: str
    context_sentence: str


@lru_cache(maxsize=1)
def _get_tokenizer() -> Tokenizer:
    """Lazily initialize and cache the pure-Python Janome tokenizer."""
    return Tokenizer()


@lru_cache(maxsize=1)
def _get_jamdict() -> Jamdict:
    """Lazily initialize and cache the embedded offline JMdict database."""
    return Jamdict()


def katakana_to_hiragana(text: str) -> str:
    """Convert Katakana characters in text to Hiragana."""
    chars: list[str] = []
    for ch in text:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:
            chars.append(chr(code - 0x60))
        else:
            chars.append(ch)
    return "".join(chars)


def strip_subtitle_markup(raw_text: str, source_type: str = "txt") -> list[str]:
    """Strip timestamps, sequence numbers, and markup tags into clean Japanese lines."""
    normalized = raw_text.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    lines: list[str] = []

    for raw_line in normalized.split("\n"):
        line = raw_line.strip()
        if not line:
            continue

        if source_type == "ass" or line.startswith("Dialogue:"):
            if not line.startswith("Dialogue:"):
                continue
            parts = line.split(",", 9)
            if len(parts) < 10:
                continue
            line = parts[9].replace(r"\N", " ").replace(r"\n", " ").replace(r"\h", " ")
        elif source_type == "srt":
            if line.isdigit() or SRT_TIMESTAMP_RE.match(line):
                continue

        line = LRC_TIMESTAMP_RE.sub("", line)
        line = TAG_RE.sub("", line)
        line = re.sub(r"\s+", " ", line).strip()

        if line and JAPANESE_CHAR_RE.search(line):
            lines.append(line)

    return lines


def _resolve_base_reading(tokenizer: Tokenizer, base_form: str, surface_reading: str) -> str:
    """Return a clean hiragana/katakana reading for the dictionary base form."""
    if PURE_KATAKANA_RE.match(base_form):
        return base_form

    reading_kata = surface_reading
    if base_form != "*":
        base_tokens = list(tokenizer.tokenize(base_form))
        if len(base_tokens) == 1 and base_tokens[0].reading != "*":
            reading_kata = base_tokens[0].reading

    if not reading_kata or reading_kata == "*":
        return base_form
    return katakana_to_hiragana(reading_kata)


def _select_best_jamdict_entry(entries: list, word: str, reading: str | None = None):
    """Prefer the JMdict entry matching the reading and primary spelling."""
    norm_reading = katakana_to_hiragana(reading.strip()) if reading else ""

    if norm_reading:
        for entry in entries:
            kana_forms = {katakana_to_hiragana(k.text) for k in entry.kana_forms}
            kanji_forms = {k.text for k in entry.kanji_forms}
            if norm_reading in kana_forms and (word in kanji_forms or word in kana_forms):
                return entry

    for entry in entries:
        primary_kanji = entry.kanji_forms[0].text if entry.kanji_forms else ""
        primary_kana = entry.kana_forms[0].text if entry.kana_forms else ""
        if word == primary_kanji or word == primary_kana:
            return entry

    return entries[0]


def _fetch_jamdict_english(word: str, reading: str | None = None) -> str | None:
    """Look up concise English glosses from the embedded offline JMdict database."""
    try:
        result = _get_jamdict().lookup(word, lookup_chars=False, lookup_ne=False)
        if not result.entries:
            return None

        entry = _select_best_jamdict_entry(result.entries, word, reading=reading)
        if not entry.senses:
            return None

        glosses = [g.text.strip() for g in entry.senses[0].gloss[:3] if g.text.strip()]
        concise = "; ".join(glosses)
        return concise[:500] if concise else None
    except Exception:
        return None


def _fetch_jisho_english(word: str) -> tuple[str | None, bool]:
    """Query Jisho's public API as a secondary fallback for concise English definitions."""
    try:
        response = httpx.get(
            JISHO_API_URL,
            params={"keyword": word},
            headers=JISHO_HEADERS,
            timeout=JISHO_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
        entries = payload.get("data") or []
        if not entries:
            return None, False
        senses = entries[0].get("senses") or []
        if not senses:
            return None, False
        definitions = senses[0].get("english_definitions") or []
        concise = "; ".join(str(d).strip() for d in definitions[:3] if str(d).strip())
        return (concise[:500] if concise else None), False
    except (httpx.HTTPError, OSError):
        return None, True
    except Exception:
        return None, False



def _batch_translate_to_arabic(texts: list[str], source: str = "en") -> list[str | None]:
    """Translate English definitions to Arabic in packed newline blocks via MyMemory + Google fallback."""
    if not texts:
        return []
    results: list[str | None] = [None] * len(texts)
    # Pack ~15 short definitions per request (~400 chars max for MyMemory's 500-char query limit)
    batch: list[tuple[int, str]] = []
    batch_chars = 0

    def _flush(items: list[tuple[int, str]]) -> None:
        if not items:
            return
        joined = "\n".join(t for _, t in items)
        translated_block: str | None = None
        for translator_cls in (MyMemoryTranslator, GoogleTranslator):
            try:
                res = translator_cls(source=source, target="ar").translate(joined)
                if res and str(res).strip():
                    translated_block = str(res).strip()
                    break
            except Exception:
                continue
        if not translated_block:
            return
        lines = [line.strip() for line in translated_block.split("\n")]
        if len(lines) == len(items):
            for (orig_idx, _), ar_line in zip(items, lines):
                results[orig_idx] = ar_line[:500] if ar_line else None
        else:
            # Fallback if line count shifted: translate individually via MyMemory
            for orig_idx, single_txt in items:
                try:
                    single_res = MyMemoryTranslator(source=source, target="ar").translate(single_txt)
                    results[orig_idx] = str(single_res).strip()[:500] if single_res else None
                except Exception:
                    pass

    for idx, text in enumerate(texts):
        clean = text.replace("\n", " ").strip()[:120]
        if batch and (batch_chars + len(clean) + 1 > 420):
            _flush(batch)
            batch = []
            batch_chars = 0
        batch.append((idx, clean))
        batch_chars += len(clean) + 1
    _flush(batch)
    return results


def _is_placeholder_meaning(meaning: str, arabic_meaning: str) -> bool:
    """Return True if a cached or stored meaning is a legacy or fallback placeholder."""
    return (
        not meaning
        or "from import" in meaning
        or meaning == FALLBACK_ENGLISH_MEANING
        or not arabic_meaning
        or "مستخرج من النص" in arabic_meaning
        or arabic_meaning == FALLBACK_ARABIC_MEANING
    )


def batch_lookup_meanings(
    items: list[tuple[str, str | None]],
    conn: sqlite3.Connection | None = None,
) -> dict[str, tuple[str, str]]:
    """Resolve English (offline JMdict) and batch-translated Arabic meanings rapidly."""
    resolved: dict[str, tuple[str, str]] = {}
    unique_items: dict[str, str | None] = {}
    for word, reading in items:
        if word not in unique_items:
            unique_items[word] = reading

    if not unique_items:
        return resolved

    # 1. Check SQLite cache first
    uncached: list[tuple[str, str | None]] = []
    if conn is not None:
        for word, reading in unique_items.items():
            row = conn.execute(
                "SELECT meaning, arabic_meaning FROM dictionary_cache WHERE word = ?",
                (word,),
            ).fetchone()
            if row is not None and not _is_placeholder_meaning(
                str(row["meaning"]), str(row["arabic_meaning"])
            ):
                resolved[word] = (str(row["meaning"]), str(row["arabic_meaning"]))
            else:
                uncached.append((word, reading))
    else:
        uncached = list(unique_items.items())

    if not uncached:
        return resolved

    # 2. Fast offline JMdict lookup for all uncached words (< 0.05s for 100 words)
    english_map: dict[str, str | None] = {}
    jisho_budget = 5  # Cap external Jisho fallbacks so imports never hang
    for word, reading in uncached:
        en = _fetch_jamdict_english(word, reading=reading)
        if not en and jisho_budget > 0:
            jisho_budget -= 1
            en, net_err = _fetch_jisho_english(word)
            if net_err:
                jisho_budget = 0
        english_map[word] = en

    # 3. Single batch translation for English -> Arabic, and JA -> Arabic where EN missing
    en_words = [w for w, en in english_map.items() if en]
    en_texts = [english_map[w] for w in en_words if english_map[w]]
    en_ar_results = _batch_translate_to_arabic(en_texts, source="en")
    arabic_map: dict[str, str | None] = dict(zip(en_words, en_ar_results))

    missing_en_words = [w for w, en in english_map.items() if not en]
    if missing_en_words:
        ja_ar_results = _batch_translate_to_arabic(missing_en_words, source="ja")
        for w, ar in zip(missing_en_words, ja_ar_results):
            arabic_map[w] = ar

    # 4. Assemble and persist valid lookups into dictionary_cache
    now_str = utc_now_str()
    cache_rows: list[tuple[str, str, str, str]] = []
    for word, _ in uncached:
        final_en = english_map.get(word) or FALLBACK_ENGLISH_MEANING
        final_ar = arabic_map.get(word) or FALLBACK_ARABIC_MEANING
        resolved[word] = (final_en, final_ar)
        if not _is_placeholder_meaning(final_en, final_ar):
            cache_rows.append((word, final_en, final_ar, now_str))

    if conn is not None and cache_rows:
        conn.executemany(
            """
            INSERT OR REPLACE INTO dictionary_cache (word, meaning, arabic_meaning, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            cache_rows,
        )

    return resolved


def lookup_word_meanings(
    word: str,
    reading: str | None = None,
    conn: sqlite3.Connection | None = None,
    memory_cache: dict[str, tuple[str, str]] | None = None,
    network_failed: list[bool] | None = None,
) -> tuple[str, str]:
    """Single-word wrapper kept for backward compatibility with existing tests."""
    if memory_cache is not None and word in memory_cache:
        return memory_cache[word]
    if conn is not None:
        res = batch_lookup_meanings([(word, reading)], conn=conn)[word]
    else:
        with get_connection() as temp_conn:
            res = batch_lookup_meanings([(word, reading)], conn=temp_conn)[word]
    if memory_cache is not None:
        memory_cache[word] = res
    return res


def extract_vocabulary(raw_text: str, source_type: str = "txt") -> list[ExtractedWord]:
    """Extract unique Japanese content words (nouns, verbs, adjectives) with context lines."""
    cleaned_lines = strip_subtitle_markup(raw_text, source_type=source_type)
    if not cleaned_lines:
        return []

    tokenizer = _get_tokenizer()
    seen_words: set[str] = set()
    extracted: list[ExtractedWord] = []

    for sentence in cleaned_lines:
        for token in tokenizer.tokenize(sentence):
            pos_parts = token.part_of_speech.split(",")
            pos_major = pos_parts[0]
            pos_sub = pos_parts[1] if len(pos_parts) > 1 else ""

            if pos_major == "名詞":
                if pos_sub in EXCLUDED_NOUN_SUBTYPES:
                    continue
            elif pos_major in ("動詞", "形容詞"):
                if pos_sub != "自立":
                    continue
            else:
                continue

            base_form = token.base_form if token.base_form != "*" else token.surface
            if not base_form or not JAPANESE_CHAR_RE.search(base_form):
                continue

            if len(base_form) == 1 and PURE_HIRAGANA_RE.match(base_form):
                continue

            if base_form in seen_words:
                continue
            seen_words.add(base_form)

            reading = _resolve_base_reading(tokenizer, base_form, token.reading)
            extracted.append(
                ExtractedWord(
                    kanji=base_form[:100],
                    reading=reading[:200],
                    meaning=FALLBACK_ENGLISH_MEANING,
                    arabic_meaning=FALLBACK_ARABIC_MEANING,
                    context_sentence=sentence[:1000],
                )
            )

    return extracted


def enrich_vocabulary_meanings(
    words: list[ExtractedWord],
    conn: sqlite3.Connection | None = None,
) -> list[ExtractedWord]:
    """Attach cached or batch-looked-up English and Arabic meanings to extracted words."""
    lookup_map = batch_lookup_meanings(
        [(w.kanji, w.reading) for w in words],
        conn=conn,
    )
    return [
        replace(
            word,
            meaning=lookup_map[word.kanji][0],
            arabic_meaning=lookup_map[word.kanji][1],
        )
        for word in words
    ]
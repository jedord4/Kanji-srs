"""Pure-Python Japanese subtitle (.srt/.ass) and lyrics (.txt) vocabulary extractor."""

import re
from dataclasses import dataclass
from functools import lru_cache

from janome.tokenizer import Tokenizer

SRT_TIMESTAMP_RE = re.compile(
    r"^\d{1,2}:\d{2}:\d{2}[,\.]\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,\.]\d{3}"
)
LRC_TIMESTAMP_RE = re.compile(r"\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]")
TAG_RE = re.compile(r"<[^>]+>|\{[^}]*\}")
JAPANESE_CHAR_RE = re.compile(r"[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]")
PURE_HIRAGANA_RE = re.compile(r"^[\u3040-\u309Fー]+$")
PURE_KATAKANA_RE = re.compile(r"^[\u30A0-\u30FFー]+$")

EXCLUDED_NOUN_SUBTYPES = frozenset({"非自立", "代名詞", "数", "接尾", "特殊"})

POS_LABELS: dict[str, tuple[str, str]] = {
    "名詞": ("Noun (from import)", "اسم (مستخرج من النص)"),
    "動詞": ("Verb (from import)", "فعل (مستخرج من النص)"),
    "形容詞": ("Adjective (from import)", "صفة (مستخرجة من النص)"),
}


@dataclass(frozen=True)
class ExtractedWord:
    """A unique Japanese vocabulary item extracted from subtitles or lyrics."""

    kanji: str
    reading: str
    meaning: str
    meaning_ar: str
    context_sentence: str


@lru_cache(maxsize=1)
def _get_tokenizer() -> Tokenizer:
    """Lazily initialize and cache the pure-Python Janome tokenizer."""
    return Tokenizer()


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

        # Strip LRC lyric timestamps, HTML tags, and ASS override braces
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
    if base_form != "*" and reading_kata == "*":
        tokens = list(tokenizer.tokenize(base_form))
        if len(tokens) == 1 and tokens[0].reading != "*":
            reading_kata = tokens[0].reading
    elif base_form != "*":
        # Re-read the dictionary base form so conjugated verbs get base readings (e.g. 走る -> はしる)
        base_tokens = list(tokenizer.tokenize(base_form))
        if len(base_tokens) == 1 and base_tokens[0].reading != "*":
            reading_kata = base_tokens[0].reading

    if not reading_kata or reading_kata == "*":
        return base_form
    return katakana_to_hiragana(reading_kata)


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

            # Skip single-character pure hiragana words to avoid kana noise
            if len(base_form) == 1 and PURE_HIRAGANA_RE.match(base_form):
                continue

            if base_form in seen_words:
                continue
            seen_words.add(base_form)

            reading = _resolve_base_reading(tokenizer, base_form, token.reading)
            pos_en, pos_ar = POS_LABELS[pos_major]
            extracted.append(
                ExtractedWord(
                    kanji=base_form[:100],
                    reading=reading[:200],
                    meaning=pos_en,
                    meaning_ar=pos_ar,
                    context_sentence=sentence[:1000],
                )
            )

    return extracted

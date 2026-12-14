"""SQLite persistence layer, schema initialization, and initial deck seeding."""

import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "kanji_srs.db"
DEFAULT_DECK_NAME = "General Immersion"
MASTERED_INTERVAL_DAYS = 21

SEED_CARDS: tuple[tuple[str, str, str, str, str, str], ...] = (
    (
        "変革",
        "へんかく (henkaku)",
        "transformation; reform; revolution",
        "تحوّل جذري؛ إصلاح؛ تغيير شامل",
        "生成AIはソフトウェア開発の現場に大きな変革をもたらした。",
        "N1",
    ),
    (
        "挑戦",
        "ちょうせん (chousen)",
        "challenge; endeavor",
        "تحدٍّ؛ خوض تجربة جديدة",
        "新しいプログラミング言語の習得に挑戦する。",
        "N3",
    ),
    (
        "開発",
        "かいはつ (kaihatsu)",
        "development (software, product, R&D)",
        "تطوير (برمجيات، منتجات، بحث وتطوير)",
        "分散システムのバックエンド開発を担当しています。",
        "N3",
    ),
    (
        "検証",
        "けんしょう (kenshou)",
        "verification; validation; testing",
        "تحقّق؛ فحص؛ اختبار",
        "本番環境へデプロイする前に、自動テストで動作を検証する。",
        "N2",
    ),
    (
        "継続",
        "けいぞく (keizoku)",
        "continuation; persistence",
        "استمرارية؛ مواظبة",
        "毎日少しずつ漢字を復習する継続力が大切だ。",
        "N3",
    ),
    (
        "改善",
        "かいぜん (kaizen)",
        "improvement; optimization",
        "تحسين؛ تطوير مستمر",
        "クエリの実行計画を見直し、レスポンス速度を改善した。",
        "N3",
    ),
    (
        "設計",
        "せっけい (sekkei)",
        "design; architecture",
        "تصميم؛ هندسة معمارية",
        "拡張性の高いAPI設計を心がけている。",
        "N2",
    ),
    (
        "習慣",
        "しゅうかん (shuukan)",
        "habit; daily routine",
        "عادة؛ روتين يومي",
        "朝のコーヒーを飲みながら単語を復習するのが習慣になった。",
        "N4",
    ),
)


def format_utc(dt: datetime) -> str:
    """Format a datetime as a sortable ISO-8601 UTC string (YYYY-MM-DDTHH:MM:SSZ)."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def utc_now_str() -> str:
    """Return the current UTC timestamp formatted for SQLite storage and queries."""
    return format_utc(datetime.now(timezone.utc))


def get_db_path() -> Path:
    """Resolve the SQLite file path from DATABASE_PATH or the default location."""
    return Path(os.getenv("DATABASE_PATH", str(DEFAULT_DB_PATH)))


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    """Yield a parameterized SQLite connection with Row factory and auto-commit."""
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def get_or_create_default_deck_id(conn: sqlite3.Connection, now_str: str | None = None) -> int:
    """Return the ID of the default 'General Immersion' deck, creating it if needed."""
    row = conn.execute(
        "SELECT id FROM decks WHERE name = ? ORDER BY id ASC LIMIT 1",
        (DEFAULT_DECK_NAME,),
    ).fetchone()
    if row is not None:
        return int(row["id"])

    cursor = conn.execute(
        "INSERT INTO decks (name, source_type, created_at) VALUES (?, 'manual', ?)",
        (DEFAULT_DECK_NAME, now_str or utc_now_str()),
    )
    return int(cursor.lastrowid)


def init_db() -> None:
    """Create tables if missing, migrate columns, and seed initial deck & cards."""
    now_str = utc_now_str()
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS decks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                source_type TEXT NOT NULL DEFAULT 'manual',
                created_at TEXT NOT NULL
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS dictionary_cache (
                word TEXT PRIMARY KEY,
                meaning TEXT NOT NULL,
                arabic_meaning TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        # Remove stale placeholder entries from earlier imports
        conn.execute(
            """
            DELETE FROM dictionary_cache
            WHERE meaning LIKE '%from import%'
               OR arabic_meaning LIKE '%مستخرج من النص%'
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                deck_id INTEGER REFERENCES decks(id),
                kanji TEXT NOT NULL,
                reading TEXT NOT NULL,
                meaning TEXT NOT NULL DEFAULT '',
                arabic_meaning TEXT NOT NULL DEFAULT '',
                context_sentence TEXT NOT NULL DEFAULT '',
                jlpt_level TEXT NOT NULL DEFAULT 'N3',
                repetitions INTEGER NOT NULL DEFAULT 0,
                interval_days INTEGER NOT NULL DEFAULT 0,
                ease_factor REAL NOT NULL DEFAULT 2.5,
                next_review_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )

        columns = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(cards)").fetchall()
        }
        if "arabic_meaning" not in columns:
            conn.execute("ALTER TABLE cards ADD COLUMN arabic_meaning TEXT NOT NULL DEFAULT ''")
        if "meaning_ar" in columns:
            conn.execute(
                "UPDATE cards SET arabic_meaning = meaning_ar WHERE arabic_meaning = '' AND meaning_ar != ''"
            )
        if "deck_id" not in columns:
            conn.execute("ALTER TABLE cards ADD COLUMN deck_id INTEGER REFERENCES decks(id)")

        default_deck_id = get_or_create_default_deck_id(conn, now_str)
        conn.execute(
            "UPDATE cards SET deck_id = ? WHERE deck_id IS NULL",
            (default_deck_id,),
        )

        row = conn.execute("SELECT COUNT(*) AS count FROM cards").fetchone()
        if row is not None and row["count"] == 0:
            conn.executemany(
                """
                INSERT INTO cards (
                    deck_id, kanji, reading, meaning, arabic_meaning, context_sentence, jlpt_level,
                    repetitions, interval_days, ease_factor, next_review_at, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 2.5, ?, ?)
                """,
                [
                    (
                        default_deck_id,
                        kanji,
                        reading,
                        meaning,
                        arabic_meaning,
                        sentence,
                        jlpt,
                        now_str,
                        now_str,
                    )
                    for kanji, reading, meaning, arabic_meaning, sentence, jlpt in SEED_CARDS
                ],
            )
        else:
            # Backfill Arabic meanings for pre-existing seeded cards if blank
            conn.executemany(
                "UPDATE cards SET arabic_meaning = ? WHERE kanji = ? AND arabic_meaning = ''",
                [(arabic_meaning, kanji) for kanji, _, _, arabic_meaning, _, _ in SEED_CARDS],
            )

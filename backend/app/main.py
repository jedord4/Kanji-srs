"""FastAPI application and HTTP routes for kanji-srs."""

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from app.database import (
    MASTERED_INTERVAL_DAYS,
    format_utc,
    get_connection,
    get_or_create_default_deck_id,
    init_db,
    utc_now_str,
)
from app.parser import (
    FALLBACK_ARABIC_MEANING,
    FALLBACK_ENGLISH_MEANING,
    batch_lookup_meanings,
    enrich_vocabulary_meanings,
    extract_vocabulary,
    lookup_word_meanings,
)
from app.schemas import (
    CardCreate,
    CardResponse,
    DeckImportResponse,
    DeckResponse,
    JLPTLevel,
    RefreshMeaningsResponse,
    ReviewRequest,
    StatsResponse,
)
from app.srs import calculate_next_review, card_mastery_score

ALLOWED_EXTENSIONS = {".srt", ".ass", ".txt"}


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite schema and seed data on application startup."""
    init_db()
    yield


app = FastAPI(
    title="kanji-srs API",
    description="Japanese Kanji & Vocabulary Spaced Repetition (SM-2) backend",
    version="1.1.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _build_deck_summary(conn, deck_row, now_str: str) -> DeckResponse:
    """Compute total_cards, due_cards, and 0-100 comprehension_percent for a deck."""
    cards = conn.execute(
        "SELECT repetitions, interval_days, next_review_at FROM cards WHERE deck_id = ?",
        (deck_row["id"],),
    ).fetchall()
    total_cards = len(cards)
    due_cards = sum(1 for card in cards if card["next_review_at"] <= now_str)
    if total_cards == 0:
        comprehension = 0.0
    else:
        total_mastery = sum(
            card_mastery_score(card["repetitions"], card["interval_days"]) for card in cards
        )
        comprehension = round(total_mastery / total_cards, 1)

    return DeckResponse(
        id=deck_row["id"],
        name=deck_row["name"],
        source_type=deck_row["source_type"],
        created_at=deck_row["created_at"],
        total_cards=total_cards,
        due_cards=due_cards,
        comprehension_percent=comprehension,
    )


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Liveness probe for Docker, Nginx, and CI health checks."""
    return {"status": "ok"}


@app.get("/api/decks", response_model=list[DeckResponse], tags=["Decks"])
def list_decks() -> list[DeckResponse]:
    """Return all decks with card counts and 0-100% SRS comprehension progress."""
    now_str = utc_now_str()
    with get_connection() as conn:
        deck_rows = conn.execute("SELECT * FROM decks ORDER BY id ASC").fetchall()
        return [_build_deck_summary(conn, row, now_str) for row in deck_rows]


@app.post(
    "/api/decks/import",
    response_model=DeckImportResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Decks"],
)
async def import_deck(
    name: str = Form(..., description="Name for the new deck"),
    text: str = Form(default="", description="Pasted Japanese lyrics or subtitle lines"),
    file: UploadFile | None = File(default=None, description="Optional .srt, .ass, or .txt file"),
) -> DeckImportResponse:
    """Extract unique Japanese vocabulary from uploaded subtitles/lyrics into a new deck."""
    deck_name = name.strip()
    if not deck_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Deck name cannot be empty.",
        )

    source_type = "lyrics"
    raw_content = text.strip()

    if file is not None and file.filename:
        ext = Path(file.filename).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Unsupported file type. Upload a .srt, .ass, or .txt file.",
            )
        source_type = ext.lstrip(".")
        raw_bytes = await file.read()
        try:
            raw_content = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            raw_content = raw_bytes.decode("utf-8", errors="replace")

    if not raw_content.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide either a subtitle/lyrics file or pasted Japanese text.",
        )

    extracted = extract_vocabulary(raw_content, source_type=source_type)
    if not extracted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No Japanese vocabulary words could be extracted from the provided input.",
        )

    now_str = utc_now_str()
    with get_connection() as conn:
        enriched = enrich_vocabulary_meanings(extracted, conn=conn)
        cursor = conn.execute(
            "INSERT INTO decks (name, source_type, created_at) VALUES (?, ?, ?)",
            (deck_name, source_type, now_str),
        )
        deck_id = int(cursor.lastrowid)

        conn.executemany(
            """
            INSERT INTO cards (
                deck_id, kanji, reading, meaning, arabic_meaning, context_sentence, jlpt_level,
                repetitions, interval_days, ease_factor, next_review_at, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, 'Custom', 0, 0, 2.5, ?, ?)
            """,
            [
                (
                    deck_id,
                    word.kanji,
                    word.reading,
                    word.meaning,
                    word.arabic_meaning,
                    word.context_sentence,
                    now_str,
                    now_str,
                )
                for word in enriched
            ],
        )

        deck_row = conn.execute("SELECT * FROM decks WHERE id = ?", (deck_id,)).fetchone()
        summary = _build_deck_summary(conn, deck_row, now_str)

    return DeckImportResponse(deck=summary, imported_count=len(enriched))


@app.get("/api/cards", response_model=list[CardResponse], tags=["Cards"])
def list_cards(
    jlpt: JLPTLevel | None = Query(default=None, description="Optional JLPT level filter"),
    deck_id: int | None = Query(default=None, description="Optional deck ID filter"),
) -> list[CardResponse]:
    """Return vocabulary cards, optionally filtered by JLPT level and/or deck_id."""
    clauses: list[str] = []
    params: list[object] = []

    if jlpt is not None:
        clauses.append("jlpt_level = ?")
        params.append(jlpt)
    if deck_id is not None:
        clauses.append("deck_id = ?")
        params.append(deck_id)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT * FROM cards {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
    return [CardResponse(**dict(row)) for row in rows]


@app.get("/api/cards/due", response_model=list[CardResponse], tags=["Cards"])
def list_due_cards(
    deck_id: int | None = Query(default=None, description="Optional deck ID filter"),
) -> list[CardResponse]:
    """Return due cards (next_review_at <= current UTC time), optionally filtered by deck."""
    now_str = utc_now_str()
    clauses = ["next_review_at <= ?"]
    params: list[object] = [now_str]

    if deck_id is not None:
        clauses.append("deck_id = ?")
        params.append(deck_id)

    where_sql = " AND ".join(clauses)
    with get_connection() as conn:
        rows = conn.execute(
            f"""
            SELECT * FROM cards
            WHERE {where_sql}
            ORDER BY next_review_at ASC, id ASC
            """,
            params,
        ).fetchall()
    return [CardResponse(**dict(row)) for row in rows]


@app.post(
    "/api/cards",
    response_model=CardResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Cards"],
)
def create_card(payload: CardCreate) -> CardResponse:
    """Create a new vocabulary card scheduled for immediate review."""
    now_str = utc_now_str()
    with get_connection() as conn:
        if payload.deck_id is None:
            target_deck_id = get_or_create_default_deck_id(conn, now_str)
        else:
            deck_exists = conn.execute(
                "SELECT id FROM decks WHERE id = ?",
                (payload.deck_id,),
            ).fetchone()
            if deck_exists is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Deck {payload.deck_id} not found.",
                )
            target_deck_id = payload.deck_id

        cursor = conn.execute(
            """
            INSERT INTO cards (
                deck_id, kanji, reading, meaning, arabic_meaning, context_sentence, jlpt_level,
                repetitions, interval_days, ease_factor, next_review_at, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 2.5, ?, ?)
            """,
            (
                target_deck_id,
                payload.kanji,
                payload.reading,
                payload.meaning,
                payload.arabic_meaning,
                payload.context_sentence,
                payload.jlpt_level,
                now_str,
                now_str,
            ),
        )
        row = conn.execute(
            "SELECT * FROM cards WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return CardResponse(**dict(row))

@app.post(
    "/api/cards/refresh-meanings",
    response_model=RefreshMeaningsResponse,
    tags=["Cards"],
)
def refresh_card_meanings() -> RefreshMeaningsResponse:
    """Repair existing cards with placeholder meanings using JMdict + batch Arabic translation."""
    updated_count = 0

    with get_connection() as conn:
        conn.execute(
            """
            DELETE FROM dictionary_cache
            WHERE meaning LIKE '%from import%'
               OR arabic_meaning LIKE '%مستخرج من النص%'
            """
        )

        rows = conn.execute(
            """
            SELECT id, kanji, reading, meaning, arabic_meaning
            FROM cards
            WHERE meaning LIKE '%from import%'
               OR meaning = ?
               OR meaning = ''
               OR arabic_meaning LIKE '%مستخرج من النص%'
               OR arabic_meaning = ?
               OR arabic_meaning = ''
            """,
            (FALLBACK_ENGLISH_MEANING, FALLBACK_ARABIC_MEANING),
        ).fetchall()

        if not rows:
            return RefreshMeaningsResponse(updated_count=0)

        lookup_map = batch_lookup_meanings(
            [(row["kanji"], row["reading"]) for row in rows],
            conn=conn,
        )

        updates: list[tuple[str, str, int]] = []
        for row in rows:
            new_en, new_ar = lookup_map[row["kanji"]]
            if new_en != row["meaning"] or new_ar != row["arabic_meaning"]:
                updates.append((new_en, new_ar, row["id"]))

        if updates:
            conn.executemany(
                "UPDATE cards SET meaning = ?, arabic_meaning = ? WHERE id = ?",
                updates,
            )
            updated_count = len(updates)

    return RefreshMeaningsResponse(updated_count=updated_count)


@app.post("/api/cards/{card_id}/review", response_model=CardResponse, tags=["Study"])
def review_card(card_id: int, payload: ReviewRequest) -> CardResponse:
    """Grade a card with SM-2 scheduling and persist the updated review state."""
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM cards WHERE id = ?",
            (card_id,),
        ).fetchone()
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Card {card_id} not found.",
            )

        srs_update = calculate_next_review(
            repetitions=existing["repetitions"],
            interval_days=existing["interval_days"],
            ease_factor=existing["ease_factor"],
            grade=payload.grade,
        )
        next_review_str = format_utc(srs_update.next_review_at)

        conn.execute(
            """
            UPDATE cards
            SET repetitions = ?, interval_days = ?, ease_factor = ?, next_review_at = ?
            WHERE id = ?
            """,
            (
                srs_update.repetitions,
                srs_update.interval_days,
                srs_update.ease_factor,
                next_review_str,
                card_id,
            ),
        )
        updated = conn.execute(
            "SELECT * FROM cards WHERE id = ?",
            (card_id,),
        ).fetchone()
    return CardResponse(**dict(updated))


@app.delete(
    "/api/cards/{card_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Cards"],
)
def delete_card(card_id: int) -> Response:
    """Delete a vocabulary card by ID."""
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM cards WHERE id = ?", (card_id,))
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Card {card_id} not found.",
            )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/stats", response_model=StatsResponse, tags=["Stats"])
def get_stats(
    deck_id: int | None = Query(default=None, description="Optional deck ID filter"),
) -> StatsResponse:
    """Return total cards, currently due count, mastered count, and JLPT breakdown."""
    now_str = utc_now_str()
    where_sql = "WHERE deck_id = ?" if deck_id is not None else ""
    deck_params: tuple[object, ...] = (deck_id,) if deck_id is not None else ()

    with get_connection() as conn:
        summary = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_cards,
                SUM(CASE WHEN next_review_at <= ? THEN 1 ELSE 0 END) AS due_today,
                SUM(CASE WHEN interval_days >= ? THEN 1 ELSE 0 END) AS mastered
            FROM cards
            {where_sql}
            """,
            (now_str, MASTERED_INTERVAL_DAYS, *deck_params),
        ).fetchone()
        jlpt_rows = conn.execute(
            f"SELECT jlpt_level, COUNT(*) AS count FROM cards {where_sql} GROUP BY jlpt_level",
            deck_params,
        ).fetchall()

    by_jlpt = {row["jlpt_level"]: row["count"] for row in jlpt_rows}
    return StatsResponse(
        total_cards=summary["total_cards"] or 0,
        due_today=summary["due_today"] or 0,
        mastered=summary["mastered"] or 0,
        by_jlpt=by_jlpt,
    )

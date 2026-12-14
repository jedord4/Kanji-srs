"""FastAPI application and HTTP routes for kanji-srs."""

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware

from app.database import MASTERED_INTERVAL_DAYS, format_utc, get_connection, init_db, utc_now_str
from app.schemas import CardCreate, CardResponse, JLPTLevel, ReviewRequest, StatsResponse
from app.srs import calculate_next_review


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite schema and seed data on application startup."""
    init_db()
    yield


app = FastAPI(
    title="kanji-srs API",
    description="Japanese Kanji & Vocabulary Spaced Repetition (SM-2) backend",
    version="1.0.0",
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


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Liveness probe for Docker, Nginx, and CI health checks."""
    return {"status": "ok"}


@app.get("/api/cards", response_model=list[CardResponse], tags=["Cards"])
def list_cards(
    jlpt: JLPTLevel | None = Query(default=None, description="Optional JLPT level filter"),
) -> list[CardResponse]:
    """Return all vocabulary cards, optionally filtered by JLPT level."""
    with get_connection() as conn:
        if jlpt is not None:
            rows = conn.execute(
                "SELECT * FROM cards WHERE jlpt_level = ? ORDER BY id DESC",
                (jlpt,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM cards ORDER BY id DESC").fetchall()
    return [CardResponse(**dict(row)) for row in rows]


@app.get("/api/cards/due", response_model=list[CardResponse], tags=["Cards"])
def list_due_cards() -> list[CardResponse]:
    """Return all cards whose next_review_at timestamp is due at or before current UTC time."""
    now_str = utc_now_str()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM cards
            WHERE next_review_at <= ?
            ORDER BY next_review_at ASC, id ASC
            """,
            (now_str,),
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
        cursor = conn.execute(
            """
            INSERT INTO cards (
                kanji, reading, meaning, meaning_ar, context_sentence, jlpt_level,
                repetitions, interval_days, ease_factor, next_review_at, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, 0, 0, 2.5, ?, ?)
            """,
            (
                payload.kanji,
                payload.reading,
                payload.meaning,
                payload.meaning_ar,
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
def get_stats() -> StatsResponse:
    """Return total cards, currently due count, mastered count, and JLPT breakdown."""
    now_str = utc_now_str()
    with get_connection() as conn:
        summary = conn.execute(
            """
            SELECT
                COUNT(*) AS total_cards,
                SUM(CASE WHEN next_review_at <= ? THEN 1 ELSE 0 END) AS due_today,
                SUM(CASE WHEN interval_days >= ? THEN 1 ELSE 0 END) AS mastered
            FROM cards
            """,
            (now_str, MASTERED_INTERVAL_DAYS),
        ).fetchone()
        jlpt_rows = conn.execute(
            "SELECT jlpt_level, COUNT(*) AS count FROM cards GROUP BY jlpt_level"
        ).fetchall()

    by_jlpt = {row["jlpt_level"]: row["count"] for row in jlpt_rows}
    return StatsResponse(
        total_cards=summary["total_cards"] or 0,
        due_today=summary["due_today"] or 0,
        mastered=summary["mastered"] or 0,
        by_jlpt=by_jlpt,
    )

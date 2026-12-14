"""Automated API and SM-2 scheduler tests for kanji-srs."""

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import parser as parser_module
from app.database import get_connection
from app.main import app
from app.parser import (
    FALLBACK_ARABIC_MEANING,
    FALLBACK_ENGLISH_MEANING,
    extract_vocabulary,
)
from app.srs import calculate_next_review, card_mastery_score


@pytest.fixture()
def client(tmp_path, monkeypatch) -> TestClient:
    """Provide a TestClient backed by an isolated temporary SQLite database."""
    db_file = tmp_path / "test_kanji_srs.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    with TestClient(app) as test_client:
        yield test_client


def test_health_check(client: TestClient) -> None:
    """GET /health returns 200 with ok status."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_sm2_math_all_grades() -> None:
    """Pure SM-2 scheduler computes expected intervals, reps, and ease factors."""
    fixed_now = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)

    # First-time card graded "again": resets reps, short relearn delay, lowers ease
    again = calculate_next_review(2, 6, 2.5, "again", now=fixed_now)
    assert again.repetitions == 0
    assert again.interval_days == 0
    assert again.ease_factor == 2.3
    assert again.next_review_at == fixed_now + timedelta(minutes=10)

    # Ease factor never drops below 1.3
    again_floor = calculate_next_review(0, 0, 1.35, "again", now=fixed_now)
    assert again_floor.ease_factor == 1.3

    # First-time card graded "hard": 1 day, slight ease penalty
    hard = calculate_next_review(0, 0, 2.5, "hard", now=fixed_now)
    assert hard.repetitions == 1
    assert hard.interval_days == 1
    assert hard.ease_factor == 2.35
    assert hard.next_review_at == fixed_now + timedelta(days=1)

    # "good" progression: 1 day -> 6 days -> round(interval * ease_factor)
    good_1 = calculate_next_review(0, 0, 2.5, "good", now=fixed_now)
    assert (good_1.repetitions, good_1.interval_days, good_1.ease_factor) == (1, 1, 2.5)
    good_2 = calculate_next_review(1, 1, 2.5, "good", now=fixed_now)
    assert (good_2.repetitions, good_2.interval_days, good_2.ease_factor) == (2, 6, 2.5)
    good_3 = calculate_next_review(2, 6, 2.5, "good", now=fixed_now)
    assert (good_3.repetitions, good_3.interval_days) == (3, 15)
    assert good_3.next_review_at == fixed_now + timedelta(days=15)

    # "easy" boosts initial interval and ease factor
    easy = calculate_next_review(0, 0, 2.5, "easy", now=fixed_now)
    assert easy.repetitions == 1
    assert easy.interval_days == 4
    assert easy.ease_factor == 2.65
    assert easy.next_review_at == fixed_now + timedelta(days=4)


def test_create_card(client: TestClient) -> None:
    """POST /api/cards creates a new card and returns 201 Created."""
    payload = {
        "kanji": "実装",
        "reading": "じっそう (jissou)",
        "meaning": "implementation",
        "context_sentence": "新しい認証機能を実装する。",
        "jlpt_level": "N2",
    }
    response = client.post("/api/cards", json=payload)
    assert response.status_code == 201
    created = response.json()
    assert created["kanji"] == "実装"
    assert created["jlpt_level"] == "N2"
    assert created["repetitions"] == 0
    assert created["ease_factor"] == 2.5

    all_cards = client.get("/api/cards").json()
    assert any(card["id"] == created["id"] for card in all_cards)


def test_create_card_validation_error(client: TestClient) -> None:
    """POST /api/cards rejects blank fields or invalid JLPT levels with 422."""
    invalid_payload = {
        "kanji": "   ",
        "reading": "テスト",
        "meaning": "test",
        "jlpt_level": "N9",
    }
    response = client.post("/api/cards", json=invalid_payload)
    assert response.status_code == 422


def test_due_cards_filtering_and_review(client: TestClient) -> None:
    """Seeded cards start due; reviewing one schedules it out of the due queue."""
    initial_due = client.get("/api/cards/due").json()
    assert len(initial_due) == 8

    target_id = initial_due[0]["id"]
    review_resp = client.post(f"/api/cards/{target_id}/review", json={"grade": "good"})
    assert review_resp.status_code == 200
    reviewed = review_resp.json()
    assert reviewed["repetitions"] == 1
    assert reviewed["interval_days"] == 1

    remaining_due = client.get("/api/cards/due").json()
    assert len(remaining_due) == 7
    assert all(card["id"] != target_id for card in remaining_due)


def test_delete_card(client: TestClient) -> None:
    """DELETE /api/cards/{id} removes the card (204) and returns 404 thereafter."""
    cards = client.get("/api/cards").json()
    target_id = cards[0]["id"]

    delete_resp = client.delete(f"/api/cards/{target_id}")
    assert delete_resp.status_code == 204

    repeat_resp = client.delete(f"/api/cards/{target_id}")
    assert repeat_resp.status_code == 404


def test_create_card_arabic_only_and_seeded_arabic(client: TestClient) -> None:
    """Cards can be created with Arabic meaning only, and seeded cards include arabic_meaning."""
    seeded = client.get("/api/cards").json()
    assert all(card["arabic_meaning"] for card in seeded)

    ar_payload = {
        "kanji": "集中",
        "reading": "しゅうちゅう (shuuchuu)",
        "meaning": "",
        "arabic_meaning": "تركيز",
        "context_sentence": "勉強に集中する。",
        "jlpt_level": "N3",
    }
    response = client.post("/api/cards", json=ar_payload)
    assert response.status_code == 201
    assert response.json()["arabic_meaning"] == "تركيز"

    missing_both = {
        "kanji": "集中",
        "reading": "しゅうちゅう",
        "meaning": "   ",
        "arabic_meaning": "",
        "jlpt_level": "N3",
    }
    assert client.post("/api/cards", json=missing_both).status_code == 422


def test_jlpt_filter_and_stats(client: TestClient) -> None:
    """GET /api/cards?jlpt=N3 and GET /api/stats return accurate deck counts."""
    n3_cards = client.get("/api/cards", params={"jlpt": "N3"}).json()
    assert len(n3_cards) == 4
    assert all(card["jlpt_level"] == "N3" for card in n3_cards)

    stats = client.get("/api/stats").json()
    assert stats["total_cards"] == 8
    assert stats["due_today"] == 8
    assert stats["mastered"] == 0
    assert stats["by_jlpt"]["N3"] == 4


def test_srt_subtitle_parsing_extracts_content_words() -> None:
    """SRT parser strips timestamps/tags and extracts unique base words with context."""
    sample_srt = (
        "1\n"
        "00:00:01,000 --> 00:00:04,000\n"
        "<i>新しい世界を走った。</i>\n\n"
        "2\n"
        "00:00:05,500 --> 00:00:08,200\n"
        "世界を変える挑戦！\n"
    )
    words = extract_vocabulary(sample_srt, source_type="srt")
    kanjis = [w.kanji for w in words]

    assert "新しい" in kanjis
    assert "世界" in kanjis
    assert "走る" in kanjis  # Conjugated 走った resolves to dictionary base form 走る
    assert "挑戦" in kanjis
    assert kanjis.count("世界") == 1  # Deduplicated across lines

    world_card = next(w for w in words if w.kanji == "世界")
    assert world_card.reading == "せかい"
    assert world_card.context_sentence == "新しい世界を走った。"


def test_deck_import_filtering_and_comprehension_progress(
    client: TestClient, monkeypatch
) -> None:
    """POST /api/decks/import uses JMdict + translator, caches results, and tracks mastery."""
    jisho_calls: list[str] = []

    def fake_jisho(word: str) -> tuple[str | None, bool]:
        jisho_calls.append(word)
        return "term", False

    def fake_translate(text: str, source: str = "en") -> str | None:
        if source == "en" and "music" in text.lower():
            return "موسيقى"
        if source == "en" and "future" in text.lower():
            return "المستقبل"
        if source == "en" and "listen" in text.lower():
            return "يستمع"
        return "مصطلح"

    monkeypatch.setattr(parser_module, "_fetch_jisho_english", fake_jisho)
    monkeypatch.setattr(parser_module, "_translate_to_arabic", fake_translate)

    srt_bytes = (
        "1\n"
        "00:00:01,000 --> 00:00:03,000\n"
        "未来の音楽を聴く。\n"
    ).encode("utf-8")

    import_resp = client.post(
        "/api/decks/import",
        data={"name": "Episode 1"},
        files={"file": ("episode1.srt", srt_bytes, "text/plain")},
    )
    assert import_resp.status_code == 201
    imported = import_resp.json()
    deck_id = imported["deck"]["id"]
    assert imported["deck"]["name"] == "Episode 1"
    assert imported["deck"]["source_type"] == "srt"
    assert imported["imported_count"] == imported["deck"]["total_cards"]
    assert imported["imported_count"] >= 3
    assert imported["deck"]["comprehension_percent"] == 0.0
    assert jisho_calls == []  # Embedded JMdict resolved every word offline

    # Deck filtering on /api/cards and /api/cards/due
    deck_cards = client.get("/api/cards", params={"deck_id": deck_id}).json()
    deck_due = client.get("/api/cards/due", params={"deck_id": deck_id}).json()
    assert len(deck_cards) == imported["imported_count"]
    assert len(deck_due) == imported["imported_count"]

    music_card = next(c for c in deck_cards if c["kanji"] == "音楽")
    assert "music" in music_card["meaning"].lower()
    assert music_card["arabic_meaning"] == "موسيقى"

    # Verify dictionary_cache persisted the lookup and a repeat import hits the cache
    with get_connection() as conn:
        cached_row = conn.execute(
            "SELECT meaning, arabic_meaning FROM dictionary_cache WHERE word = ?",
            ("音楽",),
        ).fetchone()
        assert cached_row is not None
        assert cached_row["arabic_meaning"] == "موسيقى"

    translate_calls: list[str] = []
    monkeypatch.setattr(
        parser_module,
        "_translate_to_arabic",
        lambda text, source="en": translate_calls.append(text) or "مكرر",
    )
    repeat_resp = client.post(
        "/api/decks/import",
        data={"name": "Episode 1 Repeat", "text": "音楽"},
    )
    assert repeat_resp.status_code == 201
    assert translate_calls == []  # Cache hit: zero translator or network calls

    # Verify card_mastery_score scale directly
    assert card_mastery_score(0, 0) == 0.0
    assert card_mastery_score(1, 1) == 30.0
    assert card_mastery_score(2, 6) == 70.0
    assert card_mastery_score(4, 21) == 100.0

    # Review first card with "good" (1 day -> 30% mastery) and check deck comprehension_percent
    first_id = deck_due[0]["id"]
    client.post(f"/api/cards/{first_id}/review", json={"grade": "good"})

    decks = client.get("/api/decks").json()
    ep1 = next(d for d in decks if d["id"] == deck_id)
    expected_pct = round(30.0 / ep1["total_cards"], 1)
    assert ep1["comprehension_percent"] == expected_pct
    assert ep1["due_cards"] == ep1["total_cards"] - 1


def test_jamdict_fairness_lookup_and_refresh_meanings(client: TestClient, monkeypatch) -> None:
    """Embedded JMdict resolves 公平 properly and POST /api/cards/refresh-meanings repairs legacy cards."""
    gloss = parser_module._fetch_jamdict_english("公平", reading="こうへい")
    assert gloss is not None
    assert "fairness" in gloss.lower()
    assert "impartiality" in gloss.lower()

    # Seed legacy bad cache entry and legacy placeholder card
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO dictionary_cache (word, meaning, arabic_meaning, updated_at)
            VALUES ('公平', 'Noun (from import)', 'اسم (مستخرج من النص)', '2026-01-01T00:00:00Z')
            """
        )
        conn.execute(
            """
            INSERT INTO cards (
                deck_id, kanji, reading, meaning, arabic_meaning, context_sentence,
                jlpt_level, repetitions, interval_days, ease_factor, next_review_at, created_at
            )
            VALUES (1, '公平', 'こうへい', 'Noun (from import)', 'اسم (مستخرج من النص)',
                    '公平な判断をする。', 'N2', 0, 0, 2.5, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
            """
        )

    monkeypatch.setattr(
        parser_module,
        "_translate_to_arabic",
        lambda text, source="en": "الإنصاف؛ العدالة؛ الحياد",
    )

    refresh_resp = client.post("/api/cards/refresh-meanings")
    assert refresh_resp.status_code == 200
    assert refresh_resp.json()["updated_count"] == 1

    cards = client.get("/api/cards").json()
    repaired = next(c for c in cards if c["kanji"] == "公平")
    assert "fairness" in repaired["meaning"].lower()
    assert repaired["arabic_meaning"] == "الإنصاف؛ العدالة؛ الحياد"


def test_deck_import_offline_fallback(client: TestClient, monkeypatch) -> None:
    """Offline fallback returns Definition pending / في انتظار الترجمة when JMdict & network fail."""
    monkeypatch.setattr(parser_module, "_fetch_jamdict_english", lambda _word, reading=None: None)
    monkeypatch.setattr(parser_module, "_fetch_jisho_english", lambda _word: (None, True))
    monkeypatch.setattr(parser_module, "_translate_to_arabic", lambda _text, source="en": None)

    resp = client.post(
        "/api/decks/import",
        data={"name": "Offline Lyrics", "text": "夜空に夢を描く。"},
    )
    assert resp.status_code == 201
    deck_id = resp.json()["deck"]["id"]
    cards = client.get("/api/cards", params={"deck_id": deck_id}).json()
    assert len(cards) >= 2
    assert all(card["meaning"] == FALLBACK_ENGLISH_MEANING for card in cards)
    assert all(card["arabic_meaning"] == FALLBACK_ARABIC_MEANING for card in cards)


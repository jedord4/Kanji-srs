"""Automated API and SM-2 scheduler tests for kanji-srs."""

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.srs import calculate_next_review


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
    """Cards can be created with Arabic meaning only, and seeded cards include meaning_ar."""
    seeded = client.get("/api/cards").json()
    assert all(card["meaning_ar"] for card in seeded)

    ar_payload = {
        "kanji": "集中",
        "reading": "しゅうちゅう (shuuchuu)",
        "meaning": "",
        "meaning_ar": "تركيز",
        "context_sentence": "勉強に集中する。",
        "jlpt_level": "N3",
    }
    response = client.post("/api/cards", json=ar_payload)
    assert response.status_code == 201
    assert response.json()["meaning_ar"] == "تركيز"

    missing_both = {
        "kanji": "集中",
        "reading": "しゅうちゅう",
        "meaning": "   ",
        "meaning_ar": "",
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

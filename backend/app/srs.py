"""Pure-function SM-2 Spaced Repetition scheduler."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

Grade = Literal["again", "hard", "good", "easy"]

MIN_EASE_FACTOR = 1.3
RELEARN_MINUTES = 10


@dataclass(frozen=True)
class SRSResult:
    """Computed scheduling state returned by the SM-2 algorithm."""

    repetitions: int
    interval_days: int
    ease_factor: float
    next_review_at: datetime


def calculate_next_review(
    repetitions: int,
    interval_days: int,
    ease_factor: float,
    grade: Grade,
    now: datetime | None = None,
) -> SRSResult:
    """Compute the next SM-2 review state for a card given a user grade.

    Args:
        repetitions: Consecutive successful review count prior to this review.
        interval_days: Current scheduled interval in days.
        ease_factor: Current SM-2 ease multiplier (minimum 1.3).
        grade: One of "again", "hard", "good", or "easy".
        now: Optional UTC reference timestamp (defaults to current UTC time).

    Returns:
        SRSResult containing updated repetitions, interval_days, ease_factor,
        and UTC next_review_at timestamp.
    """
    current_time = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    ef = max(MIN_EASE_FACTOR, ease_factor)

    if grade == "again":
        new_repetitions = 0
        new_interval = 0
        new_ef = max(MIN_EASE_FACTOR, round(ef - 0.20, 2))
        next_review = current_time + timedelta(minutes=RELEARN_MINUTES)
    elif grade == "hard":
        new_repetitions = repetitions + 1
        if repetitions == 0:
            new_interval = 1
        else:
            new_interval = max(1, round(interval_days * 1.2))
        new_ef = max(MIN_EASE_FACTOR, round(ef - 0.15, 2))
        next_review = current_time + timedelta(days=new_interval)
    elif grade == "good":
        new_repetitions = repetitions + 1
        if repetitions == 0:
            new_interval = 1
        elif repetitions == 1:
            new_interval = 6
        else:
            new_interval = max(1, round(interval_days * ef))
        new_ef = round(ef, 2)
        next_review = current_time + timedelta(days=new_interval)
    elif grade == "easy":
        new_repetitions = repetitions + 1
        if repetitions == 0:
            new_interval = 4
        elif repetitions == 1:
            new_interval = 8
        else:
            new_interval = max(1, round(interval_days * ef * 1.3))
        new_ef = round(ef + 0.15, 2)
        next_review = current_time + timedelta(days=new_interval)
    else:
        raise ValueError(f"Unsupported SRS grade: {grade!r}")

    return SRSResult(
        repetitions=new_repetitions,
        interval_days=new_interval,
        ease_factor=new_ef,
        next_review_at=next_review,
    )


def card_mastery_score(repetitions: int, interval_days: int) -> float:
    """Map a card's SRS state to a 0-100 comprehension mastery percentage.

    Scale:
        - 0% for new cards or lapsed cards ("again": repetitions == 0 or interval == 0)
        - 30% for 1-5 day intervals
        - 70% for 6-20 day intervals
        - 100% for 21+ day intervals
    """
    if repetitions == 0 or interval_days <= 0:
        return 0.0
    if interval_days >= 21:
        return 100.0
    if interval_days >= 6:
        return 70.0
    return 30.0

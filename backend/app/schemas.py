"""Pydantic v2 request and response schemas for kanji-srs."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

JLPTLevel = Literal["N5", "N4", "N3", "N2", "N1", "Custom"]
Grade = Literal["again", "hard", "good", "easy"]


def _strip_non_empty(value: str) -> str:
    """Trim whitespace and reject blank strings."""
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Field cannot be empty or whitespace-only.")
    return cleaned


class CardBase(BaseModel):
    """Shared vocabulary card attributes."""

    kanji: str = Field(..., min_length=1, max_length=100, description="Kanji or vocabulary term")
    reading: str = Field(..., min_length=1, max_length=200, description="Kana/romaji reading")
    meaning: str = Field(default="", max_length=500, description="English definition")
    arabic_meaning: str = Field(default="", max_length=500, description="Arabic definition")
    context_sentence: str = Field(
        default="",
        max_length=1000,
        description="Example Japanese sentence from immersion",
    )
    jlpt_level: JLPTLevel = Field(default="N3", description="JLPT tier (N5-N1) or Custom")
    deck_id: int | None = Field(default=None, description="Optional deck ID (defaults to General Immersion)")

    @field_validator("kanji", "reading")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        return _strip_non_empty(value)

    @field_validator("meaning", "arabic_meaning", "context_sentence")
    @classmethod
    def clean_optional_text_fields(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def require_at_least_one_meaning(self) -> "CardBase":
        if not self.meaning and not self.arabic_meaning:
            raise ValueError("Provide at least an English meaning or an Arabic meaning.")
        return self


class CardCreate(CardBase):
    """Payload for creating a new vocabulary card."""


class CardUpdate(BaseModel):
    """Payload for partially updating an existing vocabulary card."""

    kanji: str | None = Field(default=None, min_length=1, max_length=100)
    reading: str | None = Field(default=None, min_length=1, max_length=200)
    meaning: str | None = Field(default=None, max_length=500)
    arabic_meaning: str | None = Field(default=None, max_length=500)
    context_sentence: str | None = Field(default=None, max_length=1000)
    jlpt_level: JLPTLevel | None = None

    @field_validator("kanji", "reading")
    @classmethod
    def validate_optional_text(cls, value: str | None) -> str | None:
        return _strip_non_empty(value) if value is not None else None

    @field_validator("meaning", "arabic_meaning", "context_sentence")
    @classmethod
    def clean_optional_sentence(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class ReviewRequest(BaseModel):
    """Payload submitted when grading a flashcard during study."""

    grade: Grade


class CardResponse(CardBase):
    """Full vocabulary card representation returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    deck_id: int
    repetitions: int
    interval_days: int
    ease_factor: float
    next_review_at: str
    created_at: str


class StatsResponse(BaseModel):
    """Deck-wide study statistics and JLPT level distribution."""

    total_cards: int
    due_today: int
    mastered: int
    by_jlpt: dict[str, int]


class DeckResponse(BaseModel):
    """Summary of a study deck including mastery comprehension percentage."""

    id: int
    name: str
    source_type: str
    created_at: str
    total_cards: int
    due_cards: int
    comprehension_percent: float


class DeckImportResponse(BaseModel):
    """Response returned after importing subtitles or lyrics into a new deck."""

    deck: DeckResponse
    imported_count: int


class RefreshMeaningsResponse(BaseModel):
    """Response returned after refreshing placeholder card meanings."""

    updated_count: int

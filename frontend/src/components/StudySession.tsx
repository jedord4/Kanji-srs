import { useEffect, useState } from "react";
import { TRANSLATIONS } from "../i18n";
import { speakJapanese } from "../speech";
import { formatIntervalLabel, previewIntervalDays } from "../srsPreview";
import type { Card, Deck, Language, MeaningDisplayMode, SRSGrade, TabId } from "../types";
import { DeckProgressBar } from "./DeckProgressBar";

interface StudySessionProps {
  lang: Language;
  decks: Deck[];
  selectedDeckId: number | null;
  onSelectDeck: (deckId: number | null) => void;
  dueCards: Card[];
  isRevealed: boolean;
  isSubmitting: boolean;
  onToggleReveal: () => void;
  onGrade: (cardId: number, grade: SRSGrade) => Promise<void>;
  onNavigate: (tab: TabId) => void;
}

const GRADE_KEYS: ReadonlyArray<{ grade: SRSGrade; className: string }> = [
  { grade: "again", className: "grade-btn--again" },
  { grade: "hard", className: "grade-btn--hard" },
  { grade: "good", className: "grade-btn--good" },
  { grade: "easy", className: "grade-btn--easy" },
];

const MEANING_MODES: readonly MeaningDisplayMode[] = ["both", "en", "ar"];
const MEANING_MODE_STORAGE_KEY = "kanji-srs-meaning-mode";

function getInitialMeaningMode(): MeaningDisplayMode {
  const saved = window.localStorage.getItem(MEANING_MODE_STORAGE_KEY);
  return saved === "en" || saved === "ar" ? saved : "both";
}

export function StudySession({
  lang,
  decks,
  selectedDeckId,
  onSelectDeck,
  dueCards,
  isRevealed,
  isSubmitting,
  onToggleReveal,
  onGrade,
  onNavigate,
}: StudySessionProps) {
  const dict = TRANSLATIONS[lang];
  const t = dict.study;
  const [meaningMode, setMeaningMode] = useState<MeaningDisplayMode>(getInitialMeaningMode);

  useEffect(() => {
    window.localStorage.setItem(MEANING_MODE_STORAGE_KEY, meaningMode);
  }, [meaningMode]);

  return (
    <section className="study-container">
      <DeckProgressBar
        lang={lang}
        decks={decks}
        selectedDeckId={selectedDeckId}
        onSelectDeck={onSelectDeck}
      />

      {dueCards.length === 0 ? (
        <div className="panel empty-state">
          <div className="empty-state__kana" lang="ja" dir="ltr">
            お疲れ様でした
          </div>
          <h2 className="empty-state__title">{t.emptyTitle}</h2>
          <p className="empty-state__subtitle">{t.emptySubtitle}</p>
          <div className="empty-state__actions">
            <button type="button" className="btn btn--primary" onClick={() => onNavigate("add")}>
              {t.addVocabBtn}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => onNavigate("deck")}>
              {t.browseDeckBtn}
            </button>
          </div>
        </div>
      ) : (
        <StudyCardView
          key={dueCards[0].id}
          lang={lang}
          card={dueCards[0]}
          remainingCount={dueCards.length}
          isRevealed={isRevealed}
          isSubmitting={isSubmitting}
          meaningMode={meaningMode}
          onChangeMeaningMode={setMeaningMode}
          onToggleReveal={onToggleReveal}
          onGrade={onGrade}
        />
      )}
    </section>
  );
}

interface StudyCardViewProps {
  lang: Language;
  card: Card;
  remainingCount: number;
  isRevealed: boolean;
  isSubmitting: boolean;
  meaningMode: MeaningDisplayMode;
  onChangeMeaningMode: (mode: MeaningDisplayMode) => void;
  onToggleReveal: () => void;
  onGrade: (cardId: number, grade: SRSGrade) => Promise<void>;
}

function StudyCardView({
  lang,
  card,
  remainingCount,
  isRevealed,
  isSubmitting,
  meaningMode,
  onChangeMeaningMode,
  onToggleReveal,
  onGrade,
}: StudyCardViewProps) {
  const dict = TRANSLATIONS[lang];
  const t = dict.study;

  const showEnglish =
    (meaningMode === "both" || meaningMode === "en") && Boolean(card.meaning);
  const showArabic =
    (meaningMode === "both" || meaningMode === "ar") && Boolean(card.arabic_meaning);

  return (
    <>
      <div className="study-meta">
        <span className="pill pill--neutral">{t.dueRemaining(remainingCount)}</span>
        <span className="study-meta__stats">
          {t.reps}: {card.repetitions} · {t.ease}: {card.ease_factor.toFixed(2)}
        </span>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-pressed={isRevealed}
        aria-label={isRevealed ? t.showAnswer : t.revealPrompt}
        className={`flashcard ${isRevealed ? "flashcard--flipped" : ""}`}
        onClick={onToggleReveal}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggleReveal();
          }
        }}
      >
        <div className="flashcard__face flashcard__front">
          <div className="flashcard__front-top">
            <span className={`jlpt-badge jlpt-badge--${card.jlpt_level.toLowerCase()}`}>
              {card.jlpt_level}
            </span>
            <button
              type="button"
              className="btn-speak"
              onClick={(e) => {
                e.stopPropagation();
                speakJapanese(card.kanji);
              }}
              aria-label={`${dict.pronounce} ${card.kanji}`}
            >
              🔊 {dict.pronounce}
            </button>
          </div>
          <div className="flashcard__kanji" lang="ja" dir="ltr">
            {card.kanji}
          </div>
          <p className="flashcard__prompt">{t.revealPrompt}</p>
        </div>

        <div className="flashcard__face flashcard__back">
          <div className="flashcard__back-header">
            <div className="flashcard__back-word">
              <span className="flashcard__kanji-mini" lang="ja" dir="ltr">
                {card.kanji}
              </span>
              <button
                type="button"
                className="btn-speak"
                onClick={(e) => {
                  e.stopPropagation();
                  speakJapanese(card.kanji);
                }}
                aria-label={`${dict.pronounce} ${card.kanji}`}
              >
                🔊 {dict.pronounce}
              </button>
            </div>

            <div className="flashcard__back-controls">
              <div
                className="meaning-toggle"
                role="group"
                aria-label="Meaning language display"
                onClick={(e) => e.stopPropagation()}
              >
                {MEANING_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`meaning-toggle__btn ${
                      meaningMode === mode ? "meaning-toggle__btn--active" : ""
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeMeaningMode(mode);
                    }}
                  >
                    {t.meaningModes[mode]}
                  </button>
                ))}
              </div>
              <span className={`jlpt-badge jlpt-badge--${card.jlpt_level.toLowerCase()}`}>
                {card.jlpt_level}
              </span>
            </div>
          </div>

          <div className="flashcard__reading" lang="ja" dir="ltr">
            {card.reading}
          </div>

          <div className="meaning-stack">
            {showArabic && (
              <div className="meaning-row meaning-row--ar" lang="ar" dir="rtl">
                <span className="meaning-tag">{t.arTag}</span>
                <span className="flashcard__meaning">{card.arabic_meaning}</span>
              </div>
            )}
            {showEnglish && (
              <div className="meaning-row meaning-row--en" lang="en" dir="ltr">
                <span className="meaning-tag">{t.enTag}</span>
                <span className="flashcard__meaning">{card.meaning}</span>
              </div>
            )}
            {!showArabic && !showEnglish && (
              <div className="flashcard__meaning">
                {card.meaning || card.arabic_meaning}
              </div>
            )}
          </div>

          {card.context_sentence && (
            <blockquote className="flashcard__sentence" lang="ja" dir="ltr">
              <span className="flashcard__sentence-text">{card.context_sentence}</span>
              <button
                type="button"
                className="btn-speak btn-speak--sm"
                onClick={(e) => {
                  e.stopPropagation();
                  speakJapanese(card.context_sentence);
                }}
                aria-label={dict.pronounceSentence}
              >
                🔊
              </button>
            </blockquote>
          )}
        </div>
      </div>

      {isRevealed ? (
        <div className="grade-grid" role="group" aria-label="SM-2 review grades">
          {GRADE_KEYS.map(({ grade, className }) => {
            const preview = formatIntervalLabel(previewIntervalDays(card, grade), lang);
            const gradeCopy = t.grades[grade];
            return (
              <button
                key={grade}
                type="button"
                disabled={isSubmitting}
                className={`grade-btn ${className}`}
                onClick={() => void onGrade(card.id, grade)}
              >
                <span className="grade-btn__label">{gradeCopy.label}</span>
                <span className="grade-btn__interval">{preview}</span>
                <span className="grade-btn__hint">{gradeCopy.hint}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="reveal-row">
          <button type="button" className="btn btn--primary btn--lg" onClick={onToggleReveal}>
            {t.showAnswer}
          </button>
        </div>
      )}
    </>
  );
}

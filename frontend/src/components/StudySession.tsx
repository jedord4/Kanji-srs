import { getCardMeanings, TRANSLATIONS } from "../i18n";
import { formatIntervalLabel, previewIntervalDays } from "../srsPreview";
import type { Card, Language, SRSGrade, TabId } from "../types";

interface StudySessionProps {
  lang: Language;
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

export function StudySession({
  lang,
  dueCards,
  isRevealed,
  isSubmitting,
  onToggleReveal,
  onGrade,
  onNavigate,
}: StudySessionProps) {
  const t = TRANSLATIONS[lang].study;

  if (dueCards.length === 0) {
    return (
      <section className="panel empty-state">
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
      </section>
    );
  }

  const currentCard = dueCards[0];
  const { primary: primaryMeaning, secondary: secondaryMeaning } = getCardMeanings(currentCard, lang);

  return (
    <section className="study-container">
      <div className="study-meta">
        <span className="pill pill--neutral">{t.dueRemaining(dueCards.length)}</span>
        <span className="study-meta__stats">
          {t.reps}: {currentCard.repetitions} · {t.ease}: {currentCard.ease_factor.toFixed(2)}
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
          <span className={`jlpt-badge jlpt-badge--${currentCard.jlpt_level.toLowerCase()}`}>
            {currentCard.jlpt_level}
          </span>
          <div className="flashcard__kanji" lang="ja" dir="ltr">
            {currentCard.kanji}
          </div>
          <p className="flashcard__prompt">{t.revealPrompt}</p>
        </div>

        <div className="flashcard__face flashcard__back">
          <div className="flashcard__back-header">
            <span className="flashcard__kanji-mini" lang="ja" dir="ltr">
              {currentCard.kanji}
            </span>
            <span className={`jlpt-badge jlpt-badge--${currentCard.jlpt_level.toLowerCase()}`}>
              {currentCard.jlpt_level}
            </span>
          </div>

          <div className="flashcard__reading" lang="ja" dir="ltr">
            {currentCard.reading}
          </div>
          <div className="flashcard__meaning">{primaryMeaning}</div>
          {secondaryMeaning && (
            <div className="flashcard__meaning-secondary" dir={lang === "ar" ? "ltr" : "rtl"}>
              {secondaryMeaning}
            </div>
          )}

          {currentCard.context_sentence && (
            <blockquote className="flashcard__sentence" lang="ja" dir="ltr">
              {currentCard.context_sentence}
            </blockquote>
          )}
        </div>
      </div>

      {isRevealed ? (
        <div className="grade-grid" role="group" aria-label="SM-2 review grades">
          {GRADE_KEYS.map(({ grade, className }) => {
            const preview = formatIntervalLabel(previewIntervalDays(currentCard, grade), lang);
            const gradeCopy = t.grades[grade];
            return (
              <button
                key={grade}
                type="button"
                disabled={isSubmitting}
                className={`grade-btn ${className}`}
                onClick={() => void onGrade(currentCard.id, grade)}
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
    </section>
  );
}

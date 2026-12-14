import { getCardMeanings, TRANSLATIONS } from "../i18n";
import { speakJapanese } from "../speech";
import { formatIntervalLabel, previewIntervalDays } from "../srsPreview";
import type { Card, Deck, Language, SRSGrade, TabId } from "../types";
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
  onToggleReveal: () => void;
  onGrade: (cardId: number, grade: SRSGrade) => Promise<void>;
}

function StudyCardView({
  lang,
  card,
  remainingCount,
  isRevealed,
  isSubmitting,
  onToggleReveal,
  onGrade,
}: StudyCardViewProps) {
  const dict = TRANSLATIONS[lang];
  const t = dict.study;
  const { primary: primaryMeaning, secondary: secondaryMeaning } = getCardMeanings(card, lang);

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
            <span className={`jlpt-badge jlpt-badge--${card.jlpt_level.toLowerCase()}`}>
              {card.jlpt_level}
            </span>
          </div>

          <div className="flashcard__reading" lang="ja" dir="ltr">
            {card.reading}
          </div>
          <div className="flashcard__meaning">{primaryMeaning}</div>
          {secondaryMeaning && (
            <div className="flashcard__meaning-secondary" dir={lang === "ar" ? "ltr" : "rtl"}>
              {secondaryMeaning}
            </div>
          )}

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

import { TRANSLATIONS } from "../i18n";
import type { Deck, Language } from "../types";

interface DeckProgressBarProps {
  lang: Language;
  decks: Deck[];
  selectedDeckId: number | null;
  onSelectDeck: (deckId: number | null) => void;
}

export function DeckProgressBar({
  lang,
  decks,
  selectedDeckId,
  onSelectDeck,
}: DeckProgressBarProps) {
  const t = TRANSLATIONS[lang].deckBar;
  const activeDeck = selectedDeckId != null ? decks.find((d) => d.id === selectedDeckId) : null;

  const totalCards = activeDeck
    ? activeDeck.total_cards
    : decks.reduce((acc, d) => acc + d.total_cards, 0);
  const dueCards = activeDeck
    ? activeDeck.due_cards
    : decks.reduce((acc, d) => acc + d.due_cards, 0);

  const comprehension = activeDeck
    ? activeDeck.comprehension_percent
    : totalCards === 0
      ? 0
      : Math.round(
          (decks.reduce((acc, d) => acc + d.comprehension_percent * d.total_cards, 0) /
            totalCards) *
            10,
        ) / 10;

  return (
    <div className="deck-progress-bar">
      <div className="deck-progress-bar__top">
        <label className="deck-selector">
          <span className="deck-selector__label">{t.selectLabel}</span>
          <select
            value={selectedDeckId ?? "ALL"}
            onChange={(e) => {
              const val = e.target.value;
              onSelectDeck(val === "ALL" ? null : Number(val));
            }}
          >
            <option value="ALL">
              {t.allDecks} ({decks.reduce((sum, d) => sum + d.total_cards, 0)})
            </option>
            {decks.map((deck) => (
              <option key={deck.id} value={deck.id}>
                {deck.name} ({deck.due_cards}/{deck.total_cards})
              </option>
            ))}
          </select>
        </label>

        <div className="comprehension-meta">
          <span className="comprehension-meta__label">{t.comprehensionLabel}</span>
          <span className="comprehension-meta__stats">{t.cardsCount(dueCards, totalCards)}</span>
          <strong className="comprehension-meta__pct">{comprehension}%</strong>
        </div>
      </div>

      <div
        className="progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(comprehension)}
        aria-label={t.comprehensionLabel}
      >
        <div
          className="progress-track__fill"
          style={{ width: `${Math.min(100, Math.max(0, comprehension))}%` }}
        />
      </div>
    </div>
  );
}

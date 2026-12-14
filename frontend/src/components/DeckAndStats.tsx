import { useMemo, useState } from "react";
import { getCardMeanings, TRANSLATIONS } from "../i18n";
import { speakJapanese } from "../speech";
import { formatIntervalLabel } from "../srsPreview";
import type { Card, Deck, JLPTLevel, Language, Stats } from "../types";
import { DeckProgressBar } from "./DeckProgressBar";

interface DeckAndStatsProps {
  lang: Language;
  decks: Deck[];
  selectedDeckId: number | null;
  onSelectDeck: (deckId: number | null) => void;
  cards: Card[];
  stats: Stats;
  onDelete: (cardId: number) => Promise<void>;
  onRefreshMeanings: () => Promise<number>;
}

const FILTER_LEVELS: ReadonlyArray<JLPTLevel | "ALL"> = [
  "ALL",
  "N5",
  "N4",
  "N3",
  "N2",
  "N1",
  "Custom",
];

function isDueNow(nextReviewAt: string): boolean {
  return new Date(nextReviewAt).getTime() <= Date.now();
}

export function DeckAndStats({
  lang,
  decks,
  selectedDeckId,
  onSelectDeck,
  cards,
  stats,
  onDelete,
  onRefreshMeanings,
}: DeckAndStatsProps) {
  const dict = TRANSLATIONS[lang];
  const t = dict.deck;
  const [search, setSearch] = useState("");
  const [jlptFilter, setJlptFilter] = useState<JLPTLevel | "ALL">("ALL");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  const filteredCards = useMemo(() => {
    const query = search.trim().toLowerCase();
    return cards.filter((card) => {
      if (jlptFilter !== "ALL" && card.jlpt_level !== jlptFilter) {
        return false;
      }
      if (!query) return true;
      return (
        card.kanji.toLowerCase().includes(query) ||
        card.reading.toLowerCase().includes(query) ||
        card.meaning.toLowerCase().includes(query) ||
        card.arabic_meaning.toLowerCase().includes(query) ||
        card.context_sentence.toLowerCase().includes(query)
      );
    });
  }, [cards, search, jlptFilter]);

  async function handleDelete(cardId: number) {
    setDeletingId(cardId);
    try {
      await onDelete(cardId);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    setRefreshMessage(null);
    try {
      const updatedCount = await onRefreshMeanings();
      setRefreshMessage(t.refreshedToast(updatedCount));
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <section className="deck-section">
      <DeckProgressBar
        lang={lang}
        decks={decks}
        selectedDeckId={selectedDeckId}
        onSelectDeck={onSelectDeck}
      />

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-card__label">{t.totalCards}</span>
          <strong className="stat-card__value">{stats.total_cards}</strong>
        </div>
        <div className="stat-card stat-card--accent">
          <span className="stat-card__label">{t.dueNow}</span>
          <strong className="stat-card__value">{stats.due_today}</strong>
        </div>
        <div className="stat-card stat-card--success">
          <span className="stat-card__label">{t.mastered}</span>
          <strong className="stat-card__value">{stats.mastered}</strong>
        </div>
      </div>

      {refreshMessage && (
        <div className="alert alert--success" role="status">
          {refreshMessage}
        </div>
      )}

      <div className="panel">
        <div className="deck-toolbar">
          <div className="deck-toolbar__top">
            <input
              type="search"
              className="search-input"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={t.searchPlaceholder}
            />
            <button
              type="button"
              className="btn btn--ghost btn--sm btn-refresh"
              disabled={isRefreshing}
              onClick={() => void handleRefresh()}
            >
              {isRefreshing ? t.refreshingMeanings : t.refreshMeaningsBtn}
            </button>
          </div>

          <div className="filter-pills" role="group" aria-label="Filter by JLPT level">
            {FILTER_LEVELS.map((level) => {
              const count =
                level === "ALL" ? stats.total_cards : (stats.by_jlpt[level] ?? 0);
              return (
                <button
                  key={level}
                  type="button"
                  className={`filter-pill ${jlptFilter === level ? "filter-pill--active" : ""}`}
                  onClick={() => setJlptFilter(level)}
                >
                  {level === "ALL" ? t.allFilter : level}{" "}
                  <span className="filter-pill__count">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="table-empty">{t.emptyFilter}</div>
        ) : (
          <div className="table-wrap">
            <table className="deck-table">
              <thead>
                <tr>
                  <th>{t.headers.kanji}</th>
                  <th>{t.headers.reading}</th>
                  <th>{t.headers.meaning}</th>
                  <th>{t.headers.jlpt}</th>
                  <th>{t.headers.interval}</th>
                  <th>{t.headers.status}</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filteredCards.map((card) => {
                  const due = isDueNow(card.next_review_at);
                  const { primary, secondary } = getCardMeanings(card, lang);
                  return (
                    <tr key={card.id}>
                      <td className="cell-kanji" lang="ja" dir="ltr">
                        <div className="cell-kanji-row">
                          <span>{card.kanji}</span>
                          <button
                            type="button"
                            className="btn-speak btn-speak--sm"
                            onClick={() => speakJapanese(card.kanji)}
                            aria-label={`${dict.pronounce} ${card.kanji}`}
                            title={dict.pronounce}
                          >
                            🔊
                          </button>
                        </div>
                      </td>
                      <td className="cell-reading" lang="ja" dir="ltr">
                        {card.reading}
                      </td>
                      <td className="cell-meaning">
                        <div>{primary}</div>
                        {secondary && (
                          <div className="cell-secondary" dir={lang === "ar" ? "ltr" : "rtl"}>
                            {secondary}
                          </div>
                        )}
                        {card.context_sentence && (
                          <div className="cell-sentence" lang="ja" dir="ltr">
                            {card.context_sentence}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`jlpt-badge jlpt-badge--${card.jlpt_level.toLowerCase()}`}
                        >
                          {card.jlpt_level}
                        </span>
                      </td>
                      <td className="cell-mono">
                        {card.repetitions === 0
                          ? t.newLabel
                          : formatIntervalLabel(card.interval_days, lang)}
                      </td>
                      <td>
                        <span className={`status-dot ${due ? "status-dot--due" : "status-dot--ok"}`}>
                          {due ? t.dueStatus : t.scheduledStatus}
                        </span>
                      </td>
                      <td className="cell-actions">
                        <button
                          type="button"
                          className="btn-delete"
                          disabled={deletingId === card.id}
                          onClick={() => void handleDelete(card.id)}
                          aria-label={`${t.deleteBtn} ${card.kanji}`}
                        >
                          {deletingId === card.id ? "..." : t.deleteBtn}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

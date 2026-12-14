import { useCallback, useEffect, useState } from "react";
import {
  createCard,
  deleteCard,
  fetchCards,
  fetchDecks,
  fetchDueCards,
  fetchStats,
  importDeck,
  refreshCardMeanings,
  reviewCard,
} from "./api";
import { AddVocabulary } from "./components/AddVocabulary";
import { DeckAndStats } from "./components/DeckAndStats";
import { ImportDeck } from "./components/ImportDeck";
import { StudySession } from "./components/StudySession";
import { TRANSLATIONS } from "./i18n";
import type {
  Card,
  CardCreatePayload,
  Deck,
  DeckImportResponse,
  Language,
  SRSGrade,
  Stats,
  TabId,
} from "./types";

const INITIAL_STATS: Stats = {
  total_cards: 0,
  due_today: 0,
  mastered: 0,
  by_jlpt: {},
};

const LANG_STORAGE_KEY = "kanji-srs-lang";

function getInitialLanguage(): Language {
  const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
  return saved === "ar" ? "ar" : "en";
}

export function App() {
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const [activeTab, setActiveTab] = useState<TabId>("study");
  const [decks, setDecks] = useState<Deck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<number | null>(null);
  const [dueCards, setDueCards] = useState<Card[]>([]);
  const [allCards, setAllCards] = useState<Card[]>([]);
  const [stats, setStats] = useState<Stats>(INITIAL_STATS);
  const [isRevealed, setIsRevealed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
  }, [lang]);

  const loadAll = useCallback(async (deckFilter: number | null = selectedDeckId) => {
    setError(null);
    try {
      const [deckList, due, cards, deckStats] = await Promise.all([
        fetchDecks(),
        fetchDueCards(deckFilter),
        fetchCards("ALL", deckFilter),
        fetchStats(deckFilter),
      ]);
      setDecks(deckList);
      setDueCards(due);
      setAllCards(cards);
      setStats(deckStats);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to connect to kanji-srs API.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [selectedDeckId]);

  useEffect(() => {
    void loadAll(selectedDeckId);
  }, [loadAll, selectedDeckId]);

  function handleSelectDeck(deckId: number | null) {
    setIsRevealed(false);
    setSelectedDeckId(deckId);
  }

  async function handleGrade(cardId: number, grade: SRSGrade) {
    setIsSubmitting(true);
    setError(null);
    try {
      await reviewCard(cardId, grade);
      setIsRevealed(false);
      await loadAll(selectedDeckId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to submit review.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreate(payload: CardCreatePayload) {
    await createCard(payload);
    await loadAll(selectedDeckId);
  }

  async function handleImport(params: {
    name: string;
    text?: string;
    file?: File | null;
  }): Promise<DeckImportResponse> {
    const res = await importDeck(params);
    await loadAll(selectedDeckId);
    return res;
  }

  async function handleDelete(cardId: number) {
    setError(null);
    try {
      await deleteCard(cardId);
      await loadAll(selectedDeckId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete card.";
      setError(message);
    }
  }

  async function handleRefreshMeanings(): Promise<number> {
    setError(null);
    const res = await refreshCardMeanings();
    await loadAll(selectedDeckId);
    return res.updated_count;
  }

  function handleTabChange(tab: TabId) {
    setActiveTab(tab);
    if (tab === "study") {
      setIsRevealed(false);
    }
  }

  function handleStudyImportedDeck(deckId: number) {
    setSelectedDeckId(deckId);
    setIsRevealed(false);
    setActiveTab("study");
  }

  return (
    <div className="app-shell" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="brand">
            <span className="brand__mark" aria-hidden="true">
              漢
            </span>
            <div>
              <h1 className="brand__title">kanji-srs</h1>
              <p className="brand__subtitle">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="topbar__controls">
            <nav className="tabs" aria-label="Main sections">
              <button
                type="button"
                className={`tab-btn ${activeTab === "study" ? "tab-btn--active" : ""}`}
                onClick={() => handleTabChange("study")}
              >
                {t.tabs.study}
                {stats.due_today > 0 && <span className="tab-badge">{stats.due_today}</span>}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === "add" ? "tab-btn--active" : ""}`}
                onClick={() => handleTabChange("add")}
              >
                {t.tabs.add}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === "import" ? "tab-btn--active" : ""}`}
                onClick={() => handleTabChange("import")}
              >
                {t.tabs.importDeck}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === "deck" ? "tab-btn--active" : ""}`}
                onClick={() => handleTabChange("deck")}
              >
                {t.tabs.deck}
              </button>
            </nav>

            <div className="lang-switch" role="group" aria-label="Interface language">
              <button
                type="button"
                className={`lang-btn ${lang === "en" ? "lang-btn--active" : ""}`}
                onClick={() => setLang("en")}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === "ar" ? "lang-btn--active" : ""}`}
                onClick={() => setLang("ar")}
              >
                العربية
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="main-content">
        {error && (
          <div className="alert alert--error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => void loadAll(selectedDeckId)}
            >
              {t.retry}
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="panel loading-panel">{t.loading}</div>
        ) : (
          <>
            {activeTab === "study" && (
              <StudySession
                lang={lang}
                decks={decks}
                selectedDeckId={selectedDeckId}
                onSelectDeck={handleSelectDeck}
                dueCards={dueCards}
                isRevealed={isRevealed}
                isSubmitting={isSubmitting}
                onToggleReveal={() => setIsRevealed((prev) => !prev)}
                onGrade={handleGrade}
                onNavigate={handleTabChange}
              />
            )}

            {activeTab === "add" && (
              <AddVocabulary
                lang={lang}
                decks={decks}
                selectedDeckId={selectedDeckId}
                onCreate={handleCreate}
              />
            )}

            {activeTab === "import" && (
              <ImportDeck
                lang={lang}
                onImport={handleImport}
                onStudyDeck={handleStudyImportedDeck}
              />
            )}

            {activeTab === "deck" && (
              <DeckAndStats
                lang={lang}
                decks={decks}
                selectedDeckId={selectedDeckId}
                onSelectDeck={handleSelectDeck}
                cards={allCards}
                stats={stats}
                onDelete={handleDelete}
                onRefreshMeanings={handleRefreshMeanings}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;

import { useCallback, useEffect, useState } from "react";
import { createCard, deleteCard, fetchCards, fetchDueCards, fetchStats, reviewCard } from "./api";
import { AddVocabulary } from "./components/AddVocabulary";
import { DeckAndStats } from "./components/DeckAndStats";
import { StudySession } from "./components/StudySession";
import { TRANSLATIONS } from "./i18n";
import type { Card, CardCreatePayload, Language, SRSGrade, Stats, TabId } from "./types";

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

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [due, cards, deckStats] = await Promise.all([
        fetchDueCards(),
        fetchCards(),
        fetchStats(),
      ]);
      setDueCards(due);
      setAllCards(cards);
      setStats(deckStats);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to connect to kanji-srs API.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleGrade(cardId: number, grade: SRSGrade) {
    setIsSubmitting(true);
    setError(null);
    try {
      await reviewCard(cardId, grade);
      setIsRevealed(false);
      await loadAll();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to submit review.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreate(payload: CardCreatePayload) {
    await createCard(payload);
    await loadAll();
  }

  async function handleDelete(cardId: number) {
    setError(null);
    try {
      await deleteCard(cardId);
      await loadAll();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete card.";
      setError(message);
    }
  }

  function handleTabChange(tab: TabId) {
    setActiveTab(tab);
    if (tab === "study") {
      setIsRevealed(false);
    }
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
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void loadAll()}>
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
                dueCards={dueCards}
                isRevealed={isRevealed}
                isSubmitting={isSubmitting}
                onToggleReveal={() => setIsRevealed((prev) => !prev)}
                onGrade={handleGrade}
                onNavigate={handleTabChange}
              />
            )}

            {activeTab === "add" && <AddVocabulary lang={lang} onCreate={handleCreate} />}

            {activeTab === "deck" && (
              <DeckAndStats
                lang={lang}
                cards={allCards}
                stats={stats}
                onDelete={handleDelete}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;

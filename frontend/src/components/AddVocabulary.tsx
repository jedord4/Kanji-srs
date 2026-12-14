import { useState, type FormEvent } from "react";
import { TRANSLATIONS } from "../i18n";
import type { CardCreatePayload, Deck, JLPTLevel, Language } from "../types";

interface AddVocabularyProps {
  lang: Language;
  decks: Deck[];
  selectedDeckId: number | null;
  onCreate: (payload: CardCreatePayload) => Promise<void>;
}

const JLPT_LEVELS: readonly JLPTLevel[] = ["N5", "N4", "N3", "N2", "N1", "Custom"];

export function AddVocabulary({ lang, decks, selectedDeckId, onCreate }: AddVocabularyProps) {
  const t = TRANSLATIONS[lang].add;
  const defaultDeckId = selectedDeckId ?? decks[0]?.id;

  const [kanji, setKanji] = useState("");
  const [reading, setReading] = useState("");
  const [meaning, setMeaning] = useState("");
  const [meaningAr, setMeaningAr] = useState("");
  const [contextSentence, setContextSentence] = useState("");
  const [jlptLevel, setJlptLevel] = useState<JLPTLevel>("N3");
  const [deckId, setDeckId] = useState<number | undefined>(defaultDeckId);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (!kanji.trim() || !reading.trim() || (!meaning.trim() && !meaningAr.trim())) {
      setFeedback({ type: "error", text: t.requiredError });
      return;
    }

    setIsSaving(true);
    try {
      await onCreate({
        kanji: kanji.trim(),
        reading: reading.trim(),
        meaning: meaning.trim(),
        arabic_meaning: meaningAr.trim(),
        context_sentence: contextSentence.trim(),
        jlpt_level: jlptLevel,
        deck_id: deckId ?? defaultDeckId,
      });
      setFeedback({ type: "success", text: t.successToast(kanji.trim()) });
      setKanji("");
      setReading("");
      setMeaning("");
      setMeaningAr("");
      setContextSentence("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save card.";
      setFeedback({ type: "error", text: message });
    } finally {
      setIsSaving(false);
    }
  }

  const arabicInput = (
    <label className="field" key="meaning-ar">
      <span className="field__label">{t.meaningArLabel}</span>
      <input
        type="text"
        dir="rtl"
        value={meaningAr}
        onChange={(e) => setMeaningAr(e.target.value)}
        placeholder={t.meaningArPlaceholder}
        maxLength={500}
        required={lang === "ar" && !meaning.trim()}
      />
    </label>
  );

  const englishInput = (
    <label className="field" key="meaning-en">
      <span className="field__label">{t.meaningEnLabel}</span>
      <input
        type="text"
        dir="ltr"
        value={meaning}
        onChange={(e) => setMeaning(e.target.value)}
        placeholder={t.meaningEnPlaceholder}
        maxLength={500}
        required={lang === "en" && !meaningAr.trim()}
      />
    </label>
  );

  return (
    <section className="panel form-panel">
      <div className="panel__header">
        <h2>{t.title}</h2>
        <p>{t.subtitle}</p>
      </div>

      {feedback && (
        <div className={`alert alert--${feedback.type}`} role="status">
          {feedback.text}
        </div>
      )}

      <form className="vocab-form" onSubmit={(e) => void handleSubmit(e)}>
        {decks.length > 0 && (
          <label className="field">
            <span className="field__label">{t.deckLabel}</span>
            <select
              value={deckId ?? defaultDeckId ?? ""}
              onChange={(e) => setDeckId(Number(e.target.value))}
            >
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="form-row form-row--two">
          <label className="field">
            <span className="field__label">{t.kanjiLabel}</span>
            <input
              type="text"
              dir="ltr"
              value={kanji}
              onChange={(e) => setKanji(e.target.value)}
              placeholder={t.kanjiPlaceholder}
              maxLength={100}
              required
            />
          </label>

          <label className="field">
            <span className="field__label">{t.jlptLabel}</span>
            <select
              value={jlptLevel}
              onChange={(e) => setJlptLevel(e.target.value as JLPTLevel)}
            >
              {JLPT_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field__label">{t.readingLabel}</span>
          <input
            type="text"
            dir="ltr"
            value={reading}
            onChange={(e) => setReading(e.target.value)}
            placeholder={t.readingPlaceholder}
            maxLength={200}
            required
          />
        </label>

        {lang === "ar" ? (
          <>
            {arabicInput}
            {englishInput}
          </>
        ) : (
          <>
            {englishInput}
            {arabicInput}
          </>
        )}

        <label className="field">
          <span className="field__label">{t.sentenceLabel}</span>
          <textarea
            rows={3}
            dir="ltr"
            value={contextSentence}
            onChange={(e) => setContextSentence(e.target.value)}
            placeholder={t.sentencePlaceholder}
            maxLength={1000}
          />
        </label>

        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={isSaving}>
            {isSaving ? t.saving : t.submit}
          </button>
        </div>
      </form>
    </section>
  );
}

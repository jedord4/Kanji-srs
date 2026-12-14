import { useRef, useState, type FormEvent } from "react";
import { TRANSLATIONS } from "../i18n";
import type { DeckImportResponse, Language } from "../types";

interface ImportDeckProps {
  lang: Language;
  onImport: (params: { name: string; text?: string; file?: File | null }) => Promise<DeckImportResponse>;
  onStudyDeck: (deckId: number) => void;
}

export function ImportDeck({ lang, onImport, onStudyDeck }: ImportDeckProps) {
  const t = TRANSLATIONS[lang].importDeck;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DeckImportResponse | null>(null);

  function clearSelectedFile() {
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);

    if (!name.trim() || (!file && !text.trim())) {
      setError(t.missingError);
      return;
    }

    setIsImporting(true);
    try {
      const created = await onImport({
        name: name.trim(),
        text: text.trim(),
        file,
      });
      setResult(created);
      setName("");
      setText("");
      clearSelectedFile();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Import failed.";
      setError(message);
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <section className="panel form-panel">
      <div className="panel__header">
        <h2>{t.title}</h2>
        <p>{t.subtitle}</p>
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {result && (
        <div className="alert alert--success" role="status">
          <span>{t.successToast(result.imported_count, result.deck.name)}</span>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onStudyDeck(result.deck.id)}
          >
            {t.studyNowBtn}
          </button>
        </div>
      )}

      <form className="vocab-form" onSubmit={(e) => void handleSubmit(e)}>
        <label className="field">
          <span className="field__label">{t.nameLabel}</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            maxLength={120}
            required
          />
        </label>

        <div className="field">
          <span className="field__label">{t.fileLabel}</span>
          <div className="file-upload-box">
            <input
              ref={fileInputRef}
              type="file"
              accept=".srt,.ass,.txt"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={clearSelectedFile}>
                {t.clearFile}
              </button>
            )}
          </div>
          <span className="field__hint">{t.fileHint}</span>
        </div>

        <div className="or-divider">
          <span>{t.orDivider}</span>
        </div>

        <label className="field">
          <span className="field__label">{t.textLabel}</span>
          <textarea
            rows={5}
            dir="ltr"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.textPlaceholder}
          />
        </label>

        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={isImporting}>
            {isImporting ? t.importing : t.submit}
          </button>
        </div>
      </form>
    </section>
  );
}

import type { Card, Language, SRSGrade } from "./types";

const MIN_EASE_FACTOR = 1.3;

/**
 * Mirror the backend SM-2 interval math to preview the next scheduled interval
 * directly on the grade buttons before submission.
 */
export function previewIntervalDays(card: Card, grade: SRSGrade): number {
  const { repetitions, interval_days: intervalDays } = card;
  const ef = Math.max(MIN_EASE_FACTOR, card.ease_factor);

  switch (grade) {
    case "again":
      return 0;
    case "hard":
      return repetitions === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    case "good":
      if (repetitions === 0) return 1;
      if (repetitions === 1) return 6;
      return Math.max(1, Math.round(intervalDays * ef));
    case "easy":
      if (repetitions === 0) return 4;
      if (repetitions === 1) return 8;
      return Math.max(1, Math.round(intervalDays * ef * 1.3));
  }
}

export function formatIntervalLabel(days: number, lang: Language = "en"): string {
  if (days === 0) return lang === "ar" ? "10د" : "10m";
  if (days < 30) return lang === "ar" ? `${days}ي` : `${days}d`;
  const months = Math.round((days / 30) * 10) / 10;
  return lang === "ar" ? `${months}ش` : `${months}mo`;
}

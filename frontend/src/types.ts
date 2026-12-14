export type JLPTLevel = "N5" | "N4" | "N3" | "N2" | "N1" | "Custom";

export type SRSGrade = "again" | "hard" | "good" | "easy";

export type TabId = "study" | "add" | "deck";

export type Language = "en" | "ar";

export interface Card {
  id: number;
  kanji: string;
  reading: string;
  meaning: string;
  meaning_ar: string;
  context_sentence: string;
  jlpt_level: JLPTLevel;
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_review_at: string;
  created_at: string;
}

export interface CardCreatePayload {
  kanji: string;
  reading: string;
  meaning: string;
  meaning_ar: string;
  context_sentence: string;
  jlpt_level: JLPTLevel;
}

export interface ReviewPayload {
  grade: SRSGrade;
}

export interface Stats {
  total_cards: number;
  due_today: number;
  mastered: number;
  by_jlpt: Record<string, number>;
}

export type JLPTLevel = "N5" | "N4" | "N3" | "N2" | "N1" | "Custom";

export type SRSGrade = "again" | "hard" | "good" | "easy";

export type TabId = "study" | "add" | "import" | "deck";

export type Language = "en" | "ar";

export type MeaningDisplayMode = "both" | "en" | "ar";

export interface Deck {
  id: number;
  name: string;
  source_type: string;
  created_at: string;
  total_cards: number;
  due_cards: number;
  comprehension_percent: number;
}

export interface DeckImportResponse {
  deck: Deck;
  imported_count: number;
}

export interface Card {
  id: number;
  deck_id: number;
  kanji: string;
  reading: string;
  meaning: string;
  arabic_meaning: string;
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
  arabic_meaning: string;
  context_sentence: string;
  jlpt_level: JLPTLevel;
  deck_id?: number;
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

export interface RefreshMeaningsResponse {
  updated_count: number;
}

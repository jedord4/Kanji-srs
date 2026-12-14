import type {
  Card,
  CardCreatePayload,
  Deck,
  DeckImportResponse,
  JLPTLevel,
  RefreshMeaningsResponse,
  SRSGrade,
  Stats,
} from "./types";

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "/api";
const API_BASE = RAW_API_URL.replace(/\/+$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (typeof body.detail === "string") {
        message = body.detail;
      }
    } catch {
      // Fallback to HTTP status message when body is not JSON
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function fetchDecks(): Promise<Deck[]> {
  return request<Deck[]>("/decks");
}

export function importDeck(params: {
  name: string;
  text?: string;
  file?: File | null;
}): Promise<DeckImportResponse> {
  const formData = new FormData();
  formData.append("name", params.name);
  if (params.text) {
    formData.append("text", params.text);
  }
  if (params.file) {
    formData.append("file", params.file);
  }
  return request<DeckImportResponse>("/decks/import", {
    method: "POST",
    body: formData,
  });
}

export function fetchCards(jlpt?: JLPTLevel | "ALL", deckId?: number | null): Promise<Card[]> {
  const params = new URLSearchParams();
  if (jlpt && jlpt !== "ALL") {
    params.set("jlpt", jlpt);
  }
  if (deckId != null) {
    params.set("deck_id", String(deckId));
  }
  const query = params.toString();
  return request<Card[]>(`/cards${query ? `?${query}` : ""}`);
}

export function fetchDueCards(deckId?: number | null): Promise<Card[]> {
  const query = deckId != null ? `?deck_id=${encodeURIComponent(String(deckId))}` : "";
  return request<Card[]>(`/cards/due${query}`);
}

export function createCard(payload: CardCreatePayload): Promise<Card> {
  return request<Card>("/cards", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function reviewCard(cardId: number, grade: SRSGrade): Promise<Card> {
  return request<Card>(`/cards/${cardId}/review`, {
    method: "POST",
    body: JSON.stringify({ grade }),
  });
}

export function deleteCard(cardId: number): Promise<void> {
  return request<void>(`/cards/${cardId}`, {
    method: "DELETE",
  });
}

export function fetchStats(deckId?: number | null): Promise<Stats> {
  const query = deckId != null ? `?deck_id=${encodeURIComponent(String(deckId))}` : "";
  return request<Stats>(`/stats${query}`);
}

export function refreshCardMeanings(): Promise<RefreshMeaningsResponse> {
  return request<RefreshMeaningsResponse>("/cards/refresh-meanings", {
    method: "POST",
  });
}

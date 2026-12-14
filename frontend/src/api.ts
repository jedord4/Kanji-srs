import type { Card, CardCreatePayload, JLPTLevel, SRSGrade, Stats } from "./types";

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "/api";
const API_BASE = RAW_API_URL.replace(/\/+$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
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

export function fetchCards(jlpt?: JLPTLevel | "ALL"): Promise<Card[]> {
  const query = jlpt && jlpt !== "ALL" ? `?jlpt=${encodeURIComponent(jlpt)}` : "";
  return request<Card[]>(`/cards${query}`);
}

export function fetchDueCards(): Promise<Card[]> {
  return request<Card[]>("/cards/due");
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

export function fetchStats(): Promise<Stats> {
  return request<Stats>("/stats");
}

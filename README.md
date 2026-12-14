# Kanji-srs — Full-Stack Japanese Spaced Repetition & Subtitle Immersion Platform

A full-stack Japanese Kanji and vocabulary learning application powered by the **SM-2 Spaced Repetition** algorithm, automated subtitle (`.srt`, `.ass`) and lyrics (`.txt`) vocabulary extraction, an embedded offline **JMdict** English dictionary with bilingual Arabic translation caching, and **0–100% deck comprehension** tracking.

## Key Features

- **SM-2 Spaced Repetition Engine (`backend/app/srs.py`):** Schedules card reviews dynamically across four recall grades (`Again`, `Hard`, `Good`, `Easy`) and tracks ease factor, interval growth, and mastery status.
- **Subtitle & Lyrics Deck Generator (`backend/app/parser.py`):** Parses `.srt`, `.ass`, and `.txt` files using pure-Python **Janome** morphological analysis to extract unique content words (nouns, verbs, adjectives) in their dictionary base form alongside the original anime or lyric context line.
- **Offline JMdict + Bilingual Dictionary Caching:** Resolves English definitions offline via embedded **JMdict** (`jamdict-data`) with Jisho fallback, translates definitions into Arabic, and caches lookups in SQLite (`dictionary_cache`) for instant subsequent imports.
- **0–100% Deck Comprehension Scale:** Calculates real-time understanding progress per episode or song deck based on individual card SRS maturity.
- **Browser-Native Japanese Pronunciation:** Uses the Web Speech API (`ja-JP`) for zero-dependency audio playback on every flashcard and vocabulary row.
- **Bilingual UI (English / Arabic):** Full RTL/LTR support with toggleable meaning display on card reveal.

## System Architecture

    React + TypeScript (Vite + Nginx)  --->  Python FastAPI (Pydantic + Uvicorn)
                                                       |
                                      +----------------+----------------+
                                      v                                 v
                              SQLite Database                 Embedded JMdict &
                            (Decks, Cards, SRS)               Janome Tokenizer

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.13, FastAPI, Pydantic v2, SQLite3, Janome, Jamdict |
| **Frontend** | React 18, TypeScript, Vite, Web Speech API, Nginx |
| **Testing & CI** | Pytest, FastAPI TestClient, GitHub Actions |
| **DevOps & Cloud** | Docker, Docker Compose, AWS EC2 (Ubuntu Linux) |

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `GET` | `/api/decks` | List decks with card counts and 0–100% comprehension score |
| `POST` | `/api/decks/import` | Upload `.srt`/`.ass`/`.txt` or paste text to generate a new deck |
| `GET` | `/api/cards` | List vocabulary cards (filterable by `deck_id` and `jlpt`) |
| `GET` | `/api/cards/due` | Fetch cards currently due for review |
| `POST` | `/api/cards` | Add a new vocabulary card manually |
| `POST` | `/api/cards/{id}/review` | Submit an SM-2 review grade (`again`, `hard`, `good`, `easy`) |
| `POST` | `/api/cards/refresh-meanings` | Backfill English/Arabic definitions for imported cards |
| `DELETE` | `/api/cards/{id}` | Delete a card |
| `GET` | `/api/stats` | Overall deck statistics and JLPT distribution |

## Quickstart

Run with Docker Compose:

    docker compose up -d --build

Then open `http://localhost:8080` in your browser.

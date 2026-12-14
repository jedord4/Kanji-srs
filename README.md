# kanji-srs

A clean, production-structured **Japanese Kanji & Vocabulary Spaced Repetition (SRS)** platform powered by a **FastAPI** + **SQLite** SM-2 backend, a **React + TypeScript (Vite)** frontend, **Nginx** reverse proxy, **Docker Compose**, and **GitHub Actions CI**.

---

## Architecture

```
+-------------------+        HTTP :80        +-----------------------------------+
|                   | ---------------------> |  Frontend Container (Nginx)       |
|   User Browser    |                        |  - Serves Vite React static dist  |
|                   | <--------------------- |  - Proxies /api/ & /health        |
+-------------------+                        +-----------------+-----------------+
                                                               |
                                                      Docker Network (:8000)
                                                               |
                                                               v
                                             +-----------------------------------+
                                             |  Backend Container (FastAPI)      |
                                             |  - SM-2 Scheduler (app/srs.py)    |
                                             |  - Pydantic v2 (app/schemas.py)   |
                                             |  - SQLite Layer (app/database.py) |
                                             +-----------------+-----------------+
                                                               |
                                                      Named Docker Volume
                                                       (kanji_srs_data)
                                                               |
                                                               v
                                             +-----------------------------------+
                                             |  /app/data/kanji_srs.db (SQLite)  |
                                             +-----------------------------------+
```

---

## Features

- **SM-2 Spaced Repetition Scheduler (`backend/app/srs.py`)**: Pure-function implementation supporting 4 grades (`again`, `hard`, `good`, `easy`), updating `repetitions`, `interval_days`, `ease_factor` (minimum `1.3`), and UTC `next_review_at`.
- **Automatic First-Boot Seeding (`backend/app/database.py`)**: Initializes `cards` table and seeds 8 Japanese engineering & daily vocabulary cards (`変革`, `挑戦`, `開発`, `検証`, `継続`, `改善`, `設計`, `習慣`) when empty.
- **Interactive Study Session**: Flip cards to reveal reading, meaning, JLPT tier, and context sentence, with live interval previews on all 4 grade buttons.
- **Immersion Capture & Deck Analytics**: Add custom vocabulary (`N5`–`N1` or `Custom`), view deck-wide stats (`Total Cards`, `Due Now`, `Mastered`), and filter/search/delete cards.

---

## API Endpoints

| Method | Endpoint | Description | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Health check (`{"status": "ok"}`) | `200` |
| `GET` | `/api/cards` | List all cards (optional `?jlpt=N3` filter) | `200` |
| `GET` | `/api/cards/due` | List cards due at or before current UTC time | `200` |
| `POST` | `/api/cards` | Create a new vocabulary card | `201` |
| `POST` | `/api/cards/{card_id}/review` | Submit SRS grade (`again` / `hard` / `good` / `easy`) | `200` |
| `DELETE` | `/api/cards/{card_id}` | Delete a vocabulary card | `204` |
| `GET` | `/api/stats` | Total cards, due count, mastered count, and JLPT breakdown | `200` |

---

## Quickstart (Docker Compose)

1. Clone the repository and launch the stack:

```bash
git clone <your-repo-url> kanji-srs
cd kanji-srs
docker compose up --build -d
```

2. Open **http://localhost** in your browser.
   - Health check: `curl http://localhost/health` -> `{"status":"ok"}`
   - SQLite database is persisted in the `kanji_srs_data` Docker named volume.

3. Stop the stack (data remains persisted in volume):

```bash
docker compose down
```

---

## Local Development (Without Docker)

### Backend

```bash
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
cd backend
pytest -v
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** (Vite proxies `/api` and `/health` to `http://localhost:8000`).

---

## Deploying to AWS EC2 (Ubuntu 24.04 / 22.04)

1. **Launch EC2 Instance & Security Group**
   - Provision an Ubuntu LTS instance (e.g., `t3.micro` or `t3.small`).
   - Configure inbound Security Group rules:
     - `SSH (22)` from your IP
     - `HTTP (80)` from `0.0.0.0/0` (and `HTTPS (443)` if adding TLS later)

2. **SSH into the Server & Install Docker + Compose Plugin**

```bash
ssh -i /path/to/key.pem ubuntu@<EC2_PUBLIC_IP>

sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
newgrp docker
```

3. **Clone & Start the Application**

```bash
git clone <your-repo-url> kanji-srs
cd kanji-srs
docker compose up --build -d
```

4. **Verify Deployment**

```bash
docker compose ps
curl -f http://localhost/health
```

Visit `http://<EC2_PUBLIC_IP>` in your browser to start studying.

> **Optional TLS**: Put Caddy or Certbot + Nginx in front of port `80` once a domain name points to the EC2 Elastic IP.

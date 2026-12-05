# College PYQ Topic Heatmap & Study Planner

A web app where class representatives upload previous year question papers (PYQs) and every
student gets:

- a **topic × year heatmap** showing which topics repeat in mid-terms and end-sems,
- **topic frequency** and **year-wise trend** charts,
- a **weekly study plan** (greedy algorithm) based on topic frequency and their own progress,
- **question search** with instant prefix autocomplete (Trie),
- **automatic topic tagging** of new questions by a Python ML service (TF-IDF + Logistic Regression).

BTech BED Project · VGU Jaipur.

> **New here? Open [START_HERE.md](START_HERE.md)** for a step-by-step guide: install, run,
> push to GitHub, swap in real papers, and get ready to deploy.

> **Sample data.** The app ships with a sample subject (Operating Systems, 5 units, 11 topics)
> and 12 sample papers (2022–2025) so every page has something to show. These questions were
> written for the demo; they are **not real VGU papers**. Replace them with your real papers
> before the viva (see [Using your real papers](#using-your-real-papers)).

---

## Contents

1. [Tech stack](#tech-stack)
2. [Project structure](#project-structure)
3. [Run it on localhost](#run-it-on-localhost)
4. [Database (MongoDB Atlas)](#database-mongodb-atlas)
5. [Using the app](#using-the-app)
6. [Using your real papers](#using-your-real-papers)
7. [How the main features work](#how-the-main-features-work)
8. [Tests](#tests)
9. [Docker](#docker)
10. [Environment variables](#environment-variables)
11. [Working from GitHub](#working-from-github)
12. [Before deploying](#before-deploying)
13. [Troubleshooting](#troubleshooting)

---

## Tech stack

| Layer | Technology | Where |
|---|---|---|
| Frontend | React 19 (Vite), React Router, Bootstrap 5 (react-bootstrap), Chart.js (react-chartjs-2), Axios, Context API | `client/` |
| Backend | Node.js, Express 5, JWT, bcrypt (bcryptjs), Multer | `server/` |
| Database | MongoDB Atlas + Mongoose (aggregation pipelines, indexes) | `server/src/models/` |
| ML service | Python, FastAPI, pandas, scikit-learn (TF-IDF + Logistic Regression) | `ml-service/` |
| DevOps | Docker, docker-compose, GitHub Actions | `docker-compose.yml`, `*/Dockerfile`, `.github/workflows/ci.yml` |
| Testing | Jest + Supertest (backend), pytest (ML), Postman collection | `server/tests/`, `ml-service/tests/`, `docs/postman_collection.json` |

**DSA used**

| Concept | Used for | Code |
|---|---|---|
| Trie | Search autocomplete: every word of every question is inserted; a prefix like `sema` is completed to `semaphore` | `server/src/dsa/Trie.js`, `server/src/services/searchIndex.js` |
| HashMap | Counting questions per topic per year for the heatmap (`Map` of topic → year → count) | `server/src/services/analytics.js` |
| Greedy algorithm | Study planner: sort topics by priority, fill each week's hours from the top | `server/src/services/planner.js` |

## Project structure

```
.
├── client/                 React app (Vite)
│   ├── public/             favicon, CSV template, sample CSV
│   └── src/
│       ├── api/            Axios instance (JWT interceptor) + endpoint helpers
│       ├── context/        AuthContext (logged-in user), SubjectContext (selected subject)
│       ├── components/     Navbar, ProtectedRoute, HeatmapGrid, QuestionsModal, badges…
│       ├── pages/          Landing, Login, Signup, Dashboard, Heatmap, Planner, Search,
│       │                   Questions, Upload (CR), Subjects (CR)
│       └── styles/app.css
├── server/                 Express REST API
│   ├── src/
│   │   ├── config/         env + MongoDB connection
│   │   ├── models/         User, Subject, Topic, Question, UserProgress
│   │   ├── middleware/     auth (JWT, roles), upload (Multer), errors
│   │   ├── routes/         auth, subjects, questions, analytics, progress, planner, search, ml
│   │   ├── services/       analytics, planner, searchIndex, csvImport, mlClient
│   │   └── dsa/Trie.js
│   ├── seed/               seed script + sample subject and papers
│   └── tests/              Jest tests
├── ml-service/             FastAPI topic tagger
│   ├── app/                main.py (API), tagger.py (model)
│   ├── data/               labelled training data (subject,text,topic)
│   ├── train.py            retrain + accuracy report
│   └── tests/              pytest tests
├── docs/                   API.md, Postman collection, sample CSV
├── scripts/                setup.js, run-ml.js (cross-platform helpers)
├── docker-compose.yml
└── package.json            root scripts: setup, dev, test…
```

## Run it on localhost

### 1. Install the tools (once)

- **Node.js 20 or newer** (tested with Node 24): <https://nodejs.org>
- **Python 3.10 or newer**: <https://www.python.org/downloads/> (on Windows, tick *"Add python.exe to PATH"*).
  Python is only needed for auto-tagging. Everything else works without it.

### 2. Set up the project (once)

Open a terminal in this folder and run:

```bash
npm run setup
```

This installs the npm packages for the root, `server/` and `client/`, creates a Python virtual
environment in `ml-service/.venv`, installs the Python packages and trains the topic tagger.
It takes a few minutes the first time. (No Python? Use `npm run setup -- --no-ml`.)

### 3. Start everything

```bash
npm run dev
```

This starts three things together (stop them all with `Ctrl + C`):

| Service | URL |
|---|---|
| Website (React) | <http://localhost:5173> |
| API (Express) | <http://localhost:4000/api/health> |
| ML service (FastAPI) | <http://localhost:8000/docs> |

Open **<http://localhost:5173>**.

### Demo accounts

On first start (empty database) the server adds the sample subject and three demo accounts.
On the login page (in development) there are one-click buttons for them.

| Role | Email | Password |
|---|---|---|
| Student | `student@pyq.demo` | `Demo@1234` |
| Class rep (CR) | `cr@pyq.demo` | `Demo@1234` |
| Admin | `admin@pyq.demo` | `Demo@1234` |

New users can sign up as students. To sign up as a **CR** you need the CR code, which is
`CR_SIGNUP_CODE` in `server/.env`.

### Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start website + API + ML service |
| `npm run dev:server` / `dev:client` / `dev:ml` | Start just one of them |
| `npm test` | Run backend (Jest) and ML (pytest) tests |
| `npm run seed` | Add the sample data if the database has no subjects |
| `npm run seed:reset` | **Delete all app data** (users, subjects, questions, progress) and re-seed |
| `npm run train:ml` | Retrain the topic tagger and print its accuracy |
| `npm run build` | Production build of the React app (`client/dist`) |

## Database (MongoDB Atlas)

`server/.env` is already set up with the team's **MongoDB Atlas** cluster (`MONGO_URI`) and
the database name `collage-pyq-finder` (`MONGO_DB_NAME`). The server creates the collections
(`users`, `subjects`, `topics`, `questions`, `userProgress`) and indexes itself, and adds the
sample data on the first start.

- **Allow your IP in Atlas.** Atlas only accepts connections from allowed IP addresses:
  Atlas → *Security → Network Access → Add IP Address* → *Add current IP address*
  (or `0.0.0.0/0` to allow everyone while testing). If the server prints
  *"Could not connect to MongoDB"*, this is the usual reason.
- **No Atlas / offline?** Make `MONGO_URI=` empty in `server/.env`. The server then starts a
  temporary in-memory MongoDB (it downloads MongoDB once, a few hundred MB, on the first run).
  Data is lost when the server stops, so this is only for quick testing.
- `server/.env` holds the database password and the JWT secret. It is in `.gitignore`:
  **never commit it** and never paste it in public.

## Using the app

**Students**

1. **Dashboard**: papers analysed, most repeated topic, your progress, top topics, questions per unit.
2. **Heatmap**: topic × year grid (switch to units, marks, or one exam type). Click a cell to see its questions.
   Below it: topics asked every year, rarely asked topics, frequency and trend charts.
3. **Planner**: mark each topic *not started / in progress / done*, choose hours per week and
   weeks until the exam, and get a week-by-week plan with PYQs to practise for each topic.
4. **Search**: type a few letters for suggestions; results show how many times a question was asked and in which papers.
5. **Questions**: browse every question with filters.

**Class representatives (CR)** also get:

6. **Upload**: upload a CSV of questions (with an *Undo this upload* button), add one question
   with an ML topic suggestion, and retrain the tagger.
7. **Questions**: fix topics inline, confirm auto-tags (✓) and delete questions. The
   *Only questions that need a topic review* switch lists untagged and low-confidence questions.
8. **Subjects**: create subjects, add/rename/delete topics, set study hours per topic.

### CSV format

| Column | Required | Example |
|---|---|---|
| `question_text` | yes | `Explain Banker's algorithm with an example.` |
| `exam_year` | yes | `2025` |
| `exam_type` | yes | `Mid-Term 1`, `Mid-Term 2` or `End-Sem` (also `mid 1`, `MST-2`, `End Semester`…) |
| `marks` | no | `10` |
| `unit` | no | `3` (narrows auto-tagging to that unit's topics) |
| `topic` | no | Exact topic name. **Empty = auto-tag with the ML service** |
| `question_no` | no | `Q4` |

Template: `client/public/pyq-upload-template.csv` (also a button on the Upload page).
Example to try auto-tagging: `docs/sample-data/os-2026-papers-untagged.csv`.
Excel: *File → Save As → CSV UTF-8*. Re-uploading the same paper skips duplicates.

## Using your real papers

1. Log in as a CR or admin → **Subjects** → **New subject** (e.g. code `DBMS`) with its units and topics.
2. Put your papers into the CSV format above. Fill in `topic` for as many questions as you can.
3. **Upload** them. Rows without a topic are auto-tagged.
4. Auto-tagging only knows a subject after it has labelled examples. For a new subject: tag
   questions (CSV `topic` column or the Questions page), then press **Retrain now** on the Upload
   page. You can also add labelled rows to `ml-service/data/training_data.csv` and run `npm run train:ml`.
5. To remove the sample Operating Systems subject, log in as admin → Subjects → *Delete subject*.
   Or start clean with `AUTO_SEED=false` and `npm run seed:reset` (this wipes **all** app data).

## How the main features work

**Heatmap (aggregation pipeline + HashMap).** One MongoDB aggregation groups questions by
`(topic, examYear)` and sums counts and marks. A JavaScript `Map` turns those rows into a
topic → year → count grid, including zero cells. Indexes on `{subject, examYear}` and `{topic}`
keep it fast.

**Study planner (greedy).**

```
frequencyScore = 0.6 × (papers the topic appeared in ÷ all papers)
               + 0.4 × (topic's questions ÷ most-asked topic's questions)
priority       = 100 × frequencyScore × progressWeight   (not started 1.0, in progress 0.6, done 0)
hoursLeft      = topic's estimated hours (half if in progress, 0 if done)
```

Topics are sorted by priority. Each week is filled with the highest-priority topic until its
hours run out; a topic that does not fit continues the next week. Leftover time becomes
"revision + PYQ practice". Topics that do not fit at all are listed with the hours per week needed.

**Search (Trie).** Every word of every question goes into a Trie (one per subject, rebuilt when
questions change). The last word you type is completed from the Trie, ranked by how many
questions match the earlier words too. Results match word beginnings and are grouped, so a
question asked in 5 papers appears once with "Asked 5×".

**Auto-tagging (ML service).** `TF-IDF` turns question text into word and character n-gram
weights. `LogisticRegression` learns which weights point to which topic. One model per subject
code. The Node server sends text (and, if the CSV gives a unit, only that unit's topics as
candidates) to `POST /tag` and saves the topic with its confidence. Tags below
`ML_REVIEW_THRESHOLD` (0.4) are flagged *needs review*. The ML service never touches the
database, so the database password stays only in the Node server. If it is down, uploads still
work and questions are saved as *needs review*.
On the sample data, the tagger gets about 80% right on questions it has not seen (`npm run train:ml` prints the report).

## Tests

```bash
npm test            # both suites
npm run test:server # Jest: Trie, planner, exam-type parsing + API tests on an in-memory MongoDB
npm run test:ml     # pytest: model + FastAPI endpoints
```

The server tests start a temporary MongoDB, so the first run downloads it (a few hundred MB, once).

**Postman:** import `docs/postman_collection.json`, run *Auth → Login (demo CR)* (saves the token),
then *Subjects → List subjects* (saves the subject id). Every other request then works.
Full endpoint list: [`docs/API.md`](docs/API.md).

**GitHub Actions** (`.github/workflows/ci.yml`) runs the Jest tests, the pytest tests and the
React build on every push to `main`/`dev` and on every pull request.

## Docker

With Docker Desktop installed:

```bash
docker compose up --build
```

Then open <http://localhost:3000>. This runs the React build behind nginx (which forwards
`/api` to the server), the Express server and the ML service. The server reads `server/.env`,
so it uses the Atlas database.

No Atlas? Set `MONGO_URI=mongodb://mongo:27017` in `server/.env` and run
`docker compose --profile local-db up --build` to add a local MongoDB container.

## Environment variables

`server/.env` (copy of `server/.env.example`; `npm run setup` creates one if missing):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | API port |
| `MONGO_URI` | *(empty)* | MongoDB connection string. Empty = temporary in-memory DB (dev only) |
| `MONGO_DB_NAME` | `pyq_heatmap` | Database name inside the cluster |
| `DNS_SERVERS` | *(empty)* | Only if `mongodb+srv` lookups fail (the server already falls back to 8.8.8.8 / 1.1.1.1) |
| `JWT_SECRET` | | Long random string that signs login tokens. Required in production |
| `JWT_EXPIRES_IN` | `7d` | Login lifetime |
| `CR_SIGNUP_CODE` | | Code needed to sign up as a CR. Empty = CR sign-up disabled |
| `ML_SERVICE_URL` | `http://localhost:8000` | Where the FastAPI service runs |
| `ML_API_KEY` | *(empty)* | Optional shared secret with the ML service |
| `ML_REVIEW_THRESHOLD` | `0.4` | Auto-tags below this confidence are flagged for review |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed browser origin(s) for CORS, comma separated |
| `AUTO_SEED` | `true` | Add the sample subject when the database has no subjects |
| `SEED_DEMO_USERS` | `true` | Create the demo accounts while seeding |
| `SERVE_CLIENT` | `false` | Serve `client/dist` from Express (single-service hosting) |
| `MAX_UPLOAD_MB` | `2` | CSV size limit |

`client/.env` (optional, see `client/.env.example`): `VITE_API_URL` (API base URL when the
frontend is hosted separately), `VITE_PROXY_TARGET` (dev proxy target), `VITE_SHOW_DEMO_LOGINS`.

`ml-service/.env` (optional, see `ml-service/.env.example`): `ML_API_KEY`, `MODEL_PATH`, `TRAINING_DATA`.

## Working from GitHub

Repo: <https://github.com/rajput905/collage-pyq-finder>

```bash
git clone https://github.com/rajput905/collage-pyq-finder.git
cd collage-pyq-finder
npm run setup        # creates server/.env from server/.env.example if it is missing
npm run dev
```

`server/.env` is **not** in the repo (it holds the Atlas password and JWT secret), so a fresh
clone uses a temporary in-memory database. To use the shared Atlas database, put the real
`MONGO_URI` (and `MONGO_DB_NAME=collage-pyq-finder`) into your own `server/.env`. Share these
values privately, never through GitHub.

`.gitignore` keeps out `node_modules/`, `.env` files, the Python venv, trained model files and
build output. Suggested branches: `main` (stable), `dev` (integration), `feature/*` (one task
each), merged through pull requests; GitHub Actions runs the tests on every pull request.

## Before deploying

- **Rotate the Atlas password** (Atlas → Database Access → Edit user → new password) and put
  the new one only in the hosting provider's environment variables. The current one has been
  shared in chat.
- Set `SEED_DEMO_USERS=false` and delete or change the demo accounts: their password is public in this README.
- Use a new long `JWT_SECRET` and a new `CR_SIGNUP_CODE`.
- Set `NODE_ENV=production` and `CLIENT_ORIGIN` to the real website URL.
- Keep the ML service private (or set `ML_API_KEY` on both sides).
- Simple hosting options: one Node service with `SERVE_CLIENT=true` after `npm run build`
  (serves website + API together) plus one Python service for the ML app. Or use the Docker
  images on any container host.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Could not connect to MongoDB` / timeout | Atlas → Network Access → add your current IP. Check internet. |
| `querySrv ECONNREFUSED` | Some routers/ISPs block DNS SRV lookups from Node. The server retries with Google/Cloudflare DNS automatically; if it still fails, set `DNS_SERVERS=8.8.8.8,1.1.1.1` in `server/.env`. |
| `bad auth : authentication failed` | Wrong username/password in `MONGO_URI` (Atlas → Database Access). |
| `EADDRINUSE` (port 4000 / 5173 / 8000 in use) | Another copy is still running. Close it, or change `PORT` in `server/.env` (and `VITE_PROXY_TARGET` in `client/.env`). |
| "Auto-tagging offline" on the Upload page | The ML service is not running. Run `npm run setup` (needs Python), then `npm run dev`. The site works without it. |
| `Python 3 was not found` | Install Python 3.10+ and tick "Add to PATH", then `npm run setup`. |
| Logged out after restarting the server | Normal with the in-memory database (it starts empty). With Atlas you stay logged in. |
| Questions saved as "needs review" | No topic in the CSV and the ML service was off or unsure. Fix them on **Questions** with the review switch on. |

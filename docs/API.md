# API reference

Base URL (local): `http://localhost:4000/api`

All routes except `/health`, `/auth/signup` and `/auth/login` need a header:

```
Authorization: Bearer <token from login/signup>
```

Errors always come back as JSON: `{ "message": "what went wrong" }` with a 4xx/5xx status.
Roles: `student`, `cr` (class representative), `admin`. "CR" below means `cr` or `admin`.

A ready-made Postman collection is in [`postman_collection.json`](postman_collection.json)
(import it, run **Auth → Login (demo CR)**, then **Subjects → List subjects**).

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/signup` | `{ name, email, password, role?, crCode? }` | Password: 8+ chars with letters and numbers. `role: "cr"` needs `crCode` = `CR_SIGNUP_CODE` from `server/.env`. Returns `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` | Returns `{ token, user }`. Rate limited (30 tries / 15 min / IP) |
| GET | `/auth/me` | | Returns `{ user }` |

## Subjects and topics

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/subjects` | all | Subjects with `topicCount`, `unitCount`, `questionCount` |
| GET | `/subjects/:id` | all | `{ subject: { ..., topics: [{ _id, unit, name, estimatedHours }] } }` |
| POST | `/subjects` | CR | `{ name, code, branch?, semester?, description?, topics: [{ name, unit, estimatedHours? }] }` |
| PATCH | `/subjects/:id` | CR | Any of `name, branch, semester, description` |
| DELETE | `/subjects/:id` | admin | Deletes subject + its topics, questions and progress |
| POST | `/subjects/:id/topics` | CR | `{ name, unit, estimatedHours? }` |
| PATCH | `/subjects/topics/:topicId` | CR | Any of `name, unit, estimatedHours` |
| DELETE | `/subjects/topics/:topicId` | CR | Its questions become untagged ("needs review") |

## Questions

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/questions?subject=&examYear=&examType=&unit=&topic=&needsReview=true&q=&page=&limit=` | all | Paginated `{ items, total, page, pages }`. `topic=none` = untagged |
| POST | `/questions/upload` | CR | `multipart/form-data`: `subject` (id) + `file` (.csv, max 2 MB, 2000 rows). Returns counts, `errors[]`, `warnings[]`, `batchId` |
| DELETE | `/questions/batch/:batchId` | CR | Undo one CSV upload |
| POST | `/questions` | CR | `{ subject, text, examYear, examType, marks?, unit?, topic?, questionNo? }`. No topic → ML tags it |
| PATCH | `/questions/:id` | CR | Edit fields. `topic: "<id>"` sets a manual topic; `needsReview: false` confirms an auto-tag |
| DELETE | `/questions/:id` | CR | |
| POST | `/questions/suggest-topic` | all | `{ subject, text, unit? }` → `{ available, suggestion, alternatives }` |
| GET | `/questions/template.csv` | all | Blank CSV template |

`examType` accepts `MID1`, `MID2`, `ENDSEM` or friendly forms like `Mid-Term 1`, `mid 2`, `End-Sem`, `End Semester`.

## Analytics

| Method | Path | Notes |
|---|---|---|
| GET | `/analytics/heatmap?subject=&groupBy=topic\|unit&examType=` | `{ years, papersPerYear, rows: [{ label, unit, cells: { 2024: { count, marks } }, total, yearsAsked }], max }` |
| GET | `/analytics/frequency?subject=` | Per topic: `questionCount, totalMarks, papersAppeared, appearanceRate, yearsAsked, lastAsked` |
| GET | `/analytics/trend?subject=` | Questions per unit per year |
| GET | `/analytics/summary?subject=` | Totals for the dashboard |

## Progress and planner

| Method | Path | Notes |
|---|---|---|
| GET | `/progress?subject=` | Status of every topic for the logged-in user |
| PUT | `/progress/:topicId` | `{ status: "not_started" \| "in_progress" \| "done" }` |
| POST | `/planner/generate` | `{ subject, hoursPerWeek (1-80), weeks (1-26) }` → `{ summary, weeks: [{ week, items, hoursUsed, spareHours, revision? }], unscheduled, ranking, practice }` |

## Search

| Method | Path | Notes |
|---|---|---|
| GET | `/search/suggest?subject=&q=` | Trie autocomplete: `{ words: [{ word, count }], questions: [{ _id, text }] }` |
| GET | `/search?subject=&q=&examYear=&examType=&unit=&topic=` | Results grouped by identical text, with `occurrences` and `timesAsked` |

## ML

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/ml/status` | all | Is the Python service up, and its models per subject |
| POST | `/ml/retrain` | CR | `{ subject }`: sends all hand-tagged questions to the ML service to retrain that subject |

## Python ML service (port 8000, internal)

Interactive docs at `http://localhost:8000/docs` while it runs.

| Method | Path | Body |
|---|---|---|
| GET | `/health` | Models per subject code, with sample count and cross-validated accuracy |
| POST | `/tag` | `{ "subject": "OS", "text": "..." }` or `{ "subject": "OS", "items": [{ "text": "...", "candidates": ["CPU Scheduling", ...] }] }` → `{ predictions: [{ topic, confidence, alternatives }] }` |
| POST | `/train` | `{ "subject": "OS", "samples": [{ "text": "...", "topic": "..." }], "include_base": true }` |

If `ML_API_KEY` is set, `/tag` and `/train` need the header `X-API-Key: <key>`.

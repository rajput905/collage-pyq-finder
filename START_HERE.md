# START HERE: hand-over guide

Hi Ritik! This is the complete **College PYQ Topic Heatmap & Study Planner** project, built from
your design doc. Follow these steps in order. Steps 1–4 get it running on your laptop; step 5
puts it on your GitHub repo; steps 6–8 are for before the viva and deployment.

Everything else (features, API, tests, Docker, troubleshooting) is in [README.md](README.md).

---

## 1. Install these (skip what you already have)

| Tool | Why | Download |
<!-- |---|---|--- | -->
| **Node.js 20+** (LTS) | Website + API | <https://nodejs.org> |
| **Python 3.10+** | Auto-tagging ML service | <https://www.python.org/downloads/>: on Windows, tick **"Add python.exe to PATH"** in the installer |
| **Git** | Pushing to GitHub | <https://git-scm.com/downloads> |
| VS Code (optional) | Editing the code | <https://code.visualstudio.com> |

Check them in a terminal (`node -v`, `python --version`, `git --version`).
On Mac/Linux use `python3 --version`.

## 2. Unzip and open the folder

1. Unzip `collage-pyq-finder.zip` somewhere simple, e.g. `C:\Projects\collage-pyq-finder`.
2. Open a terminal **inside that folder** (in VS Code: *File → Open Folder*, then *Terminal → New Terminal*).

The folder already contains `server/.env` with **your MongoDB Atlas connection** (database
`collage-pyq-finder`), a login-token secret and the CR sign-up code. Keep this file private.
It is automatically kept out of GitHub.

## 3. Set up (one time, 3–5 minutes)

```bash
npm run setup
```

This installs all packages (website, API and Python) and trains the topic-tagging model.
It ends with **"[setup] Done!"**.

## 4. Run it

```bash
npm run dev
```

Wait until you see `Server running on http://localhost:4000` and `Local: http://localhost:5173`,
then open **<http://localhost:5173>**. Stop everything with `Ctrl + C`.

**Log in** with the one-click demo buttons on the login page, or:

| Role | Email | Password |
<!-- |---|---|---| -->
| Student | `student@pyq.demo` | `Demo@1234` |
| Class rep (CR, can upload) | `cr@pyq.demo` | `Demo@1234` |
| Admin | `admin@pyq.demo` | `Demo@1234` |

Your Atlas database already has the sample subject and these accounts (it was tested once).

**Quick demo tour:** Dashboard → Heatmap (click any coloured cell) → Planner (mark a topic
*Done* and watch the plan change) → Search (type `sema`) → log in as CR → Upload → upload
`docs/sample-data/os-2026-papers-untagged.csv` and watch it auto-tag the topics.

> **If the server says "Could not connect to MongoDB":** go to <https://cloud.mongodb.com> →
> your project → **Security → Network Access → Add IP Address → Add Current IP Address**
> (or `0.0.0.0/0` to allow all while testing). Wait a minute and run `npm run dev` again.

## 5. Put it on your GitHub repo

Your repo `rajput905/collage-pyq-finder` only has a one-line README. These commands add the
project **on top of** your existing commit, so no force-push is needed. Run them in the
project folder, one by one:

```bash
git init -b main
git remote add origin https://github.com/rajput905/collage-pyq-finder.git
git fetch origin
git reset origin/main
git add -A
git status
```

**Check the `git status` list:** `server/.env`, `node_modules` and `.venv` must **NOT** appear
(the `.gitignore` handles this). If `server/.env` shows up, stop and don't push.

Then:

```bash
git commit -m "Add College PYQ Topic Heatmap and Study Planner"
git push -u origin main
```

(If Git asks you to log in, sign in to GitHub in the browser window it opens.)

After pushing, the **Actions** tab on GitHub runs the tests automatically (green tick = OK).

**Teammates** clone the repo, run `npm run setup` and `npm run dev`. Without `server/.env`
they get a temporary local database. To share the Atlas database, send them the `MONGO_URI`
and `MONGO_DB_NAME` lines from your `server/.env` **privately** (WhatsApp is fine, GitHub is not).

## 6. Replace the sample data with your real papers (before the viva)

The **Operating Systems** subject and its 12 papers are **sample data written for the demo,
not real VGU papers**. Your design doc says the viva demo should use real college data:

1. Log in as **admin** → **Subjects** → **New subject**: your subject's name and code (e.g. `DBMS`),
   with every unit and topic.
2. Type your papers into a CSV (template: Upload page → *Template* button). Columns:
   `question_text, exam_year, exam_type, marks, unit, topic, question_no`.
   Fill `topic` with the exact topic name where you can; leave it empty to auto-tag.
3. Log in as **CR/admin** → **Upload** → upload the CSV.
4. Auto-tagging learns a new subject from tagged examples: after uploading tagged questions,
   press **Retrain now** on the Upload page.
5. To remove the sample subject: admin → **Subjects** → select OS → **Delete subject**.

More detail: README → *Using your real papers*.

## 7. Fill in your details

- `README.md`: add your team name, members and subject at the top.
- `client/src/components/Layout.jsx` and `client/src/pages/Landing.jsx`: footer text
  ("BTech BED Project · VGU Jaipur"), change it if needed.

## 8. Before deploying (making it public)

1. **Change the Atlas password** (Atlas → Database Access → Edit → new password), because the
   current one was shared in chat. Update `MONGO_URI` in `server/.env` / your hosting settings.
2. In `server/.env`: set `SEED_DEMO_USERS=false`, and create your own admin account (the demo
   password is public in the README). Also set a new `JWT_SECRET` and `CR_SIGNUP_CODE`.
3. Set `NODE_ENV=production` and `CLIENT_ORIGIN` to your website's URL.
4. Easiest hosting: see README → *Before deploying* (one Node service that serves the website
   and API together, plus one Python service), or `docker compose up --build` (README → *Docker*).

## Commands cheat sheet

| Command | What it does |
<!-- |---|---| -->
| `npm run setup` | Install everything (run once, or after pulling new packages) |
| `npm run dev` | Start website + API + ML service |
| `npm test` | Run all tests |
| `npm run seed` | Add sample data if the database is empty |
| `npm run seed:reset` | ⚠️ Delete **all** app data in the database and re-add the sample data |
| `npm run build` | Production build of the website |

## If something goes wrong

| You see | Do this |
<!-- |---|---| -->
| `Could not connect to MongoDB` | Atlas Network Access → add your IP (step 4 note) |
| `'npm' is not recognized` | Install Node.js, then close and reopen the terminal |
| `Python 3 was not found` | Install Python with "Add to PATH", reopen the terminal, `npm run setup` again |
| `EADDRINUSE` / port already in use | An old `npm run dev` is still running. Close that terminal (or restart the laptop) |
| Upload page says *Auto-tagging offline* | The Python service isn't running. Run `npm run setup` again, then `npm run dev` |
| Anything else | README → *Troubleshooting* |

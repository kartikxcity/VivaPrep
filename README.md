# VivaPrep

Practice explaining C++, Python, Java and JavaScript. Each viva has three core questions and up to two follow-ups. Reports include scores, weak areas and an expandable review of your answers.

## Practice modes

Choose a mode on the upload page. Existing sessions and clients that omit the mode use Interview. The browser starts with Learning selected when the server has a Groq key.

- **Interview** gives feedback after each answer. The API rejects hint and reveal requests.
- **Learning** offers two progressively more specific hints per question. Each lowers the maximum by one point. A 7/10 stays a 7 after two hints, while a 10 becomes an 8.
- **Show answer** asks for confirmation. A successful reveal ends that question at 0/10 and saves an explanation, source reference and sample interview response. A short check follows. If a follow-up would exceed the limit or create a nested follow-up, the check is ungraded.

The report counts hints and reveals separately. The unaided average includes only questions answered without either. A dash means no unaided answers. Each hint or reveal requests one extra model response. Failed help requests leave the question and score unchanged. Loaded hints and completed answers persist across devices. Unsubmitted drafts stay in the current page only.

The existing Render Docker startup runs the additive 0002 migration automatically. Deploy the backend before the frontend when releasing separately. No new environment variables are required.

## This Windows installation

Open http://127.0.0.1:5173 and create an account. To restart after a reboot, run `./Start-VivaPrep.ps1` in PowerShell from this directory. It uses the existing Python environment, Vite and a private PostgreSQL 17 cluster under `.local/data` on loopback port 55439. Keep that directory and the root `.env` private and backed up. They are excluded from Git.

The launcher uses the installed environments. For a new checkout, use Compose or set up the dependencies below. Restart Django after editing environment variables. The health endpoint is http://127.0.0.1:8000/api/health/.

## Docker Compose

With Docker and Compose installed, copy `.env.example` to `.env` if no configuration exists. Set a random SECRET_KEY, a separate random hexadecimal POSTGRES_PASSWORD and optionally GROQ_API_KEY. Generate each secret independently with `python -c "import secrets; print(secrets.token_hex(32))"`. Compose supplies its own DATABASE_URL on the private network. It uses a separate persistent database volume.

```sh
docker compose up --build
```

Visit http://127.0.0.1:8080. Nginx serves the production React build and proxies the API. Run `docker compose down` to stop the stack while keeping the volume.

## Native development from a fresh checkout

Use Python 3.11 with development headers, Node 22.12+ and PostgreSQL. Create a database named vivaprep owned by a dedicated role. Set DATABASE_URL and SECRET_KEY in the root `.env` using the example. Use the local server port for your PostgreSQL installation. Never place database or AI credentials in the frontend.

From the repository root, in PowerShell on 64-bit Windows with CPython 3.11 installed, run

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt ziglang==0.13.0
Set-Location backend
..\.venv\Scripts\python build_windows.py
..\.venv\Scripts\python manage.py migrate
..\.venv\Scripts\python manage.py runserver 127.0.0.1:8000
```

On Linux or macOS, use a C++17 compiler and the normal setuptools build

```sh
python3.11 -m venv .venv
. .venv/bin/activate
python -m pip install setuptools -r backend/requirements.txt
cd backend
python setup.py build_ext --inplace
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

In a second terminal from the repository root, run

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173. Vite forwards requests under /api to Django. Leave frontend/.env absent during local development. Rebuild the extension after changing engine.cpp.

## Tests

- From backend with the virtual environment active, run `python manage.py test`. The test role needs permission to create a temporary PostgreSQL database. These tests never call Groq.
- From frontend, run `npm run build` for a production compilation.
- With both servers running, run `node tests/flow.mjs` from frontend. It uses installed Chrome, checks 1440 × 900 and 390 × 844 layouts and writes screenshots under .local/shots. Use CHROME_CHANNEL=msedge if appropriate. It creates disposable accounts and saved sample sessions in the configured development database. When a key is configured, it sends synthetic examples to Groq and uses the account's quota.

- Run `node tests/flow.mjs --learning` with a working development Groq key to exercise both hints, reload, cancel, reveal, scoring and report history. The default browser test covers Interview.

## Hosted deployment

1. Push the tracked files to your own Git repository, excluding local secrets. Create a Neon PostgreSQL database and copy the TLS connection string into the Render secret DATABASE_URL. Keep its SSL options. A direct connection is simplest for this small service.
2. Import the repo as a Render Blueprint using render.yaml. Set GROQ_API_KEY and FRONTEND_ORIGINS to your Groq key and exact HTTPS frontend origin respectively. Multiple origins are comma-separated, with no trailing slash. Render generates SECRET_KEY. The backend uses RENDER_EXTERNAL_HOSTNAME automatically. Add custom API domains to ALLOWED_HOSTS if needed. The Docker entrypoint applies migrations and starts Gunicorn. Check /api/health/.
3. Import the same repo into Vercel with frontend as the project root and Vite as the framework. Set VITE_API_URL to the deployed Render URL ending in /api without a trailing slash. The included vercel.json handles deep links. Confirm the final Vercel origin in Render, redeploy after environment changes and try a sample session.
4. Keep DEBUG=False. Use an edge request-size limit and rate limits before public use. The included Django throttles use per-process memory. For a scaled service use a shared cache, monitor provider costs, set a data retention policy and arrange backups. Free hosting may sleep or throttle requests.

See [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Render Blueprints](https://render.com/docs/blueprint-spec), [Neon connection security](https://neon.com/docs/connect/connect-securely) and [Groq model details](https://console.groq.com/docs/model/openai/gpt-oss-20b).

## Data and scoring

JWT access and refresh tokens live in browser session storage. Logout blacklists the refresh token. Access tokens expire after 20 minutes. Only the session owner can read or update their history. PostgreSQL holds code and answers as text. Upload a single UTF-8 file up to 64 KiB. Tree-sitter and the C++ engine only parse source. Parsing checks syntax and cannot prove that code compiles or runs.

With GROQ_API_KEY set, the backend sends selected source excerpts, questions and relevant answers to Groq. Remove secrets and sensitive material first. The default model is openai/gpt-oss-20b. A missing key, provider error or invalid response activates local practice for question generation and grading. Local scores measure keyword coverage, references and examples. They cannot judge correctness. AI feedback can also be wrong. Hints and reveals require a working model.

To add a language, install its Tree-sitter grammar, pin it in backend/requirements.txt, register its extensions and node types in backend/viva/languages.py and add a sample to the tests. The upload picker reads this registry. Extend engine.cpp for grammars with different name or call conventions. Matching calls by name can conflate overloads, and long code excerpts are truncated for the model.

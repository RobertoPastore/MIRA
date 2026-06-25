# Auth — JWT single-user

- **Registrazione libera** + **login JWT** (`auth/routes.py`).
- Password hash con **bcrypt** (`auth/jwt_utils.py`).
- Token **PyJWT** (HS256), scadenza configurabile (`JWT_EXPIRE_MINUTES`).
- Dipendenza `get_current_user` (`auth/deps.py`): risolve l'utente dal
  `Authorization: Bearer <token>`; ogni rotta applica l'ownership su `user_id`.
- **Single-user**: la piattaforma è pensata per un utente; la tabella `users`
  esiste ma non c'è multi-tenant isolation (tutti i dati sono dell'utente loggato).

## API
- `POST /auth/register` → `{ access_token, user }`.
- `POST /auth/login` → `{ access_token, user }`.
- `GET /auth/me` → profilo.

## Chiavi API (`settings_app/routes.py`)
- `GET /settings/keys` — valori **mascherati** (ultime 4 cifre).
- `POST /settings/keys` — aggiorna il file `.env` alla root e l'environment
  del processo. Chiavi gestite: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`,
  `GEMINI_API_KEY`, `OLLAMA_BASE_URL`, `OLLAMA_API_KEY`.
- Il file `.env` è in `.gitignore` → **mai committato**.

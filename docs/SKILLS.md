# Skills da linguaggio naturale

L'utente descrive in NL cosa deve fare una skill; l'LLM produce `name`,
`description` e `parameters` (JSON Schema). La skill è salvata su MySQL e
trattata come **tool custom** nel REGISTRY degli agenti.

## Implementazione (`skills/generator.py`)
- Prompt di sistema che impone risposte in **JSON puro**.
- Estrazione robusta del primo blocco `{...}` (regex + `json.loads`).
- Fallback sicuro se il modello non restituisce JSON valido.

## API
- `POST /skills/generate` — `{ description, provider }` → skill salvata.
- `GET /skills` — elenco.
- `DELETE /skills/{id}`.

## Note
Le skill sono "simulated" in MVP (`tools/custom.py::run_custom_tool`): validano
gli argomenti contro lo schema (se `schema_strict`) e restituiscono un echo
strutturato. Per eseguire codice reale si integra con la Sandbox.

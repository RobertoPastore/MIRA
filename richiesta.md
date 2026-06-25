creatore di "agents" (collegamento con più agents).

funzionalità: 

- selezione del modello tramite: API o locale;
- possibilità di impostare: temperatura, max token in output, effort del modello (qualora presente);
- possibilità di aggiungere funzionalità in piattaforma già presenti: creazione di immagine (se il modello lo supporta), ricerca web (se il modello lo supporta)
- funzioni personalizzate:
    - Nome, descrizione, obbligo di seguire lo schema (a scelta dell'utente), parametri (JSON).
- formato: testo, immagine, md, pptx, docx.
- istruzioni: configurazione del comportamento dell'utente.

sistema RAG: qualora l'utente carica all'interno di un RAG creabile in piattaforma, la sua documentazione l'agent o gli agents possono attingere alla documentazione.

Sandbox:
Sandbox di test per l'agent o per gli agents.

Connettori: possibilità di aggiungere MCP personalizzati.

Skills: possibilità di creare Skills da linguaggio naturale.

all'interno di questa cartella trovi un notebook con la struttura, OBBLIGATORIA, da seguire per la creazione di parte del progetto.
Commenta tutto il progetto e crea diversa documentazione che spieghi come quella struttura sia stata implementata in quali parti del codice.
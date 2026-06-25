"""Knowledge Base di default (cella 2 del notebook).

`DOCS` è la piccola KB aziendale usata come esempio nel notebook. In piattaforma
l'utente può creare RAG personalizzati caricando i propri documenti, ma
manteniamo questa lista come default riproducibile.
"""
from __future__ import annotations

# DOCS rappresenta una piccola Knowledge Base aziendale.
# Ogni stringa simula un documento, una policy o una procedura.
# In produzione questi testi deriverebbero da PDF, pagine web, manuali o DB.
DOCS = [
    "Policy rimborsi: rimborso entro 14 giorni se ordine non consegnato e non in transito.",
    "Runbook spedizioni: ordine shipped = tracking emesso; pending = in preparazione.",
    "SLA supporto: ticket high entro 4h, medium entro 24h, low entro 72h.",
    "Escalation: se un ordine resta pending oltre 72h aprire ticket high al magazzino.",
    "Privacy: non includere dati personali del cliente nei ticket, solo l ID ordine.",
    "Resi: il reso è accettato entro 30 giorni con prodotto integro e prova di acquisto.",
]

# Documenti tecnici per l'esercizio di routing (cella 10): search_code.
CODE_DOCS = [
    "Comando Linux per vedere i processi: ps aux",
    "Comando Docker per elencare i container: docker ps",
    "Comando Git per vedere lo stato del repository: git status",
]

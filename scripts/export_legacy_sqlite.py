#!/usr/bin/env python3
"""One-off, read-only SQLite export. Contains account data; keep the output private."""
import json
import os
import sqlite3
import sys
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit("Uso: python3 scripts/export_legacy_sqlite.py BACKUP.sqlite3 SAIDA.json")

source = Path(sys.argv[1]).resolve()
destination = Path(sys.argv[2]).resolve()
if not source.is_file():
    raise SystemExit("Arquivo SQLite de origem não encontrado.")
if source == destination:
    raise SystemExit("Origem e destino devem ser arquivos diferentes.")

connection = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
connection.row_factory = sqlite3.Row
tables = [row[0] for row in connection.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by name")]
payload = {name: [dict(row) for row in connection.execute(f'select * from "{name}"')] for name in tables if name != "sessions"}
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
os.chmod(destination, 0o600)
print("Exportação concluída. Sessões ativas foram omitidas; os usuários precisarão entrar novamente.")
print(f"Tabelas exportadas: {len(payload)}. Arquivo sensível: {destination}")

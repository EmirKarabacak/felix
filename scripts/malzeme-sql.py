"""Writes supabase/migrations/0013_malzeme_listesi.sql from Emir's approved material list.

    python3 -I scripts/malzeme-sql.py "<path to Aquafelix malzeme listesi (taslak 2).xlsx>" > supabase/migrations/0013_malzeme_listesi.sql

Rows marked H in "Kalsın mı?" are left out. Safe to run more than once: rows
already there (same kod) are not touched, so later edits in Felix stay.
"""
import sys
from openpyxl import load_workbook

def q(v):
    if v is None or str(v).strip() == "":
        return "null"
    return "'" + str(v).strip().replace("'", "''") + "'"

def arr(v):
    if not v:
        return "'{}'"
    items = [s.strip().replace('"', '\\"') for s in str(v).split(",") if s.strip()]
    return "'{" + ",".join('"' + s.replace("'", "''") + '"' for s in items) + "}'"

wb = load_workbook(sys.argv[1], read_only=True)
out = ["-- The approved material lists for \"Malzeme eksik\" and \"Sarf malzeme eksik\" (0012).",
       "-- Made by scripts/malzeme-sql.py from Emir's file. Safe to run more than once;",
       "-- a row already there (same kod) is left as it is. Nothing is removed.",
       ""]
count = {}
for sheet, liste in (("Malzemeler", "malzeme"), ("Sarf malzemeler", "sarf")):
    ws = wb[sheet]
    rows = list(ws.iter_rows(min_row=2, values_only=True))
    vals = []
    for r in rows:
        kod, kat, alt, ad, teknik, kal, birim, _sis, keep = r[:9]
        if not ad or (keep and str(keep).strip().upper() == "H"):
            continue
        vals.append(f"  ('{liste}', {q(kod)}, {q(ad)}, {q(kat)}, {q(alt)}, {q(teknik)}, {arr(kal)}, {q(birim or 'adet')})")
    count[liste] = len(vals)
    for i in range(0, len(vals), 500):
        out.append("insert into public.malzemeler (liste, kod, ad, kategori, alt_grup, teknik, kaliteler, birim) values")
        out.append(",\n".join(vals[i:i + 500]))
        out.append("on conflict (kod) do nothing;")
        out.append("")
print("\n".join(out))
print(f"-- {count.get('malzeme', 0)} malzeme, {count.get('sarf', 0)} sarf", file=sys.stderr)

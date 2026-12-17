# DSÖ 2007 VKİ-yaş referansı (5–19 yaş) → src/core/who-bmi-lms.ts
# Kaynak: https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators/bmi-for-age
# Girdi: data-raw/who/bmi-boys-z.xlsx, bmi-girls-z.xlsx (Month, L, M, S, ... sütunları). Yalnızca standart kütüphane.
import re, sys, zipfile, xml.etree.ElementTree as ET
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

def rows(path):
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
    sheet = sorted(n for n in z.namelist() if n.startswith("xl/worksheets/sheet"))[0]
    for r in ET.fromstring(z.read(sheet)).iter("{%s}row" % NS["m"]):
        out = {}
        for c in r.findall("m:c", NS):
            col = re.match(r"[A-Z]+", c.get("r")).group()
            v = c.find("m:v", NS)
            if v is None: continue
            out[col] = shared[int(v.text)] if c.get("t") == "s" else v.text
        yield out

def lms(path):
    it = rows(path)
    head = next(it)
    idx = {str(v).strip().lower(): k for k, v in head.items()}
    m, l, mm, s = idx["month"], idx["l"], idx["m"], idx["s"]
    data = []
    for r in it:
        if m not in r: continue
        data.append((int(float(r[m])), float(r[l]), float(r[mm]), float(r[s])))
    data.sort()
    assert data[0][0] == 61 and data[-1][0] == 228 and len(data) == 168, (data[0], data[-1], len(data))
    return data

out = ["// Otomatik üretildi: scripts/data/build-who.py. DSÖ 2007 VKİ-yaş referansı, 61–228 ay.",
       "// Her satır: [L, M, S]; dizin = ay − 61.", "export const WHO_BMI_FIRST_MONTH = 61;", "export const WHO_BMI_LAST_MONTH = 228;"]
for sex, f in (("male", "boys"), ("female", "girls")):
    d = lms(f"data-raw/who/bmi-{f}-z.xlsx")
    out.append(f"export const WHO_BMI_{sex.upper()}: readonly [number, number, number][] = [")
    out += [f"  [{l}, {mm}, {s}]," for _, l, mm, s in d]
    out.append("];")
open("src/core/who-bmi-lms.ts", "w", encoding="utf-8").write("\n".join(out) + "\n")
print("yazıldı", len(d), "ay x 2 cinsiyet")

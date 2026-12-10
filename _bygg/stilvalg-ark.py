#!/usr/bin/env python3
# Samlebilder til stilvalget (jobb 1548): python3 _bygg/stilvalg-ark.py <bildemappe> <utmappe>
# Ett samlebilde per forslag (PC til venstre, telefon til høyre) og ett av dagens side. Radene lagres også hver for seg i <utmappe>/rader/.
import sys, os
from PIL import Image, ImageDraw, ImageFont
inn, ut = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(ut, 'rader'), exist_ok=True)
def skrift(st, fet=False):
    for f, i in (('/System/Library/Fonts/Helvetica.ttc', 1 if fet else 0), ('/System/Library/Fonts/Supplemental/Arial.ttf', 0)):
        try: return ImageFont.truetype(f, st, index=i)
        except Exception: pass
    return ImageFont.load_default()
NAVN = {
 '0': ('Dagens side', 'Til sammenligning: slik siden er i dag (Big Shoulders i versaler, skrivemaskinskrift, nummer i margen, mørkt bånd).'),
 '1': ('Forslag 1 · Som produktet', 'Nettsiden i verktøyets egen drakt: Inter, svart topplinje, blågrå flate, hvite paneler, blå knapper. Kalenderen er som i verktøyet i dag.'),
 '2': ('Forslag 2 · Nøkternt', 'Én grotesk (Schibsted Grotesk), svart på hvitt, gult som eneste farge, ekte skjermbilde øverst. I kalenderen sier fargen status, ikke person.'),
 '3': ('Forslag 3 · Fagmannens brev', 'Overskrifter i bokskrift (Source Serif), hvitt ark, grangrønt som eneste farge. Kalenderen nesten uten farge: det som pågår er mørkt.'),
}
RADER = [
 ('Forsiden, øverst (lys) – telefon lys og mørk', '1-forside-topp-1440-lys', ['1-forside-topp-390-lys', '1-forside-topp-390-mork']),
 ('Forsiden, øverst (mørk) – telefon: «Dette kan vi tilby» og «Slik går det til»', '1-forside-topp-1440-mork', ['2-forside-tilbud-390-lys', '6-forside-slik-390-lys']),
 ('Forsiden med den kompakte simulatoren', '3b-forside-simulator-skjerm-1440-lys', ['3-forside-simulator-390-lys', '3b-forside-simulator-skjerm-390-lys']),
 ('/prov/: kalenderen på kontoret og på telefonen', '4b-prov-kalender-1440-lys', ['4c-prov-kalender-kontor-390-lys', '4b-prov-kalender-telefon-390-lys']),
 ('/prov/: en jobb åpnet – telefon: jobben, og Elektrikerhjelpen-delen på forsiden', '5-prov-jobb-1440-lys', ['5-prov-jobb-390-lys', '7-forside-eh-390-lys']),
]
PCB, TB, M, G = 1300, 375, 40, 24
H = round(900 * PCB / 1440)                      # PC-bildets høyde; telefonbildene skaleres til samme høyde
TB = round(390 * H / 844)
B = M + PCB + G + TB + G + TB + M
def last(stil, navn, b, h):
    return Image.open(os.path.join(inn, f's{stil}-{navn}.png')).convert('RGB').resize((b, h), Image.LANCZOS)
for stil, (tittel, ide) in NAVN.items():
    rader = []
    for tekst, pc, tlf in RADER:
        r = Image.new('RGB', (B, H + 62), '#d9d9d6'); d = ImageDraw.Draw(r)
        d.text((M, 20), tekst, font=skrift(24, True), fill='#222')
        x = M
        for navn, b in [(pc, PCB)] + [(t, TB) for t in tlf]:
            r.paste(last(stil, navn, b, H), (x, 56)); d.rectangle((x - 1, 55, x + b, 56 + H), outline='#9a9a96'); x += b + G
        rader.append(r)
    hode = Image.new('RGB', (B, 150), '#d9d9d6'); d = ImageDraw.Draw(hode)
    d.text((M, 34), tittel, font=skrift(54, True), fill='#111'); d.text((M, 104), ide, font=skrift(24), fill='#333')
    ark = Image.new('RGB', (B, 150 + sum(r.height + 14 for r in rader) + M), '#d9d9d6'); ark.paste(hode, (0, 0)); y = 150
    for i, r in enumerate(rader):
        ark.paste(r, (0, y)); y += r.height + 14
        r.save(os.path.join(ut, 'rader', f'{"dagens" if stil == "0" else "forslag-" + stil}-rad{i + 1}.jpg'), quality=86)
    fil = os.path.join(ut, ('0-dagens-side' if stil == '0' else f'forslag-{stil}') + '.png'); ark.save(fil, optimize=True); print(fil, ark.size)

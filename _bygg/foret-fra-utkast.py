#!/usr/bin/env python3
"""Lager Føret-sidene ordrett fra de godkjente utkastene (jobb 2373).
   python3 _bygg/foret-fra-utkast.py <mappe med utkastene> "22. desember 2026"   og så: node _bygg/bygg.mjs"""
import html, pathlib, re, sys
KILDE, DATO = pathlib.Path(sys.argv[1]), sys.argv[2]
ROT = pathlib.Path(__file__).resolve().parent.parent
def lenk(s):
    s = html.escape(s, quote=False)
    s = s.replace('support@ihlerdigital.no', '<a href="mailto:support@ihlerdigital.no">support@ihlerdigital.no</a>')
    s = s.replace('ihlerdigital.no/foret/personvern/', '<a href="/foret/personvern/">ihlerdigital.no/foret/personvern/</a>')
    return s.replace('reportaproblem.apple.com', '<a href="https://reportaproblem.apple.com">reportaproblem.apple.com</a>')
def les(navn):
    return (KILDE / navn).read_text().split('\n---\n', 1)[1].strip()
def lag(tekst, hode, under=None):
    ut = []
    for i, b in enumerate(re.split(r'\n\s*\n', tekst)):
        l = b.strip().split('\n')
        if i == 0: ut.append(f'<h1>{lenk(l[0])}</h1>'); l = l[1:]
        elif len(l) == 1 and under and l[0] == under: ut.append(f'<h2>{lenk(l[0])}</h2>'); l = []
        elif len(l) > 1 and '@' not in l[0] and ':' not in l[0]:
            ut.append(f'<{hode(l[0])}>{lenk(l[0])}</{hode(l[0])}>'); l = l[1:]
        liste = False
        for x in l:
            p = x.startswith('- ')
            if p != liste: ut.append('<ul>' if p else '</ul>'); liste = p
            ut.append(f'<li>{lenk(x[2:])}</li>' if p else f'<p>{lenk(x)}</p>')
        if liste: ut.append('</ul>')
    return '\n'.join(ut)
pv = les('PERSONVERN-UTKAST.md').replace('[dato for publisering]', DATO)
assert '[' not in pv and 'UTKAST' not in pv
f = ROT / 'foret/personvern/index.html'; f.parent.mkdir(parents=True, exist_ok=True)
f.write_text('<title>Føret – personvern – Ihler Digital</title>\n<meta name="description" content="Personvernerklæring for Føret.">\n<article>\n' + lag(pv, lambda t: 'h2') + '\n</article>\n')
st = les('STOTTESIDE-UTKAST.md')
(ROT / '_bygg/stotte/foret.html').write_text(lag(st, lambda t: 'h2' if t == 'Kontakt' else 'h3', 'Vanlige spørsmål') + '\n')

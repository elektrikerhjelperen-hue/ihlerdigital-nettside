// Sidemenyen (jobb 1166, prototypen 7.12): rekkefølge og skjulte punkter, «Tilpass menyen».
// Huskes per bruker i localStorage («ehk-meny:<bruker-id>») – bare id-ene til menypunktene, aldri kundedata.

export const PUNKTER = ['innboks', 'idag', 'kommende', 'kalender', 'tavle', 'skjemaer', 'materiell', 'avvik', 'ferdig', 'dokumenter', 'medlemmer', 'slettet'];
export const DELER = ['lister', 'kunder', 'montorer'];
export const NAVN = {
  innboks: 'Innboks', idag: 'I dag', kommende: 'Kommende', kalender: 'Kalender', tavle: 'Tavle', skjemaer: 'Skjemaer', materiell: 'Materiallister', avvik: 'Avvik', ferdig: 'Ferdig',
  dokumenter: 'Dokumenter', medlemmer: 'Montører', slettet: 'Slettet (angre)', lister: 'LISTER', kunder: 'KUNDER', montorer: 'MONTØRER',
};

/** Ordner en lagret rekkefølge: ukjente id-er tas bort, nye (som ikke var med) legges til der de står i standarden. */
export function ordne(lagret, standard) {
  const ut = (Array.isArray(lagret) ? lagret : []).filter((x, i, a) => standard.includes(x) && a.indexOf(x) === i);
  standard.forEach((x, i) => {
    if (ut.includes(x)) return;
    // Sett inn etter nærmeste forgjenger fra standarden som allerede står i lista.
    let pos = 0;
    for (let j = i - 1; j >= 0; j--) { const p = ut.indexOf(standard[j]); if (p >= 0) { pos = p + 1; break; } }
    ut.splice(pos, 0, x);
  });
  return ut;
}

export function tomtOppsett() { return { punkter: [...PUNKTER], deler: [...DELER], skjult: [] }; }

export function rensOppsett(o) {
  const skjult = (Array.isArray(o?.skjult) ? o.skjult : []).filter((x) => PUNKTER.includes(x) || DELER.includes(x));
  return { punkter: ordne(o?.punkter, PUNKTER), deler: ordne(o?.deler, DELER), skjult: [...new Set(skjult)] };
}

/** Flytter `id` ett steg (`retning` -1/+1) eller til plassen til `mal` (dra og slipp). Returnerer ny liste. */
export function flytt(liste, id, { retning = 0, mal = null } = {}) {
  const ut = [...liste];
  const i = ut.indexOf(id);
  if (i < 0) return ut;
  if (mal) {
    const j = ut.indexOf(mal);
    if (j < 0 || j === i) return ut;
    ut.splice(i, 1);
    ut.splice(j, 0, id);
    return ut;
  }
  const j = i + retning;
  if (j < 0 || j >= ut.length) return ut;
  [ut[i], ut[j]] = [ut[j], ut[i]];
  return ut;
}

const nokkel = (bruker) => `ehk-meny:${bruker ?? 'ukjent'}`;

export function lesOppsett(bruker) {
  try { return rensOppsett(JSON.parse(localStorage.getItem(nokkel(bruker)) || 'null')); } catch { return tomtOppsett(); }
}

export function lagreOppsett(bruker, o) {
  try { localStorage.setItem(nokkel(bruker), JSON.stringify(rensOppsett(o))); } catch { /* privat modus: bare i minnet */ }
}

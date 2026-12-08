// Firmaets avtaletyper (G2): kommer fra serveren (firmaoppsettet i mitt_oppsett), ikke fra koden.
// TYPER og TYPE_REKKE er de samme objektene hele tiden (fylles på nytt med settTyper), så alle moduler ser samme typer.
//   TYPER[nøkkel] = { navn, min (vanlig lengde), ikon, farge, sjekkliste ('sluttkontroll' | 'befaring' | null), standard, skjult }

export const TYPER = {};
export const TYPE_REKKE = []; // synlige typer i firmaets rekkefølge (skjulte er med i TYPER, så gamle avtaler vises)

/** liste = [{ nokkel, navn, varighet_min, ikon, farge, sjekkliste, standard, skjult }] fra serveren. */
export function settTyper(liste = []) {
  for (const k of Object.keys(TYPER)) delete TYPER[k];
  TYPE_REKKE.length = 0;
  for (const t of liste) {
    if (!t?.nokkel) continue;
    TYPER[t.nokkel] = Object.freeze({
      navn: t.navn ?? t.nokkel, min: t.varighet_min ?? t.min ?? 60, ikon: t.ikon ?? 'kalender', farge: t.farge ?? '#676767',
      sjekkliste: t.sjekkliste ?? null, standard: !!t.standard, skjult: !!t.skjult,
    });
    if (!t.skjult) TYPE_REKKE.push(t.nokkel);
  }
}

/** Typen nye avtaler får: den som er merket standard, ellers den første. */
export const standardType = () => TYPE_REKKE.find((t) => TYPER[t].standard) ?? TYPE_REKKE[0] ?? null;
/** Typen for arbeid med sluttkontroll (f.eks. fra et godtatt tilbud), ellers standardtypen. */
export const arbeidsType = () => TYPE_REKKE.find((t) => TYPER[t].sjekkliste === 'sluttkontroll') ?? standardType();
/** Krever «Ferdig» sluttkontroll for denne typen? (egenskap på typen, ikke navnet) */
export const kreverSluttkontroll = (t) => TYPER[t]?.sjekkliste === 'sluttkontroll';
/** Ikonet for typen (ui.js har ikonene). */
export const typeIkon = (t) => TYPER[t]?.ikon ?? 'kalender';
/** Navnet, også for en type som ikke finnes lenger. */
export const typeNavn = (t) => TYPER[t]?.navn ?? t ?? '';

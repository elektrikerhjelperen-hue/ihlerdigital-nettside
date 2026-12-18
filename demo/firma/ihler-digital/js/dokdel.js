// «Del med kunden» på en ferdig sluttkontroll (jobb 2022, delen «dokumentasjon»): kontoret krysser av bilder fra jobben, bekrefter og
// får lenka d.html#nøkkel å kopiere eller dele. Lenka kan få nytt bildevalg, ny nøkkel eller trekkes tilbake. Serveren sender ingenting.
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { hentDokLenke, delDokumentasjon, trekkDokumentasjon, hentFotoer, kanSe } from './data.js';
import { bildeUrl } from './bilder.js';
import { dokLenke, vekslBilde, MAKS_BILDER } from './dokumentlogikk.js';
import { datoKort, klokke } from './tid.js';

const serBilderFor = () => kanSe('bilder');
const like = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export async function delMedKunden(liste, a) {
  const d = $('dialog-dok') ?? document.body.appendChild(el('dialog', { id: 'dialog-dok', klasse: 'dialog' }));
  let { lenke } = await hentDokLenke(liste.id);
  const fotoer = serBilderFor() ? (await hentFotoer({ avtale: a.id }).catch(() => []))
    .filter((f) => !f.skjult_tid && (!f.skjema_id || f.skjema_id === liste.id))
    .sort((x, y) => String(x.opprettet).localeCompare(String(y.opprettet))) : [];
  const finnes = (id) => fotoer.some((f) => f.id === id);
  // Uten bilder-tilgang ser rollen ikke bildene: valget sendes da urørt videre (ellers ville «Lag ny lenke» tømt det).
  const serBilder = kanSe('bilder');
  let valgt = serBilder ? (lenke?.bilder ?? []).filter(finnes) : [...(lenke?.bilder ?? [])];
  const kanDele = typeof navigator.share === 'function';

  const gjor = (knapp, fn) => async () => {
    knapp.disabled = true;
    try { await fn(); } catch (e) { melding(feiltekst(e), { feil: true }); } finally { knapp.disabled = false; }
  };

  let oppdater = () => {};
  const tegn = () => {
    const teller = el('p', { klasse: 'muted liten', id: 'dok-teller', tekst: `${valgt.length} av høyst ${MAKS_BILDER} bilder valgt` });
    const velg = fotoer.length ? el('div', { klasse: 'dok-velg', id: 'dok-velg' }, ...fotoer.map((f, i) => {
      const img = el('img', { alt: f.tekst || `Bilde ${i + 1}`, loading: 'lazy', decoding: 'async' });
      bildeUrl(f.sti).then((u) => { img.src = u; }).catch(() => {});
      const boks = el('input', { type: 'checkbox', 'data-foto': f.id, checked: valgt.includes(f.id) || undefined });
      boks.addEventListener('change', () => {
        const r = vekslBilde(valgt, f.id, boks.checked);
        valgt = r.valgt;
        if (r.fullt) { boks.checked = false; melding(`Høyst ${MAKS_BILDER} bilder.`); }
        oppdater(); // bare telleren og «Lagre»: dialogen tegnes ikke på nytt (rullingen står)
      });
      return el('label', {}, img, el('span', {}, boks, f.tekst || `Bilde ${i + 1}`));
    })) : el('p', { klasse: 'muted', tekst: 'Ingen bilder på jobben. Kunden får sjekklisten uten bilder.' });

    const deler = [
      el('h2', { tekst: 'Del med kunden' }),
      el('p', { tekst: 'Kunden får en lenke til sluttkontrollen og bildene du krysser av, og kan laste alt ned som PDF.' }),
      velg, fotoer.length ? teller : '',
    ];
    if (lenke) {
      const adr = dokLenke(lenke.token);
      const felt = el('input', { type: 'text', readonly: true, klasse: 'dok-lenke', id: 'dok-lenke', value: adr, onfocus: (ev) => ev.target.select() });
      const lagre = el('button', { type: 'button', klasse: 'knapp gul', id: 'dok-lagre', tekst: 'Lagre bildevalget', hidden: like(valgt, serBilder ? lenke.bilder.filter(finnes) : lenke.bilder) || undefined });
      oppdater = () => { teller.textContent = `${valgt.length} av høyst ${MAKS_BILDER} bilder valgt`; lagre.hidden = like(valgt, serBilder ? lenke.bilder.filter(finnes) : lenke.bilder); };
      lagre.onclick = gjor(lagre, async () => { lenke = await delDokumentasjon(liste.id, valgt); valgt = serBilder ? lenke.bilder.filter(finnes) : [...lenke.bilder]; melding('Bildevalget er lagret. Kunden ser det på samme lenke.'); tegn(); });
      const kopier = el('button', { type: 'button', klasse: 'knapp lys', id: 'dok-kopier', tekst: 'Kopier lenken' });
      kopier.onclick = async () => {
        let ok = false;
        try { await navigator.clipboard.writeText(adr); ok = true; } catch { felt.select(); try { ok = document.execCommand?.('copy') === true; } catch { ok = false; } }
        melding(ok ? 'Lenken er kopiert.' : 'Fikk ikke kopiert. Lenken er markert – kopier den selv.', { feil: !ok });
      };
      const del = kanDele ? el('button', { type: 'button', klasse: 'knapp lys', id: 'dok-del', tekst: 'Del',
        onclick: async () => { try { await navigator.share({ text: `Dokumentasjon fra jobben: ${adr}` }); } catch (e) { if (e?.name !== 'AbortError') melding('Kunne ikke dele lenken.', { feil: true }); } } }) : '';
      const ny = el('button', { type: 'button', klasse: 'knapp lys', id: 'dok-ny', tekst: 'Lag ny lenke' });
      ny.onclick = gjor(ny, async () => {
        if (!(await bekreft('Lag ny lenke?', 'Den gamle lenka slutter å virke med en gang. Kunden må få den nye.', 'Lag ny lenke'))) return;
        lenke = await delDokumentasjon(liste.id, valgt, true); tegn();
      });
      const trekk = el('button', { type: 'button', klasse: 'knapp lys fare', id: 'dok-trekk', tekst: 'Trekk tilbake' });
      trekk.onclick = gjor(trekk, async () => {
        if (!(await bekreft('Trekke tilbake lenka?', 'Kunden ser da bare at dokumentasjonen ikke er tilgjengelig. Du kan dele på nytt senere.', 'Trekk tilbake', 'Avbryt', { fare: true }))) return;
        await trekkDokumentasjon(liste.id); lenke = null; melding('Lenka er trukket tilbake.'); tegn();
      });
      deler.push(
        el('label', { for: 'dok-lenke', tekst: 'Lenka til kunden' }), felt,
        el('p', { klasse: 'muted liten dok-status', id: 'dok-apnet', tekst: lenke.apnet_tid ? `Åpnet første gang ${datoKort(new Date(lenke.apnet_tid))} ${klokke(new Date(lenke.apnet_tid))}.` : 'Kunden har ikke åpnet lenka ennå.' }),
        el('div', { klasse: 'knapper' }, lagre, kopier, del),
        el('div', { klasse: 'knapper' }, ny, trekk));
    } else {
      oppdater = () => { teller.textContent = `${valgt.length} av høyst ${MAKS_BILDER} bilder valgt`; };
      const lag = el('button', { type: 'button', klasse: 'knapp gul hoved', id: 'dok-lag', tekst: 'Lag lenke' });
      lag.onclick = gjor(lag, async () => {
        const n = valgt.length;
        if (!(await bekreft('Del med kunden?', `Den som har lenka, ser kundens navn og adresse, sjekklisten og ${n === 0 ? 'ingen bilder' : n === 1 ? 'bildet du har valgt' : `de ${n} bildene du har valgt`}. Du kan trekke lenka tilbake når som helst.`, 'Lag lenke'))) return;
        lenke = await delDokumentasjon(liste.id, valgt); tegn();
      });
      deler.push(el('div', { klasse: 'knapper' }, lag));
    }
    deler.push(el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', id: 'dok-lukk', tekst: 'Lukk', onclick: () => d.close() })));
    d.replaceChildren(el('div', { klasse: 'innhold' }, ...deler));
  };
  tegn();
  d.showModal();
}

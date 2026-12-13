// Fagside uke 1 (jobb 1667, 13.12.2026). Søkeord: «soner bad elektriker», «våtromssoner», «sone 1 sone 2 bad».
// Kilder: REGELBOK-PRAKSIS.md punkt 2 (avklart med Kristian 30.11.2026) og egne notater fra NEK 400:2026 del 7-701.
export default {
  sti: 'elektrikerhjelpen/vatromssoner',
  app: 'elektrikerhjelpen',
  kort: 'Soner på bad',
  tittel: 'Soner på bad og våtrom (NEK 400:2026) – Elektrikerhjelpen',
  beskrivelse: 'Sone 0, 1 og 2 ved dusj og badekar etter NEK 400:2026: mål, hva som avgrenser sonene, kapslingsgrad og jordfeilvern. Skrevet for elektrikere.',
  h1: 'Soner på bad og våtrom',
  oppdatert: '2026-12-13',
  ingress: 'Hvor sone 0, 1 og 2 går ved dusj og badekar etter NEK 400:2026, og hva det betyr for utstyret du monterer. Punktnumrene viser hvor i normen du finner det.',
  kropp: `
<h2>Hvilket område det gjelder</h2>
<p>Reglene for bad gjelder rommet rundt dusjen eller badekaret opp til 3 meter over ferdig gulv og inntil 4 meter vannrett fra det faste vannuttaket. Det tas også med 6 cm ned i gulvet og inn i veggene og taket som avgrenser området. (NEK 400:2026 701.1 og 701.3.5.101)</p>

<h2>Dusj</h2>
<h3>Sone 0</h3>
<p>De nederste 10 cm, målt fra det laveste punktet i dusjområdet. Det gjelder også når det står et dusjkar der. (701.3.5.102 b)</p>
<h3>Sone 1</h3>
<p>Fra toppen av sone 0 og opp til 2,25 m over gulvet. Sitter dusjhodet eller et annet fast uttak høyere, går sonen opp dit. Vannrett går sonen 1,2 m ut fra midten av det faste vannuttaket. Har du hånddusj med slange, måler du fra der slangen sitter fast i veggen. (701.3.5.102 b)</p>
<p>Et dusjkar endrer bare hvor sone 1 begynner nederst. Det gjør ikke sonen mindre til sidene.</p>
<h3>Ingen sone 2 ved dusj</h3>
<p>Etter 2026-utgaven har dusj ingen sone 2, heller ikke når det står et dusjkar der. Eldre utgaver og IEC-tegninger du har sett før, kan vise noe annet. (701.3.5.104 b)</p>

<h2>Badekar</h2>
<p>Sone 0 er innsiden av karet. Sone 1 går til ytterkanten av karet og opp til 2,25 m. Sone 2 er en stripe på 0,6 m utenfor sone 1. Står dusjen i sone 1 for badekaret, er det badekarets soner som gjelder. (701.3.5.101–104)</p>

<h2>Hva som avgrenser sonene</h2>
<ul>
<li>Faste skillevegger og dusjdører som er lukket når noen dusjer, stopper sonen.</li>
<li>Dusjforheng stopper den ikke.</li>
<li>Går skilleveggen ikke helt rundt, måler du som om du strekker en snor rundt enden av veggen. Det som ligger nærmere enn 1,2 m langs snora, er i sone 1.</li>
</ul>
<p>(701.3.5.102 b)</p>

<h2>Utstyr i sonene</h2>
<p><strong>Sone 0:</strong> bare fast montert og fast tilkoblet utstyr på SELV med høyst 12 V AC eller 30 V DC, og minst IPX7. (701.512.2.101.2)</p>
<p><strong>Sone 1:</strong> utstyr som produsenten sier er egnet for sone 1, eller SELV/PELV med høyst 25 V AC eller 60 V DC der strømforsyningen står utenfor sone 0 og 1. Alt utstyr i sone 1 skal ha minst IPX4. (701.512.2.101.3)</p>
<p><strong>Sone 2 (badekar):</strong> fast tilkoblet utstyr og installasjonsmateriell minst IPX4. Stikkontakter bare som SELV/PELV med strømforsyning utenfor sone 0 og 1. (701.512.2.101.4)</p>
<p>Står utstyret i flere soner, gjelder kravet for den strengeste. Der det spyles med vann, for eksempel i offentlige dusjanlegg, er kravet minst IPX5. (701.512.2.101.1)</p>

<h2>Jordfeilvern</h2>
<p>Alle kurser som forsyner utstyr i området, skal ha jordfeilvern med utløsestrøm på høyst 30 mA. Det samme gjelder kurser som bare går gjennom sone 1 eller 2. (701.411.3.3 og 415.1)</p>

<h2>Lys i taket</h2>
<p>Tak som er høyere enn 2,25 m, og høyere enn det øverste faste dusjhodet, ligger over sonene. Er taket lavere, står downlights i sone 1 og må ha minst IPX4 og være godkjent av produsenten for sone 1, eller gå på SELV med driveren utenfor sone 0 og 1. (701.512.2.101.3)</p>

<h2>Når du er usikker</h2>
<p>Tegn opp rommet med mål fra det faste vannuttaket før du bestemmer hvor bokser, lys og varmtvannsbereder skal stå. Er du i tvil om et produkt kan brukes i en sone, er det produsentens anvisning som avgjør. Teksten her er en hjelp til å finne fram i normen og erstatter ikke din egen vurdering og kontroll.</p>
`,
  appTittel: 'Sonene på telefonen',
  appTekst: 'Elektrikerhjelpen har oppslag for våtromssoner og IP-grader, og romkartet viser hvor du har satt stikk og lys i rommet. Oppslagene virker uten nett.',
};

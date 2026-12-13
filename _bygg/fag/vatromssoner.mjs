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
<h2>Kort fortalt</h2>
<ul>
<li>Dusj: sone&nbsp;0 er de nederste 10&nbsp;cm. Sone&nbsp;1 går opp til 2,25&nbsp;m og 1,2&nbsp;m ut fra det faste vannuttaket. Ingen sone&nbsp;2.</li>
<li>Badekar: sone&nbsp;0 er inni karet, sone&nbsp;1 til ytterkanten av karet, sone&nbsp;2 er 0,6&nbsp;m utenfor det.</li>
<li>Utstyr i sone&nbsp;1 og 2: minst IPX4. Sone&nbsp;0: minst IPX7 og SELV.</li>
<li>Jordfeilvern på høyst 30&nbsp;mA på alle kurser til området.</li>
</ul>

<h2>Hvilket område det gjelder</h2>
<p>Reglene for bad gjelder rommet rundt dusjen eller badekaret opp til 3 meter over ferdig gulv og inntil 4 meter vannrett fra det faste vannuttaket. Det tas også med 6 cm ned i gulvet og inn i veggene og taket som avgrenser området. (NEK 400:2026 701.1 og 701.3.5.101)</p>

<h2>Dusj</h2>
<h3>Sone 0</h3>
<p>De nederste 10&nbsp;cm, målt fra det laveste punktet i dusjområdet, og 1,2&nbsp;m vannrett ut fra midten av det faste vannuttaket. (701.3.5.102 b)</p>
<h3>Sone 1</h3>
<ul>
<li>Høyde: opp til 2,25&nbsp;m over gulvet. Sitter dusjhodet eller et annet fast uttak høyere, går sonen opp dit.</li>
<li>Vannrett: 1,2&nbsp;m ut fra midten av det faste vannuttaket.</li>
<li>Hånddusj med slange: mål fra der slangen sitter fast i veggen.</li>
<li>Dusjkar: sonen begynner nederst under karet. Karet gjør ikke sonen mindre til sidene.</li>
</ul>
<p>Sone&nbsp;0 regnes ikke som en del av sone&nbsp;1. (701.3.5.103)</p>
<h3>Ingen sone 2 ved dusj</h3>
<p>Etter 2026-utgaven har dusj ingen sone&nbsp;2, heller ikke når det står et dusjkar der. Eldre utgaver og IEC-tegninger du har sett før, kan vise noe annet. (701.3.5.104 b)</p>

<h2>Badekar</h2>
<p>Sone&nbsp;0 er innsiden av karet. Sone&nbsp;1 går fra gulvet under karet til ytterkanten av karet og opp til 2,25&nbsp;m. Sone&nbsp;2 er en stripe på 0,6&nbsp;m utenfor sone&nbsp;1, også den opp til 2,25&nbsp;m. (701.3.5.102 a, 103 og 104 a)</p>
<p>Står dusjen i sone&nbsp;1 for badekaret, er det badekarets soner som gjelder. (701.3.5.101)</p>

<h2>Hva som avgrenser sonene</h2>
<ul>
<li>Faste skillevegger og dusjdører som er lukket når noen dusjer, stopper sonen.</li>
<li>Dusjforheng stopper den ikke.</li>
<li>Går skilleveggen ikke helt rundt, måler du som om du strekker en snor rundt enden av veggen. Det som ligger nærmere enn 1,2&nbsp;m langs snora, er i sone&nbsp;1. (701.3.5.101–103)</li>
</ul>

<h2>Utstyr i sonene</h2>
<p><strong>Sone 0:</strong> bare fast montert og fast tilkoblet utstyr på SELV med høyst 12 V AC eller 30 V DC, og minst IPX7. (701.512.2.101.2)</p>
<p><strong>Sone 1:</strong> utstyr som produsenten sier er egnet for sone 1, eller SELV/PELV med høyst 25 V AC eller 60 V DC der strømforsyningen står utenfor sone 0 og 1. Alt utstyr i sone 1 skal ha minst IPX4. (701.512.2.101.3)</p>
<p><strong>Sone 2 (badekar):</strong> fast tilkoblet utstyr og installasjonsmateriell minst IPX4. Stikkontakter bare som SELV/PELV med høyst 25&nbsp;V AC eller 60&nbsp;V DC og strømforsyning utenfor sone&nbsp;0 og 1. (701.512.2.101.4)</p>
<p>Står utstyret i flere soner, gjelder kravet for den strengeste. Der det spyles med vann, for eksempel i offentlige dusjanlegg, er kravet minst IPX5. (701.512.2.101.1)</p>

<h2>Jordfeilvern</h2>
<p>Alle kurser som forsyner utstyr i området, skal ha jordfeilvern med utløsestrøm på høyst 30 mA. Det samme gjelder kurser som bare går gjennom sone 1 eller 2. (701.411.3.3 og 415.1)</p>

<h2>Lys i taket</h2>
<p>Sone&nbsp;1 slutter på 2,25&nbsp;m, eller ved dusjhodet hvis det sitter høyere (701.3.5.103). Downlights i et tak over den høyden står utenfor sonene, men kursen er fortsatt innenfor området, så jordfeilvernet gjelder. Er taket lavere, står lysene i sone&nbsp;1. Da må de ha minst IPX4 og være laget for sone&nbsp;1 etter produsentens anvisning, eller gå på SELV med driveren utenfor sone&nbsp;0 og 1. (701.512.2.101.3)</p>

<h2>Når du er usikker</h2>
<p>Tegn opp rommet med mål fra det faste vannuttaket før du bestemmer hvor bokser, lys og varmtvannsbereder skal stå. Er du i tvil om et produkt kan brukes i en sone, er det produsentens anvisning som avgjør. Teksten her er en hjelp til å finne fram i normen og erstatter ikke din egen vurdering og kontroll.</p>
`,
  appTittel: 'Sonene på telefonen',
  appTekst: 'Elektrikerhjelpen har oppslag for våtromssoner og IP-grader, og romkartet viser hvor du har satt stikk og lys i rommet.',
};

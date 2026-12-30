/** Układ zapisany do SAF i wczytany z powrotem daje te same siły. Siły jadą w tym samym pliku, więc sprawdzają się też ich znaki. */
import { policzUklad, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { silyUkladu, sprawdzSily, wczytajSaf, zapiszSaf } from '../src/index.ts';

const ILE = 100;
const RODZAJE = [{ przestrzen: false }, { przestrzen: true }, { przestrzen: false, kratownica: true }, { przestrzen: true, kratownica: true }];

/** Ścinania SAF nie zapisuje, więc bez niego. Podpora obrócona jest odmową, a nie cichym błędem, i ma osobny test. */
const bezObrotow = (u: Uklad): Uklad => ({ ...u, scinanie: false, wezly: u.wezly.map(({ podpora, ...w }) => ({ ...w, ...(podpora && { podpora: { wiezy: podpora.wiezy } }) })) });

describe('SAF tam i z powrotem', () => {
  for (const [nr, rodzaj] of RODZAJE.entries()) {
    it(`${ILE / RODZAJE.length} układów: ${rodzaj.przestrzen ? 'przestrzeń' : 'płaszczyzna'}, ${rodzaj.kratownica ? 'kratownica' : 'rama'}`, async () => {
      let [zrobione, porownane, najgorsza] = [0, 0, 0];
      for (let ziarno = 1 + 1000 * nr; zrobione < ILE / RODZAJE.length; ziarno++) {
        const u = bezObrotow(losowyUklad(ziarno, rodzaj));
        const wynik = policzUklad(u);
        if (!wynik.ok) continue;
        const sily = silyUkladu(wynik);
        const zapis = await zapiszSaf(u, sily);
        expect(zapis.ok, `ziarno ${ziarno}: ${JSON.stringify(zapis.uwagi)}`).toBe(true);
        if (!zapis.ok) return;
        const odczyt = await wczytajSaf(zapis.wartosc.bajty);
        expect(odczyt.ok, `ziarno ${ziarno}: ${JSON.stringify(odczyt.uwagi)}`).toBe(true);
        if (!odczyt.ok) return;
        const { uklad, sily: wczytane, czesci } = odczyt.wartosc;
        expect(wczytane.length, `ziarno ${ziarno}`).toBe(sily.length);
        const zgodnosc = sprawdzSily(uklad, wczytane, czesci);
        expect(zgodnosc, `ziarno ${ziarno}: wczytany układ nie stoi`).not.toBeNull();
        for (const z of zgodnosc!) {
          expect(z.odwrotnyZnak, `ziarno ${ziarno}, ${z.wielkosc}`).toBe(false);
          expect(z.roznica, `ziarno ${ziarno}, ${z.wielkosc}, ${JSON.stringify(z.gdzie)}`).toBeLessThan(1e-6);
          najgorsza = Math.max(najgorsza, z.roznica);
        }
        porownane += wczytane.length;
        zrobione++;
      }
      console.log(`${JSON.stringify(rodzaj)}: ${zrobione} układów, ${porownane} miejsc, największa różnica ${najgorsza.toExponential(1)}`);
    });
  }
});

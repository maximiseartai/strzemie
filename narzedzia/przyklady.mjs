// Zamienia pakiety/silnik/testy/dane/belki-przykladowe.json na dokumenty Projekt w pakiety/silnik/src/dane/przyklady.ts.
// Uruchom ponownie po każdej zmianie danych albo schematu:  npx tsx narzedzia/przyklady.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { nowyProjekt } from '../pakiety/silnik/src/domyslne.ts';
import { geometriaPrzekroju } from '../pakiety/silnik/src/przekroj/geometria.ts';
import { zProjekt } from '../pakiety/silnik/src/schemat.ts';

const zrodlo = JSON.parse(readFileSync('pakiety/silnik/testy/dane/belki-przykladowe.json', 'utf8')).przyklady;
const m = (mm) => Math.round(mm) / 1000;

// Uwagi w danych badawczych są dla autorów. Użytkownik dostaje tylko to, co zmienia jego decyzję.
const UWAGI = {
  B2: ['Nad otworem nie może być innych otworów ani sił skupionych.'],
  B3: ['Gdy płyta balkonu przechodzi w strop, skręcanie belki jest dużo mniejsze.'],
  B5: ['Szerokość współpracującą płyty przyjęto jak dla przęsła środkowego, czyli mniejszą.'],
  B6: ['Naciski kół i siły w bok są założone. Wpisz wartości z karty suwnicy.', 'Program nie liczy zmęczenia.'],
  B8: ['Wytrzymałość betonu i stali istniejącej belki trzeba potwierdzić badaniem.', 'W starych belkach część prętów bywa odgięta przy podporach. Program tego nie liczy.'],
};

const przyklady = zrodlo.map((b) => {
  const L = m(b.dlugosc_mm);
  const podstawa = nowyProjekt();
  const projekt = {
    ...podstawa,
    nazwa: b.nazwa,
    belka: {
      dlugosc: L,
      podpory: b.podpory.map((p, i) => ({
        id: String.fromCharCode(65 + i), x: m(p.x_mm), rodzaj: p.typ === 'utwierdzenie' ? 'utwierdzenie' : 'przegubowa',
        blokujeSkrecanie: p.skret_zablokowany, szerokosc: p.szerokosc_mm, osiadanie: 0,
      })),
    },
    przekroj: b.przekroj.typ === 'teowy'
      ? { ksztalt: 'teowy', bw: b.przekroj.b_mm, h: b.przekroj.h_mm, bf: b.przekroj.beff_mm, hf: b.przekroj.hf_mm, polka: 'gora' }
      : { ksztalt: 'prostokat', b: b.przekroj.b_mm, h: b.przekroj.h_mm },
    materialy: { ...podstawa.materialy, beton: b.beton.klasa, stalPodluzna: b.stal_glowna.gatunek, stalStrzemion: b.stal_strzemion.gatunek },
    srodowisko: { ...podstawa.srodowisko, ekspozycja: b.klasa_ekspozycji.split(',').at(-1).trim() },
    zbrojenie: {
      otulina: b.otulina_mm,
      prety: Object.entries({ dol: b.zbrojenie.dolne, gora: b.zbrojenie.gorne, bok: b.zbrojenie.boczne ?? [] }).flatMap(([polozenie, grupy]) =>
        grupy.map((g, i) => ({
          id: `${polozenie}-${i + 1}`, polozenie, warstwa: g.warstwa ?? 1, liczba: g.n, srednica: g.fi_mm, odX: m(g.x1_mm), doX: m(g.x2_mm),
        }))),
      strzemiona: b.zbrojenie.strzemiona.map((s, i) => ({
        id: `s-${i + 1}`, odX: m(s.x1_mm), doX: m(s.x2_mm), srednica: s.fi_mm, ramiona: s.ramiona, rozstaw: s.rozstaw_mm,
      })),
      polki: null,
    },
    ciezarWlasny: true,
    obciazenia: b.przypadki_obciazen.filter((p) => p.id !== 'G0' && !p.nazwa.includes('sprawdzenie lokalne')).flatMap(obciazeniaPrzypadku),
  };
  // Dane liczą osobno żebro poniżej płyty, a program cały przekrój z półką. Różnicę odejmujemy od obciążenia płytą.
  const { A } = geometriaPrzekroju(projekt.przekroj);
  const nadmiar = (A / 1e6) * projekt.materialy.ciezar - b.przypadki_obciazen.find((p) => p.id === 'G0').obciazenia[0].q1_kN_m;
  if (nadmiar > 0.01) {
    const plyta = projekt.obciazenia.find((o) => o.dzialanie === 'G' && o.rodzaj === 'liniowe');
    plyta.q1 = plyta.q2 = Math.round((plyta.q1 - nadmiar) * 1000) / 1000;
  }
  if (b.przypadki_obciazen.some((p) => p.gamma_Q)) projekt.parametry.gammaQ = Math.max(...b.przypadki_obciazen.map((p) => p.gamma_Q ?? 0));
  return { id: b.id, opis: b.opis, pokazuje: b.pokazuje, uwagi: UWAGI[b.id] ?? [], projekt: zProjekt.parse(projekt) };
});

function obciazeniaPrzypadku(p) {
  const dzialanie = p.charakter === 'stałe' ? 'G' : p.kategoria;
  const wspolne = (i) => ({ id: `${p.id}-${i + 1}`, nazwa: p.nazwa[0].toUpperCase() + p.nazwa.slice(1), dzialanie });
  if (p.ruchome) {
    const { P_kN: P, rozstaw_mm: rozstaw, H_kN: H, ramie_H_mm: ramie } = p.ruchome;
    return [{ ...wspolne(0), rodzaj: 'pojazd', x: 0.5, przejazd: true, osie: [{ dx: 0, P }, { dx: m(rozstaw), P }], ...(H && { poziome: { H, ramie } }) }];
  }
  const skrecanie = p.obciazenia.filter((o) => o.typ === 'moment_skrecajacy_rozlozony');
  const uzyte = new Set();
  const wynik = p.obciazenia.filter((o) => !skrecanie.includes(o)).map((o, i) => {
    if (o.typ === 'sila_skupiona') return { ...wspolne(i), rodzaj: 'sila', x: m(o.x_mm), P: o.P_kN, mimosrod: 0 };
    if (o.typ !== 'rozlozone') throw new Error(`Nieznany typ obciążenia: ${o.typ}`);
    // Skręcanie z tego samego źródła i na tym samym odcinku to po prostu mimośród obciążenia.
    const t = skrecanie.find((s) => s.x1_mm === o.x1_mm && s.x2_mm === o.x2_mm && Math.abs(s.t1_kNm_m * o.q2_kN_m - s.t2_kNm_m * o.q1_kN_m) < 1e-9);
    if (t) uzyte.add(t);
    return {
      ...wspolne(i), rodzaj: 'liniowe', x1: m(o.x1_mm), x2: m(o.x2_mm), q1: o.q1_kN_m, q2: o.q2_kN_m,
      mimosrod: t ? Math.round((t.t1_kNm_m / o.q1_kN_m) * 1000) : 0,
    };
  });
  if (uzyte.size !== skrecanie.length) throw new Error(`${p.nazwa}: skręcanie bez pasującego obciążenia pionowego`);
  return wynik;
}

writeFileSync('pakiety/silnik/src/dane/przyklady.ts', `/** Przykładowe belki. Plik tworzy narzedzia/przyklady.mjs z pakiety/silnik/testy/dane/belki-przykladowe.json, nie edytuj go ręcznie. */
import type { Projekt } from '../schemat.ts';

export interface Przyklad {
  id: string;
  opis: string;
  /** Czego uczy ten przykład. */
  pokazuje: string;
  uwagi: string[];
  projekt: Projekt;
}

export const PRZYKLADY: readonly Przyklad[] = ${JSON.stringify(przyklady, null, 2)};
`);
console.log(`Zapisano ${przyklady.length} przykładów.`);

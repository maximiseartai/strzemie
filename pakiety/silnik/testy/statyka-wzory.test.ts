/** Wszystkie przypadki z research/dane/schematy-wzory.json: wzory zamknięte i wartości z niezależnego MES oraz RK4. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type Obciazenie, type Projekt } from '../src/index.ts';
import { podpora } from './pomoc.ts';
import { przypadkiPodstawowe, rozwiazZeSztywnoscia } from '../src/statyka/belka.ts';

type ObciazenieWzoru =
  | { typ: 'rozlozone'; x1_mm: number; x2_mm: number; q1_kN_m: number; q2_kN_m: number }
  | { typ: 'sila_skupiona'; x_mm: number; P_kN: number }
  | { typ: 'moment_skupiony'; x_mm: number; M_kNm: number }
  | { typ: 'gradient_temperatury'; alfa_1_K: number; dT_dol_minus_gora_K: number; h_mm: number }
  | { typ: 'sila_podluzna'; N_kN: number; e_mm: number }
  | { typ: 'moment_skrecajacy'; x_mm: number; T_kNm: number }
  | { typ: 'moment_skrecajacy_rozlozony'; x1_mm: number; x2_mm: number; t1_kNm_m: number; t2_kNm_m: number };

interface Schemat {
  id: string;
  nazwa: string;
  dane_wejsciowe: {
    belka: { L_mm: number; EI_kNm2: number };
    podpory: { x_mm: number; typ: 'przegub' | 'utwierdzenie'; osiadanie_mm?: number; skret_zablokowany?: boolean }[];
    obciazenia: ObciazenieWzoru[];
  };
  oczekiwane: { wielkosc: string; wartosc: number; x_mm?: number }[];
  ekstrema_numeryczne?: Record<string, { x_mm: number }>;
  wartosci_w_punktach?: Record<'x_mm' | 'M_lewa_kNm' | 'M_prawa_kNm' | 'V_lewa_kN' | 'V_prawa_kN' | 'w_mm', number>[];
}

const wzory = JSON.parse(readFileSync(new URL('../../../research/dane/schematy-wzory.json', import.meta.url), 'utf8')) as {
  zginanie: Schemat[];
  skrecanie: Schemat[];
};

const m = (mm: number) => mm / 1000;

function projektSchematu({ dane_wejsciowe: d, oczekiwane, ekstrema_numeryczne = {}, wartosci_w_punktach = [] }: Schemat): Projekt {
  const L = m(d.belka.L_mm);
  const p = nowyProjekt();
  p.ciezarWlasny = false;
  p.belka = {
    dlugosc: L,
    podpory: d.podpory.map((s, i) => podpora(`P${i + 1}`, m(s.x_mm), s.typ === 'przegub' ? 'przegubowaNieprzesuwna' : 'utwierdzenie', {
      blokujeSkrecanie: s.skret_zablokowany ?? false, szerokosc: 0, osiadanie: s.osiadanie_mm ?? 0,
    })),
  };
  const dodaj = (o: Record<string, unknown>) => {
    const i = p.obciazenia.length;
    p.obciazenia.push({ id: `o${i}`, nazwa: `o${i}`, dzialanie: 'G', ...o } as Obciazenie);
  };
  p.obciazenia = [];
  for (const o of d.obciazenia) {
    switch (o.typ) {
      case 'rozlozone': dodaj({ rodzaj: 'liniowe', x1: m(o.x1_mm), x2: m(o.x2_mm), q1: o.q1_kN_m, q2: o.q2_kN_m, mimosrod: 0 }); break;
      case 'sila_skupiona': dodaj({ rodzaj: 'sila', x: m(o.x_mm), P: o.P_kN, mimosrod: 0 }); break;
      case 'moment_skupiony': dodaj({ rodzaj: 'moment', x: m(o.x_mm), M: o.M_kNm }); break;
      case 'gradient_temperatury':
        p.przekroj = { ksztalt: 'prostokat', b: 300, h: o.h_mm };
        dodaj({ rodzaj: 'temperatura', roznica: (-o.dT_dol_minus_gora_K * o.alfa_1_K) / 10e-6 });
        break;
      case 'sila_podluzna':
        // Siła na mimośrodzie pod osią to para momentów N·e na końcach belki.
        dodaj({ rodzaj: 'moment', x: 0, M: o.N_kN * m(o.e_mm) });
        dodaj({ rodzaj: 'moment', x: L, M: -o.N_kN * m(o.e_mm) });
        break;
      case 'moment_skrecajacy': dodaj({ rodzaj: 'skrecajacy', x: m(o.x_mm), T: o.T_kNm }); break;
      case 'moment_skrecajacy_rozlozony':
        dodaj({ rodzaj: 'skrecajace_liniowe', x1: m(o.x1_mm), x2: m(o.x2_mm), t1: o.t1_kNm_m, t2: o.t2_kNm_m });
        break;
      default: o satisfies never;
    }
  }
  // Zerowa siła wymusza stację dokładnie w miejscu odczytu.
  for (const { x_mm } of [...oczekiwane, ...Object.values(ekstrema_numeryczne), ...wartosci_w_punktach]) if (x_mm !== undefined) dodaj({ rodzaj: 'sila', x: m(x_mm), P: 0, mimosrod: 0 });
  return p;
}

function rozwiaz(s: Schemat) {
  const model = zbudujModel(projektSchematu(s));
  const przypadki = przypadkiPodstawowe(model);
  if (!przypadki.ok) throw new Error(przypadki.blad.opis);
  const wynik = rozwiazZeSztywnoscia(
    model,
    new Float64Array(przypadki.wartosc.length).fill(1),
    new Float64Array(model.x.length).fill(s.dane_wejsciowe.belka.EI_kNm2),
  );
  if (!wynik.ok) throw new Error(wynik.blad.opis);
  const { sily, ugiecie, reakcje } = wynik.wartosc;
  const stacja = (x_mm: number, strona: 'lewa' | 'prawa') => {
    const x = Math.round(x_mm * 1000) / 1e6;
    return strona === 'lewa' ? model.x.indexOf(x) : model.x.lastIndexOf(x);
  };
  return { wykresy: { M: sily.M, V: sily.V, T: sily.T, w: ugiecie }, reakcje, stacja, L: s.dane_wejsciowe.belka.L_mm };
}

/** Tolerancja zalecana w pliku, względem największej wartości na wykresie. */
const zgodne = (jest: number, ma: number, skala: number, opis: string) =>
  expect(Math.abs(jest - ma), `${opis}: ${jest} zamiast ${ma}`).toBeLessThan(1e-6 * Math.max(skala, 1));
const najwieksze = (t: Float64Array) => t.reduce((a, v) => Math.max(a, Math.abs(v)), 0);

describe.each([...wzory.zginanie, ...wzory.skrecanie])('$id $nazwa', (schemat) => {
  const { wykresy, reakcje, stacja, L } = rozwiaz(schemat);

  it('zgadza się z wzorami', () => {
    let sprawdzone = 0;
    for (const { wielkosc, wartosc, x_mm } of schemat.oczekiwane) {
      const reakcja = /^R(T?)(\d)$/.exec(wielkosc);
      const wykres = /^([MVTw])(?:_(max|min)|@(\w+))$/.exec(wielkosc);
      if (reakcja) {
        const r = reakcje[Number(reakcja[2]) - 1]!;
        zgodne(reakcja[1] ? r.T : r.R, wartosc, Math.abs(wartosc), wielkosc);
      } else if (wykres) {
        const t = wykresy[wykres[1] as keyof typeof wykresy];
        const ekstremum = wykres[2] === 'max' ? Math.max(...t) : Math.min(...t);
        if (wykres[2]) zgodne(ekstremum, wartosc, najwieksze(t), wielkosc);
        if (x_mm !== undefined) {
          const wartosci = (['lewa', 'prawa'] as const).map((strona) => t[stacja(x_mm, strona)]!);
          zgodne(wartosci.sort((a, b) => Math.abs(a - wartosc) - Math.abs(b - wartosc))[0]!, wartosc, najwieksze(t), `${wielkosc} w ${x_mm}`);
        }
      } else {
        // Kąta skręcenia solver nie zwraca, każda inna wielkość musi zostać sprawdzona.
        expect(wielkosc).toBe('fi_max');
        continue;
      }
      sprawdzone++;
    }
    expect(sprawdzone).toBeGreaterThan(1);
  });

  it.runIf(schemat.wartosci_w_punktach)('zgadza się w punktach po obu stronach skoków', () => {
    for (const p of schemat.wartosci_w_punktach!) {
      const [l, pr] = [stacja(p.x_mm, 'lewa'), stacja(p.x_mm, 'prawa')];
      // Plik podaje zero poza belką, a silnik wartości wewnętrzne na jej końcach.
      if (p.x_mm > 0) {
        zgodne(wykresy.M[l]!, p.M_lewa_kNm, najwieksze(wykresy.M), `M z lewej w ${p.x_mm}`);
        zgodne(wykresy.V[l]!, p.V_lewa_kN, najwieksze(wykresy.V), `V z lewej w ${p.x_mm}`);
      }
      if (p.x_mm < L) {
        zgodne(wykresy.M[pr]!, p.M_prawa_kNm, najwieksze(wykresy.M), `M z prawej w ${p.x_mm}`);
        zgodne(wykresy.V[pr]!, p.V_prawa_kN, najwieksze(wykresy.V), `V z prawej w ${p.x_mm}`);
      }
      zgodne(wykresy.w[l]!, p.w_mm, najwieksze(wykresy.w), `w w ${p.x_mm}`);
    }
  });
});

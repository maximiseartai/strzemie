/** Rama z projektu: dwie nawy i dwie kondygnacje, a na nich komplet schematów, od ciężaru po dwa kierunki wiatru. */
import { ciezarWarstwy, ID_CIEZARU_WLASNEGO, MATERIALY_WARSTW, type Przekroj, type Strop, type Warstwa } from '@strzemie/silnik';
import { zUklad, type ObciazenieUkladu, type ParametrUkladu, type Uklad } from '@strzemie/uklady';
import { pustyUklad } from './model.ts';

const pole = (klucz: string, nazwa: string, jednostka: string, min: number, max: number, krok: number, start: number): ParametrUkladu => ({ klucz, nazwa, jednostka, min, max, krok, start });
export const PARAMETRY_RAMY: readonly ParametrUkladu[] = [
  pole('lewa', 'Lewa nawa', 'm', 3, 15, 0.1, 7.2), pole('prawa', 'Prawa nawa', 'm', 3, 15, 0.1, 4.8), pole('wysokosc', 'Kondygnacja', 'm', 2.5, 8, 0.1, 3.6),
  pole('stale', 'Stałe', 'kN/m', 0, 100, 1, 24), pole('uzytkowe', 'Użytkowe', 'kN/m', 0, 100, 1, 15), pole('snieg', 'Śnieg', 'kN/m', 0, 30, 0.1, 4.8), pole('wiatr', 'Wiatr', 'kN/m', 0, 20, 0.1, 3.5),
];

const UTWIERDZENIE = { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'zablokowany', wokolY: 'zablokowany', wokolZ: 'zablokowany' } as const;
const prostokat = (id: string, b: number, h: number): Uklad['przekroje'][number] => ({ id, rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b, h } satisfies Przekroj });

const ROZSTAW_RAM_M = 6;

const warstwa = (nazwa: (typeof MATERIALY_WARSTW)[number]['nazwa'], grubosc: number): Warstwa => ({ ...MATERIALY_WARSTW.find((m) => m.nazwa === nazwa)!, grubosc });

const WARSTWY_STROPU: readonly Warstwa[] = [warstwa('Płytki', 10), warstwa('Jastrych', 50), warstwa('Styropian', 50)];

const WARSTWY_DACHU: readonly Warstwa[] = [warstwa('Papa', 10), warstwa('Wełna twarda', 200)];

function strop(id: string, nazwa: string, warstwy: readonly Warstwa[], naMetr: number, uzytkoweNaMetr: number): Strop | null {
  const plyta = naMetr / ROZSTAW_RAM_M - warstwy.reduce((s, w) => s + ciezarWarstwy(w), 0);

  return plyta < 0 ? null : {
    id, nazwa, warstwy: [...warstwy, { nazwa: 'Płyta kanałowa', g: plyta }], uzytkowanie: uzytkoweNaMetr > 0 ? 'B' : 'H', q: uzytkoweNaMetr / ROZSTAW_RAM_M, scianki: 0, rozklad: { rodzaj: 'pasmo', szerokosc: ROZSTAW_RAM_M },
  };
}

export function ramaProjektu({ lewa, prawa, wysokosc, stale, uzytkowe, snieg, wiatr }: Record<string, number>): Uklad {
  const [x, y] = [[0, lewa!, lewa! + prawa!], [0, wysokosc!, 2 * wysokosc!]];
  const w = (i: number, j: number) => `${i}/${j}`;
  const obciazenia: ObciazenieUkladu[] = [];
  const kladz = (przypadek: string, pret: string, L: number, q: number, reszta: object = {}) => obciazenia.push({ id: `q${obciazenia.length + 1}`, przypadek, rodzaj: 'liniowe', prety: [pret], x1: 0, x2: L, q1: q, q2: q, ...reszta });
  const wLewo = { pochylenie: -90 };
  const wPrawo = { pochylenie: 90 };
  for (const [i, L] of [[0, lewa!], [1, prawa!]] as const) {
    const [naStropie, dach] = [`strop${i}`, `dach${i}`];
    // Stropodach jest lżejszy od stropu.
    const staleDachu = Math.round(stale! * 7.5) / 10;
    const [podloga, pokrycie] = [strop('strop', 'Strop', WARSTWY_STROPU, stale!, uzytkowe!), strop('dach', 'Stropodach', WARSTWY_DACHU, staleDachu, 0)];
    kladz('stale', naStropie, L, stale!, podloga ? { zeStropu: { czesc: 'stale', strop: podloga } } : {});
    kladz('stale', dach, L, staleDachu, pokrycie ? { zeStropu: { czesc: 'stale', strop: pokrycie } } : {});
    kladz('uzytkowe', naStropie, L, uzytkowe!, podloga ? { zeStropu: { czesc: 'zmienne', strop: podloga } } : {});
    kladz('snieg1', dach, L, snieg!);
    kladz('snieg2', dach, L, i === 0 ? snieg! : snieg! / 2);
    kladz('snieg3', dach, L, i === 0 ? snieg! / 2 : snieg!);
    // Wiatr ssie dach, najmocniej po stronie, z której wieje.
    kladz('wiatr1', dach, L, (i === 0 ? 1 : 0.6) * wiatr!, { kat: 180 });
    kladz('wiatr2', dach, L, (i === 0 ? 0.6 : 1) * wiatr!, { kat: 180 });
  }
  for (const j of [0, 1]) {
    for (const [i, nawietrzny, zawietrzny] of [[0, 'wiatr1', 'wiatr2'], [2, 'wiatr2', 'wiatr1']] as const) {
      kladz(nawietrzny, `slup${i}/${j}`, wysokosc!, wiatr!, i === 0 ? wPrawo : wLewo);
      kladz(zawietrzny, `slup${i}/${j}`, wysokosc!, wiatr! / 2, i === 0 ? wLewo : wPrawo);
    }
  }
  return zUklad.parse({
    ...pustyUklad('Rama z projektu'),
    wezly: y.flatMap((v, j) => x.map((q, i) => ({ id: w(i, j), x: q, y: v, z: 0, ...(j === 0 && { podpora: { wiezy: UTWIERDZENIE } }) }))),
    materialy: [{ id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 }],
    przekroje: [prostokat('slup', 350, 450), prostokat('rygiel', 350, 600), prostokat('stropodach', 350, 500)],
    prety: [
      ...[0, 1].flatMap((j) => [0, 1, 2].map((i) => ({ id: `slup${i}/${j}`, od: w(i, j), do: w(i, j + 1), przekroj: 'slup', material: 'beton' }))),
      ...[0, 1].map((i) => ({ id: `strop${i}`, od: w(i, 1), do: w(i + 1, 1), przekroj: 'rygiel', material: 'beton' })), ...[0, 1].map((i) => ({ id: `dach${i}`, od: w(i, 2), do: w(i + 1, 2), przekroj: 'stropodach', material: 'beton' })),
    ],
    przypadki: [
      { id: ID_CIEZARU_WLASNEGO, nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true }, { id: 'stale', nazwa: 'Warstwy stropu i dachu', dzialanie: 'G' }, { id: 'uzytkowe', nazwa: 'Użytkowe', dzialanie: 'B' },
      { id: 'snieg1', nazwa: 'Śnieg równy', dzialanie: 'snieg', grupa: 'snieg' }, { id: 'snieg2', nazwa: 'Śnieg większy z lewej', dzialanie: 'snieg', grupa: 'snieg' }, { id: 'snieg3', nazwa: 'Śnieg większy z prawej', dzialanie: 'snieg', grupa: 'snieg' },
      { id: 'wiatr1', nazwa: 'Wiatr z lewej', dzialanie: 'wiatr', grupa: 'wiatr' }, { id: 'wiatr2', nazwa: 'Wiatr z prawej', dzialanie: 'wiatr', grupa: 'wiatr' },
    ],
    obciazenia, obwiednia: { przechyl: 'norma' },
  } satisfies Uklad);
}

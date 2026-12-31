/** Losowe ramy z przypadkami, jakie ma projekt ze studiów: ciężar, stałe, użytkowe na każdym ryglu, wykluczające się układy śniegu i wiatru. */
import { PARAMETRY_PL, type Parametry } from '@strzemie/silnik';
import { OGRANICZENIA, zUklad, type ObciazenieUkladu, type PrzypadekUkladu, type Uklad } from '../src/index.ts';
import { losowe, UTWIERDZENIE, PRZEGUB } from './pomoc.ts';

export function losowaRama(ziarno: number, obwiednia?: Uklad['obwiednia']): Uklad {
  const r = losowe(ziarno * 7919 + 3);
  const cm = (v: number) => Math.round(v * 100) / 100;
  const [nawy, pietra] = [r.z([1, 2]), r.z([1, 2])];
  const osie = [0];
  for (let i = 0; i < nawy; i++) osie.push(cm(osie[i]! + r.miedzy(4, 9)));
  const poziomy = [0];
  for (let j = 0; j < pietra; j++) poziomy.push(cm(poziomy[j]! + r.miedzy(3, 5)));
  const spadek = r.z([0, 0.3]);
  const id = (i: number, j: number) => `${'ABC'[i]}${j}`;
  const wezly = poziomy.flatMap((y, j) => osie.map((x, i) => ({ id: id(i, j), x, y: j === pietra && i > 0 ? cm(y + spadek) : y, z: 0, ...(j === 0 && { podpora: r.z([UTWIERDZENIE, PRZEGUB]) }) })));
  const slupy = poziomy.slice(1).flatMap((_, j) => osie.map((__, i) => ({ id: `Słup ${id(i, j + 1)}`, od: id(i, j), do: id(i, j + 1), przekroj: 'slup', material: 'beton' })));
  const rygle = poziomy.slice(1).flatMap((_, j) => osie.slice(1).map((__, i) => ({ id: `Rygiel ${id(i, j + 1)}`, od: id(i, j + 1), do: id(i + 1, j + 1), przekroj: 'rygiel', material: 'beton' })));
  const dlugosc = (p: { od: string; do: string }) => { const [a, b] = [p.od, p.do].map((q) => wezly.find((w) => w.id === q)!); return Math.hypot(b!.x - a!.x, b!.y - a!.y); };
  const przypadki: PrzypadekUkladu[] = [
    { id: 'STA1', nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true }, { id: 'STA2', nazwa: 'Stałe', dzialanie: 'G' }, { id: 'EKSP1', nazwa: 'Użytkowe', dzialanie: r.z(['B', 'E'] as const) },
    ...['SN1', 'SN2', 'SN3'].map((q) => ({ id: q, nazwa: q, dzialanie: 'snieg' as const, grupa: 'snieg' })), ...['WIATR1', 'WIATR2'].map((q) => ({ id: q, nazwa: q, dzialanie: 'wiatr' as const, grupa: 'wiatr' })),
  ];
  const obciazenia: ObciazenieUkladu[] = [];
  const rowne = (przypadek: string, p: { id: string; od: string; do: string }, q: number, reszta: object = {}) =>
    obciazenia.push({ id: `${przypadek} ${p.id}`, przypadek, rodzaj: 'liniowe', prety: [p.id], x1: 0, x2: dlugosc(p), q1: q, q2: q, ...reszta });
  const dach = rygle.filter((p) => p.id.endsWith(String(pietra)));
  for (const p of rygle) {
    const L = dlugosc(p);
    rowne('STA2', p, r.miedzy(5, 30));
    if (!dach.includes(p) || pietra === 1) rowne('EKSP1', p, r.miedzy(5, 40));
    if (r.los() < 0.5) obciazenia.push({ id: `P ${p.id}`, przypadek: 'STA2', rodzaj: 'sila', prety: [p.id], x: L * r.miedzy(0.2, 0.8), P: r.miedzy(10, 60) });
  }
  dach.forEach((p, i) => {
    const s = r.miedzy(3, 8);
    rowne('SN1', p, s, { naRzut: true });
    rowne('SN2', p, i ? s / 2 : s, { naRzut: true });
    rowne('SN3', p, i ? s : s / 2, { naRzut: true });
    rowne('WIATR1', p, -r.miedzy(1, 6), { wzgledem: 'preta' });
    rowne('WIATR2', p, -r.miedzy(1, 6), { wzgledem: 'preta' });
  });
  for (const p of slupy.filter((q) => /[AC]/.test(q.od) || q.od.startsWith('ABC'[nawy]!))) {
    const lewy = p.od.startsWith('A');
    rowne('WIATR1', p, r.miedzy(1, 5) * (lewy ? 1 : 0.6), { pochylenie: 90 });
    rowne('WIATR2', p, r.miedzy(1, 5) * (lewy ? 0.6 : 1), { pochylenie: -90 });
  }
  const prostokat = (nazwa: string, b: number, h: number) => ({ id: nazwa, rodzaj: 'ksztalt' as const, ksztalt: { ksztalt: 'prostokat' as const, b, h } });
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 1, nazwa: `Losowa rama ${ziarno}`, ruchy: [...OGRANICZENIA.plaski], wezly, prety: [...slupy, ...rygle],
    materialy: [{ id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 }], przekroje: [prostokat('slup', 300, r.z([400, 500])), prostokat('rygiel', 300, r.z([500, 700]))],
    przypadki, obciazenia, ...(obwiednia && { obwiednia }),
  } satisfies Uklad);
}

/** Jedna kombinacja z normy, jako mnożnik każdej części obciążenia. */
export interface Wypisana {
  mnozniki: Record<string, number>;
}

/**
 * Wszystkie kombinacje nośności wypisane po kolei, bez żadnego wybierania: każde stałe 1,35 albo 1,0, każdy podzbiór części użytkowego, najwyżej
 * jeden śnieg i jeden wiatr, wiodące po kolei każde z nich. To druga, naiwna droga do tej samej obwiedni.
 * @param czesci nazwy części użytkowego
 */
export function wypisz(uklad: Uklad, czesci: readonly string[], { gammaGsup, gammaGinf, gammaQ, ksi, kombinacja }: Parametry = PARAMETRY_PL): Wypisana[] {
  const psi0 = { uzytkowe: uklad.przypadki.find((p) => p.id === 'EKSP1')!.dzialanie === 'E' ? 1 : 0.7, snieg: 0.5, wiatr: 0.6 };
  const podzbiory = <T>(t: readonly T[]): T[][] => t.reduce<T[][]>((w, v) => [...w, ...w.map((q) => [...q, v])], [[]]);
  const wynik: Wypisana[] = [];
  const reguly = kombinacja === '6.10' ? [{ G: gammaGsup, wiodace: ['uzytkowe', 'snieg', 'wiatr'] }] : [{ G: gammaGsup, wiodace: [''] }, { G: ksi * gammaGsup, wiodace: ['uzytkowe', 'snieg', 'wiatr'] }];
  for (const { G, wiodace } of reguly) for (const wiodaca of wiodace) {
    for (const ciezkie of podzbiory(['STA1', 'STA2'])) for (const uzytkowe of podzbiory(czesci)) for (const snieg of [null, 'SN1', 'SN2', 'SN3']) for (const wiatr of [null, 'WIATR1', 'WIATR2']) {
      const c = (grupa: keyof typeof psi0) => gammaQ * (grupa === wiodaca ? 1 : psi0[grupa]);
      wynik.push({
        mnozniki: {
          STA1: ciezkie.includes('STA1') ? G : gammaGinf, STA2: ciezkie.includes('STA2') ? G : gammaGinf,
          ...Object.fromEntries(uzytkowe.map((q) => [q, c('uzytkowe')])), ...(snieg && { [snieg]: c('snieg') }), ...(wiatr && { [wiatr]: c('wiatr') }),
        },
      });
    }
  }
  return wynik;
}

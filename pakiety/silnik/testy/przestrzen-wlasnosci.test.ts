/** Własności, które belka przestrzenna musi mieć zawsze, sprawdzane na losowych belkach: obrót, odbicie, równowaga, ciągłość przy zerze i brak pustych liczb. */
import { describe, expect, it } from 'vitest';
import {
  dobierzZbrojenie, ileUniesie, nowyProjekt, POZAR_PO_WLACZENIU, proba, przypadkiPodstawowe, sladObliczen, wspolczynnikiStanu, zbudujModel, zlozStan,
  type Analiza, type Obciazenie, type Projekt, type Przekroj, type Pytanie,
} from '../src/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila, swobodna } from './pomoc.ts';
import { max, min, wKierunku, zgodne } from './przestrzen-pomoc.ts';

const RAD = Math.PI / 180;
type Los = ReturnType<typeof losowe>;

const PRZEKROJE: ((r: Los) => Przekroj)[] = [
  (r) => ({ ksztalt: 'prostokat', b: r.miedzy(200, 450), h: r.miedzy(300, 900) }),
  (r) => ({ ksztalt: 'teowy', bw: 250, h: r.miedzy(450, 800), bf: r.miedzy(500, 1200), hf: 140, polka: r.z(['gora', 'dol'] as const) }),
  (r) => ({ ksztalt: 'dwuteowy', h: r.miedzy(700, 1100), bw: 200, bg: 450, hg: 160, bd: 400, hd: 180, skosG: 0, skosD: 0 }),
  (r) => ({ ksztalt: 'skrzynkowy', b: r.miedzy(550, 800), h: r.miedzy(600, 1000), tw: 150, tg: 150, td: 140, wspornik: 0 }),
  (r) => ({ ksztalt: 'katowy', bw: 280, h: r.miedzy(450, 900), bf: r.miedzy(450, 800), hf: 180, polka: r.z(['gora', 'dol'] as const), strona: r.z(['lewa', 'prawa'] as const), usztywniony: false }),
  (r) => ({ ksztalt: 'trapezowy', bg: r.miedzy(280, 420), bd: 240, h: r.miedzy(400, 700) }),
];

/** Belka na dwóch albo trzech podporach z losowymi obciążeniami we wszystkich kierunkach. */
function losowa(ziarno: number): Projekt {
  const r = losowe(ziarno);
  const L = r.miedzy(4, 10);
  const obciazenia: Obciazenie[] = [liniowe('g', 'G', r.miedzy(5, 15), 0, L)];
  const ile = 1 + Math.floor(r.miedzy(0, 3));
  for (let i = 0; i < ile; i++) {
    const kierunek = { kat: r.miedzy(-180, 180), pochylenie: r.z([0, 0, r.miedzy(-90, 90)]), ...(r.los() < 0.4 && { wysokosc: r.miedzy(0, 1200) }), obustronne: r.los() < 0.4 };
    const x = r.miedzy(0.1, 0.9) * L;
    obciazenia.push(wKierunku(r.los() < 0.5 ? sila(`P${i}`, r.z(['G', 'A', 'wiatr'] as const), x, r.miedzy(5, 60)) : liniowe(`q${i}`, r.z(['G', 'A', 'wiatr'] as const), r.miedzy(1, 10), 0.2 * x, x, r.miedzy(0, 10)), kierunek));
  }
  return belkaNaPodporach(r.los() < 0.4 ? [0, L * r.miedzy(0.35, 0.65), L] : [r.z([0, 0.1 * L]), L], L, obciazenia, (p) => {
    p.przekroj = r.z(PRZEKROJE)(r);
    p.ciezarWlasny = r.los() < 0.5;
    if (r.los() < 0.25) p.belka.obrot = r.miedzy(-45, 45);
    if (r.los() < 0.3) p.belka.podpory.at(-1)!.wiezy.wzdluz = 'zablokowany';
    if (r.los() < 0.3) p.belka.podpory[0]!.wBok = { przesuw: 'zablokowany', obrot: 'zablokowany' };
  });
}

describe('obrót o 90° zamienia szerokość z wysokością', () => {
  it('belka b × h pod siłą z boku to belka h × b pod siłą z góry: 12 losowych belek', () => {
    for (let k = 0; k < 12; k++) {
      const r = losowe(900 + k);
      const [b, h, L] = [r.miedzy(250, 450), r.miedzy(350, 700), r.miedzy(3, 6)];
      const [P, q, a] = [r.miedzy(5, 30), r.miedzy(2, 8), r.miedzy(0.3, 0.7) * L];
      const uklad = r.z([[0, 1], [0.15, 1], [0, 0.5, 1]]).map((t) => t * L);
      const belka = (szerokosc: number, wysokosc: number, kat: number) => policz(belkaNaPodporach(uklad, L, [wKierunku(sila('P', 'G', a, P), { kat }), wKierunku(liniowe('q', 'A', q, 0, L), { kat })], (p) => {
        p.przekroj = { ksztalt: 'prostokat', b: szerokosc, h: wysokosc };
        // Po jednym pręcie w każdym narożu, więc zbrojenie po obrocie jest takie samo.
        for (const g of p.zbrojenie.prety) g.liczba = 2;
      }));
      const [z, prosto] = [belka(b, h, 90), belka(h, b, 0)];
      const i0 = (t: ArrayLike<number>) => max(Array.from(t).map(Math.abs));
      const [Az, Ap] = [z.analiza, prosto.analiza];
      const pary: [string, number, number, number][] = [
        ['M', i0(Az.sgn.bok!.Mmax), i0(Ap.sgn.Mmax), 1e-6], ['V', i0(Az.sgn.bok!.Vmax), i0(Ap.sgn.Vmax), 1e-6],
        ['zginanie', z.jedno('zginanie').wytezenie, prosto.jedno('zginanie').wytezenie, 0.8],
        ['ugięcie', i0(Az.stany.quasiStala.bok!.ugiecie), i0(Ap.stany.quasiStala.ugiecie), 0.1],
        ['rysa', i0(Az.stany.quasiStala.rysa), i0(Ap.stany.quasiStala.rysa), 1],
        ['stal', z.jedno('sgu-stal').wytezenie, prosto.jedno('sgu-stal').wytezenie, 0.1],
      ];
      for (const [nazwa, w, wzorzec, procent] of pary) if (wzorzec > 1e-9) zgodne(w, wzorzec, procent, `belka ${k}, ${nazwa}`);
      expect(i0(Az.sgn.Mmax)).toBeLessThan(1e-9);
      // Nośność z krzywej jest ułożona z odcinków, więc może być tylko mniejsza od dokładnej.
      expect(z.jedno('zginanie').wytezenie).toBeGreaterThan(prosto.jedno('zginanie').wytezenie * (1 - 1e-6));
    }
  });

  it('belka obrócona razem z obciążeniem zachowuje się tak, jakby nic nie obrócono', () => {
    for (const obrot of [-30, 17, 90, 200]) {
      const uklad = (o: number) => policz(swobodna(5, [wKierunku(liniowe('q', 'G', 12, 0, 5), { kat: o }), wKierunku(sila('P', 'A', 2, 25), { kat: o })], (p) => { p.belka.obrot = o; }));
      const [a, b] = [uklad(0), uklad(obrot)];
      for (const s of a.analiza.sprawdzenia) {
        if (s.id === 'zbrojenieMinimalneUkosnie' || !Number.isFinite(s.wytezenie)) continue;
        expect(b.jedno(s.id).wytezenie, `${obrot}° ${s.id}`).toBeCloseTo(s.wytezenie, 6);
      }
    }
  });

  it('odbicie w lustrze: kąt -30° i 30° dają te same wytężenia, a siły w bok zmieniają znak', () => {
    const [a, b] = [30, -30].map((kat) => policz(swobodna(6, [wKierunku(liniowe('q', 'G', 12, 0, 6), { kat, wysokosc: 700 })])));
    for (const s of a!.analiza.sprawdzenia) if (Number.isFinite(s.wytezenie)) zgodne(b!.jedno(s.id).wytezenie + 1, s.wytezenie + 1, 1e-6, s.id);
    zgodne(-min(b!.analiza.sgn.bok!.Mmin), max(a!.analiza.sgn.bok!.Mmax), 1e-9);
  });
});

describe('równowaga', () => {
  it('40 losowych belek: reakcje równoważą obciążenia w pionie, w bok i wzdłuż, a momenty zerują się względem lewego końca', () => {
    for (let k = 0; k < 40; k++) {
      const p = losowa(100 + k);
      const model = zbudujModel(p);
      const w = przypadkiPodstawowe(model);
      if (!w.ok) throw new Error(w.blad.opis);
      const { reakcje } = zlozStan(w.wartosc, wspolczynnikiStanu(model, w.wartosc, 'teraz'));
      const obrot = p.belka.obrot ?? 0;
      const { yc, zc, A } = model.geometria;
      let [Fy, Fz, Fx, My, Mz] = [0, 0, 0, 0, 0];
      const dodaj = (P: number, x: number, kat: number, beta: number, wysokosc: number | undefined) => {
        const lokalny = (kat - obrot) * RAD;
        const [f, n] = [P * Math.cos(beta * RAD), P * Math.sin(beta * RAD)];
        Fy += f * Math.cos(lokalny); Fz += f * Math.sin(lokalny); Fx += n;
        My += f * Math.cos(lokalny) * x; Mz += f * Math.sin(lokalny) * x;
        // Bez podanej wysokości siła wzdłuż działa w środku ciężkości, a z nią na osi środnika. Przyłożona wyżej dociska prawą podporę, a obok środka ciężkości obraca belkę w planie.
        if (wysokosc !== undefined) { My += (n * (wysokosc - yc)) / 1e3; Mz += (n * zc) / 1e3; }
      };
      for (const o of p.obciazenia) {
        if (o.rodzaj !== 'sila' && o.rodzaj !== 'liniowe') continue;
        const [kat, beta, y] = [o.kat ?? 0, o.pochylenie ?? 0, o.wysokosc];
        if (o.rodzaj === 'sila') { dodaj(o.P, o.x, kat, beta, y); continue; }
        const n = 2000;
        for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; dodaj(((o.q1 + (o.q2 - o.q1) * t) * (o.x2 - o.x1)) / n, o.x1 + (o.x2 - o.x1) * t, kat, beta, y); }
      }
      if (p.ciezarWlasny) dodaj((A * p.belka.dlugosc * 25) / 1e6, p.belka.dlugosc / 2, 0, 0, undefined);
      // Moment utwierdzenia ma znak momentu w belce, a utwierdzona bywa tu tylko lewa podpora.
      const suma = (f: (i: number) => number) => reakcje.reduce((s, _, i) => s + f(i), 0);
      const x = (i: number) => p.belka.podpory[i]!.x;
      const skala = 1 + Math.abs(Fy) + Math.abs(Fz) + Math.abs(Fx);
      const L = p.belka.dlugosc;
      expect(Math.abs(suma((i) => reakcje[i]!.R) - Fy) / skala, `belka ${k} pion`).toBeLessThan(1e-6);
      expect(Math.abs(suma((i) => reakcje[i]!.bok?.R ?? 0) - Fz) / skala, `belka ${k} bok`).toBeLessThan(1e-6);
      expect(Math.abs(suma((i) => reakcje[i]!.wzdluz ?? 0) - Fx) / skala, `belka ${k} wzdłuż`).toBeLessThan(1e-6);
      expect(Math.abs(suma((i) => reakcje[i]!.R * x(i) - reakcje[i]!.M) - My) / skala / L, `belka ${k} moment w pionie`).toBeLessThan(1e-4);
      expect(Math.abs(suma((i) => (reakcje[i]!.bok?.R ?? 0) * x(i) - (reakcje[i]!.bok?.M ?? 0)) - Mz) / skala / L, `belka ${k} moment w bok`).toBeLessThan(1e-4);
    }
  });
});

describe('ciągłość', () => {
  const rozne = (a: Analiza, b: Analiza): number => Math.max(...a.sprawdzenia.map((s) => {
    const t = b.sprawdzenia.find((q) => q.id === s.id);
    return t && Number.isFinite(s.wytezenie) && s.status !== 'nieDotyczy' && t.status !== 'nieDotyczy' ? Math.abs(t.wytezenie - s.wytezenie) : 0;
  }));

  it('kąt prawie zerowy i siła podłużna prawie zerowa wracają do zwykłej belki: 12 losowych przekrojów symetrycznych', () => {
    for (let k = 0; k < 12; k++) {
      const r = losowe(500 + k);
      const przekroj = PRZEKROJE[[0, 1, 2, 3, 5][k % 5]!]!(r);
      const uklad = (kierunek: object) => policz(swobodna(6, [{ ...liniowe('q', 'G', 20, 0, 6), ...kierunek } as Obciazenie], (p) => { p.przekroj = przekroj; })).analiza;
      const zwykla = uklad({});
      expect(zwykla.sgn.bok ?? null).toBeNull();
      expect(rozne(zwykla, uklad({ kat: 1e-6 })), `${przekroj.ksztalt} kąt`).toBeLessThan(0.01);
      expect(rozne(zwykla, uklad({ pochylenie: 1e-6 })), `${przekroj.ksztalt} siła wzdłuż`).toBeLessThan(0.01);
    }
  });

  it('wytężenie nie skacze, gdy uchwyt siły przechodzi przez pion, poziom i przekątną', () => {
    const u = (kat: number) => { const r = policz(swobodna(6, [wKierunku(liniowe('q', 'G', 9, 0, 6), { kat })])); return ['zginanie', 'scinanie'].map((id) => r.jedno(id).wytezenie); };
    for (const kat of [0, Math.atan(300 / 500) / RAD, 45, 90, 180]) {
      const [a, b] = [u(kat - 0.01), u(kat + 0.01)];
      a.forEach((v, i) => zgodne(b[i]!, v, 2.5, `kąt ${kat}, warunek ${i}`));
    }
  });
});

describe('liczby i zdania', () => {
  it('40 losowych belek: żadnej pustej liczby, a ślad kończy się wynikiem warunku', () => {
    const dozwolone = new Set(['yOsi']);
    const zle: string[] = [];
    const sprawdz = (v: unknown, gdzie: string): void => {
      if (typeof v === 'number') { if (Number.isNaN(v)) zle.push(gdzie); return; }
      if (typeof v === 'string') { if (/NaN|undefined|Infinity|\[object/.test(v)) zle.push(`${gdzie}: ${v}`); return; }
      if (v instanceof Float64Array) { if (v.some(Number.isNaN)) zle.push(gdzie); return; }
      if (v && typeof v === 'object') for (const [klucz, w] of Object.entries(v)) if (!dozwolone.has(klucz)) sprawdz(w, `${gdzie}.${klucz}`);
    };
    for (let k = 0; k < 40; k++) {
      const p = losowa(100 + k);
      const w = policz(p);
      const { stanWPrzekroju, ...reszta } = w.analiza as Analiza & { stanWPrzekroju?: unknown };
      void stanWPrzekroju;
      sprawdz(reszta, `belka ${k}`);
      for (const s of w.analiza.sprawdzenia) {
        const slad = sladObliczen({ ok: true, ...w }, s.id);
        sprawdz(slad, `belka ${k} ślad ${s.id}`);
        // Słowa „z boku” i „z góry”, a nie litery osi.
        if (/(^|\s)(oś|osi|osią) [xyz](\W|$)|M_[yz]|kierunku [yz]\W/.test(s.opis)) zle.push(`litera osi: ${s.opis}`);
        if (['zginanie', 'scinanie'].includes(s.id) && s.status !== 'nieDotyczy' && Number.isFinite(s.wytezenie)) {
          const trafia = slad.some((q) => [s.wytezenie, s.granica, s.wartosc].some((v) => Math.abs(q.wynik - v) <= 2e-3 * Math.abs(v) + 1e-9));
          if (!trafia) zle.push(`ślad ${s.id} belki ${k} nie dochodzi do wyniku ${s.wytezenie}`);
        }
      }
    }
    expect(zle.slice(0, 12)).toEqual([]);
  }, 150_000);
});

describe('dobór, zapas i pożar wiedzą o nowych siłach', () => {
  const zWiatrem = (p: Projekt): Projekt => ({ ...p, obciazenia: [...p.obciazenia, wKierunku(liniowe('w', 'wiatr', 3, 0, 6), { kat: 90, obustronne: true })] });

  it('ile uniesie: z wiatrem mniej, a dopisane obciążenie doprowadza belkę dokładnie do granicy', () => {
    const pytanie = { obciazenie: { rodzaj: 'liniowe' }, pochodzenie: { rodzaj: 'uzytkowe' }, warunki: 'nosnosc' } as unknown as Pytanie;
    const [bez, z] = [ileUniesie(nowyProjekt(), pytanie), ileUniesie(zWiatrem(nowyProjekt()), pytanie)];
    if (bez.rodzaj !== 'uniesie' || z.rodzaj !== 'uniesie') throw new Error(`${bez.rodzaj}, ${z.rodzaj}`);
    expect(z.wartosc).toBeLessThan(bez.wartosc);
    const p = zWiatrem(nowyProjekt());
    const { analiza } = policz({ ...p, obciazenia: [...p.obciazenia, z.obciazenie] });
    const nosnosc = analiza.sprawdzenia.filter((s) => s.grupa === 'nosnosc' && s.status !== 'nieDotyczy').map((s) => s.wytezenie);
    expect(max(nosnosc)).toBeGreaterThan(0.99);
    expect(max(nosnosc)).toBeLessThanOrEqual(1.0001);
  });

  it('dobór zbrojenia dla ukośnej belki proponuje taką, która przechodzi także zginanie i ścinanie w bok', () => {
    const p = zWiatrem(nowyProjekt());
    p.obciazenia = p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * 2, q2: o.q2 * 2 } : o));
    const w = dobierzZbrojenie(p);
    expect(w.przekroczone.length).toBeGreaterThan(0);
    expect(w.propozycje.length).toBeGreaterThan(0);
    const { analiza } = policz(w.propozycje[0]!.projekt);
    expect(analiza.sgn.bok).not.toBeNull();
    for (const id of ['zginanie', 'scinanie']) expect(analiza.sprawdzenia.find((s) => s.id === id)!.wytezenie).toBeLessThanOrEqual(1);
  });

  it('pożar i próba do zniszczenia nie udają, że liczą siły z boku', () => {
    const p = zWiatrem(nowyProjekt());
    p.pozar = { ...POZAR_PO_WLACZENIU } as never;
    const { analiza } = policz(p);
    expect(analiza.pozar!.sprawdzenia.every((s) => s.status !== 'spelnione')).toBe(true);
    expect(JSON.stringify([analiza.pozar!.zdanie, analiza.pozar!.sprawdzenia])).toMatch(/z boku|w bok/);
    const w = proba(p, { materialy: 'srednie' });
    expect(w.ok).toBe(false);
    if (!w.ok) expect(w.powod).toMatch(/z boku|w bok/);
  });
});

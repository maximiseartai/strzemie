import { describe, expect, it } from 'vitest';
import { fazyPrzekroju, geometriaPrzekroju, KSZTALTY, nowyProjekt, tenSamBeton, zbudujModel, type Przekroj } from '@strzemie/silnik';
import { fazaTeraz, opisFazy, wierszeFaz } from '../src/przekroj/fazy.ts';
import { koloMohra, liniaRysy, opisPunktu, osObojetna, punktZEkranu, stanKostki, wBeton, zakresBetonu, type Pole } from '../src/przekroj/punkt.ts';
import { utworzUklad } from '../src/przekroj/uklad.ts';

const przekroje = KSZTALTY.map((k): Przekroj => tenSamBeton(nowyProjekt().przekroj, k).przekroj);
/** Prostokąt 300 × 500, na krawędziach ±10 MPa, w osi τ = 1 MPa, jak w lewej połowie belki. */
const belka: Pole = ({ y }) => ({ sigma: 10 - y / 25, tau: { y: -4 * (y / 500) * (1 - y / 500), z: 0 } });
const PROSTOKAT = geometriaPrzekroju({ ksztalt: 'prostokat', b: 300, h: 500 });

describe('punkt na betonie', () => {
  it('nigdy nie wychodzi z betonu, także w otwór i za półkę', () => {
    for (const przekroj of przekroje) {
      const g = geometriaPrzekroju(przekroj);
      const { od, do: dokad } = g.szerokoscCalkowita;
      for (let y = -100; y <= g.h + 100; y += 37) for (let z = od - 100; z <= dokad + 100; z += 41) {
        const p = wBeton(g, { y, z });
        const wewnatrz = g.kawalki.some((k) => {
          const t = (p.y - k.y0) / (k.y1 - k.y0);
          return t >= -1e-9 && t <= 1 + 1e-9 && p.z >= k.dol.od + (k.gora.od - k.dol.od) * t - 1e-6 && p.z <= k.dol.do + (k.gora.do - k.dol.do) * t + 1e-6;
        });
        expect(wewnatrz, `${przekroj.ksztalt} ${y} ${z}`).toBe(true);
        expect(wBeton(g, p)).toEqual({ y: expect.closeTo(p.y, 9), z: expect.closeTo(p.z, 9) });
      }
    }
  });

  it('przeskakuje na oś obojętną i oś środnika, a z klawiszem Alt nie', () => {
    const u = utworzUklad({ ksztalt: 'prostokat', b: 300, h: 500 }, 312, 'naprezenia');
    expect(osObojetna(belka, 500, 0)).toBe(250);
    const [x, y] = [u.z(0) + 4, u.y(250) - 4];
    expect(punktZEkranu(PROSTOKAT, belka, u, x, y, false)).toEqual({ y: 250, z: 0 });
    const dokladnie = punktZEkranu(PROSTOKAT, belka, u, x, y, true);
    expect(dokladnie.y).toBeGreaterThan(255);
    expect(dokladnie.z).toBeLessThan(-5);
    // Na urwanej półce nie da się wyjść poza to, co widać.
    const szeroki: Przekroj = { ksztalt: 'teowy', bw: 300, h: 500, bf: 3000, hf: 120, polka: 'gora' };
    const v = utworzUklad(szeroki, 312, 'naprezenia');
    expect(v.urwana).toBe(true);
    expect(Math.abs(punktZEkranu(geometriaPrzekroju(szeroki), belka, v, 0, v.y(480), true).z) * v.skala).toBeLessThanOrEqual(v.polPolki + 1e-6);
  });
});

describe('linia rysy', () => {
  const linia = (y: number, pole = belka) => liniaRysy(pole, { y, z: 0 }, 'boku', zakresBetonu(PROSTOKAT, { y, z: 0 }, 'boku'), { skala: 0.35, polowa: 200, fct: 2.9 });

  it('od spodu idzie pionowo, na osi obojętnej pod 45°, a potem kładzie się ku środkowi przęsła', () => {
    const l = linia(125);
    expect(l[0]!.w).toBe(0);
    const nachylenie = (w: number) => {
      const i = l.findIndex((p) => p.w >= w);
      return (Math.atan2((l[i]!.w - l[i - 1]!.w) * 0.35, l[i]!.x - l[i - 1]!.x) * 180) / Math.PI;
    };
    expect(nachylenie(10)).toBeGreaterThan(88);
    expect(Math.abs(nachylenie(250) - 45)).toBeLessThan(4);
    expect(nachylenie(295)).toBeLessThan(30);
    // Beton nie wytrzymuje tylko tam, gdzie σ₁ jest większe od 2,9 MPa, czyli do około 185 mm. Samo σ dałoby 177 mm.
    expect(l.filter((p) => p.peka).every((p) => p.w < 188)).toBe(true);
    expect(l.filter((p) => !p.peka).every((p) => p.w > 180)).toBe(true);
  });

  it('w prawej połowie belki pochyla się w drugą stronę', () => {
    const odbita: Pole = (p) => ({ sigma: belka(p).sigma, tau: { y: -belka(p).tau.y, z: 0 } });
    expect(linia(125).at(-1)!.x).toBeGreaterThan(20);
    expect(linia(125, odbita).at(-1)!.x).toBeLessThan(-20);
  });

  it('bez ścinania staje przed osią obojętną, a w ściskanym betonie jej nie ma', () => {
    const zginanie: Pole = ({ y }) => ({ sigma: 10 - y / 25, tau: { y: 0, z: 0 } });
    const l = linia(125, zginanie);
    expect(l.every((p) => Math.abs(p.x) < 1e-9)).toBe(true);
    expect(l.at(-1)!.w).toBeLessThan(250);
    expect(linia(400, zginanie)).toEqual([]);
  });
});

describe('kostka i koło Mohra', () => {
  it('patrzymy z boku na τ pionowe, a z góry na poziome', () => {
    expect(stanKostki({ sigma: 1, tau: { y: -2, z: 0.5 } })).toMatchObject({ widok: 'boku', tau: Math.hypot(2, 0.5) });
    // Ku patrzącemu, czyli w dół rysunku z góry, więc σ₁ opada w prawo.
    const zGory = stanKostki({ sigma: 0, tau: { y: 0, z: 3 } });
    expect([zGory.widok, zGory.kat]).toEqual(['gory', -45]);
  });

  it('koło przechodzi przez obie ścianki, a kąt od ścianki do σ₁ jest dwa razy większy niż na kostce', () => {
    for (const [sigma, tau] of [[4, -1], [-6, 2], [0, 3], [5, 0], [-5, 0]] as const) {
      const kostka = stanKostki({ sigma, tau: { y: tau, z: 0 } });
      const k = koloMohra(kostka, { fct: 2.9, od: 0, do: 200, cy: 50, r: 40 })!;
      const px = 40 / ((kostka.s1 - kostka.s2) / 2);
      for (const q of [k.scianka, k.naprzeciw]) expect(Math.hypot(q.x - k.cx, q.y - k.cy)).toBeCloseTo(40, 9);
      expect((k.scianka.x - k.zero) / px).toBeCloseTo(sigma, 9);
      expect(k.naprzeciw.x).toBeCloseTo(k.zero, 9);
      // Obrót przeciwny do wskazówek jest na ekranie obrotem ku mniejszym y, więc ścianka leży o 2α w drugą stronę od σ₁.
      const kat = (Math.atan2(k.scianka.y - k.cy, k.scianka.x - k.cx) * 180) / Math.PI;
      expect(Math.cos(((kat - 2 * kostka.kat) * Math.PI) / 180)).toBeCloseTo(1, 9);
    }
    expect(koloMohra(stanKostki({ sigma: 0, tau: { y: 0, z: 0 } }), { fct: 2.9, od: 0, do: 200, cy: 50, r: 40 })).toBeNull();
  });

  it('zdanie nazywa zakres wzoru tam, gdzie przekrój już pękł', () => {
    const [malo, duzo] = [stanKostki({ sigma: 1, tau: { y: 0, z: 0 } }), stanKostki({ sigma: 5, tau: { y: 0, z: 0 } })];
    expect(opisPunktu(malo, 2.9, false)).toBe('Beton tu wytrzymuje: σ₁ to 34% jego wytrzymałości na rozciąganie.');
    expect(opisPunktu(duzo, 2.9, false)).toBe('Beton tu pęknie, bo σ₁ przekracza jego wytrzymałość na rozciąganie.');
    expect(opisPunktu(malo, 2.9, true)).toBe('Przekrój jest zarysowany. Takie naprężenia miałby beton bez rys.');
    expect(opisPunktu(duzo, 2.9, true)).toBe('Beton tu pękł. Takie naprężenia miałby, gdyby był cały.');
  });
});

describe('faza I i II na ekranie', () => {
  const model = zbudujModel(nowyProjekt());
  const fazy = (M: number) => fazyPrzekroju(model, model.sekcje[0]!, M, { rodzaj: 'srednie' });

  it('mówi, w której fazie jest przekrój, także po odciążeniu i po uplastycznieniu stali', () => {
    expect(fazaTeraz(fazy(30), false, 500)).toBe(1);
    expect(fazaTeraz(fazy(130), true, 500)).toBe(2);
    expect(fazaTeraz(fazy(400), true, 500)).toBe(3);
    const zdanie = (M: number, faza: 1 | 2 | 3) => { const { poczatek, koniec } = opisFazy(M, 41, faza); return `${poczatek}M_cr${koniec}`.replaceAll(/[\u202f\u00a0]/g, ' '); };
    expect(zdanie(130, 2)).toBe('Moment 130,0 kNm jest większy od M_cr, więc przekrój jest w fazie II.');
    expect(zdanie(30, 1)).toBe('Moment 30,0 kNm jest mniejszy od M_cr, więc przekrój jest w fazie I.');
    expect(zdanie(30, 2)).toBe('Moment 30,0 kNm jest mniejszy od M_cr, ale rysa została po większym obciążeniu, więc to faza II.');
    expect(zdanie(400, 3)).toBe('Rysa powstała przy M_cr, a przy 400,0 kNm stal już płynie, więc to faza III.');
    expect(zdanie(0, 1)).toBe('Tu belka się nie zgina. Rysa powstałaby przy M_cr.');
  });

  it('każda litera w tabeli ma nazwę i jedno zdanie', () => {
    for (const w of wierszeFaz(fazy(130))) {
      expect(w.opis.match(/\./g), w.nazwa).toHaveLength(1);
      expect([w.I, w.II].every((v) => /\d/.test(v))).toBe(true);
    }
  });
});

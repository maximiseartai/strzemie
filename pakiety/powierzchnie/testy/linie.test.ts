import { describe, expect, it } from 'vitest';
import { nitki, policz, stanTarczy, trajektorie, wPunkcieTarczy, type Tarcza } from '../src/index.ts';
import { belkaSciana, okno, prostokat } from './pomoc.ts';

function licz(p: Tarcza) {
  const w = policz(p);
  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  return { w, s: stanTarczy(w, [1]) };
}

describe('nitki', () => {
  const sciany: [string, Tarcza][] = [
    ['belka-ściana', belkaSciana()],
    ['z oknem', belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] })],
    ['z siłą z boku', belkaSciana({ obciazenia: [{ id: 'F', rodzaj: 'sila', przypadek: 'P', krawedz: 'gora', s: 1.4, P: 800, szerokosc: 300 }] })],
  ];
  it.each(sciany)('%s: nitki policzone w podporze dają jej reakcję, co do jednej nitki', (_, p) => {
    const { w, s } = licz(p);
    const lista = nitki(w, s, [1], 24);
    expect(lista.every((n) => n.idPodpory !== null)).toBe(true);
    for (const r of s.reakcje) {
      const suma = lista.filter((n) => n.idPodpory === r.idPodpory).reduce((a, n) => a + n.sila, 0);
      expect(Math.abs(suma - r.y)).toBeLessThanOrEqual(lista[0]!.sila * 1.01);
    }
  });

  it('przy narożu okna nitka skręca za nie, zamiast się zgubić', () => {
    // Co trzecie położenie okna gubiło nitkę, więc liczba nitek w podporze nie zgadzała się z reakcją.
    for (let i = 0; i < 12; i++) {
      const { w, s } = licz(belkaSciana({ otwory: [okno(0.4 + 0.27 * i, i % 2 === 0 ? 0.3 : 0.8, 1.4, 1.1)] }));
      const lista = nitki(w, s, [1], 20);
      expect(lista.filter((n) => n.idPodpory === null)).toEqual([]);
      for (const r of s.reakcje) expect(Math.abs(r.y / 81 - lista.filter((n) => n.idPodpory === r.idPodpory).length)).toBeLessThanOrEqual(1.01);
    }
  });

  it('obciążenie zawieszone od dołu najpierw idzie w górę', () => {
    const { w, s } = licz(belkaSciana());
    const srodkowa = nitki(w, s, [1], 24).find((n) => n.idObciazenia === 'pod' && Math.abs(n.punkty[0]! - 2.7) < 0.7)!;
    const y = srodkowa.punkty.filter((_, i) => i % 2 === 1);
    expect(y[0]).toBeCloseTo(0, 6);
    expect(Math.max(...y)).toBeGreaterThan(0.8);
    expect(y.at(-1)).toBeLessThan(0.05);
  });

  it('siła pozioma płynie do podpory, która trzyma w poziomie', () => {
    const p = belkaSciana({ obrys: prostokat(4, 3), podpory: [{ id: 'U', rodzaj: 'krawedz', krawedz: 'dol', x: 'zablokowany', y: 'zablokowany' }], obciazenia: [{ id: 'W', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'gora', q: 50, pochylenie: 90 }] });
    const { w, s } = licz(p);
    const lista = nitki(w, s, [1], 12);
    expect(lista).toHaveLength(12);
    expect(lista.reduce((a, n) => a + n.sila, 0)).toBeCloseTo(200, 6);
    expect(lista.every((n) => n.idPodpory === 'U')).toBe(true);
  });
});

describe('trajektorie', () => {
  it('biegną wzdłuż kierunków głównych i nie wchodzą w otwór', () => {
    const { w, s } = licz(belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] }));
    const { rozciaganie, sciskanie } = trajektorie(w, s);
    for (const [linie, obrot] of [[rozciaganie, 0], [sciskanie, Math.PI / 2]] as const) {
      expect(linie.length).toBeGreaterThan(10);
      let [zle, wszystkie] = [0, 0];
      for (const { punkty } of linie) for (let i = 2; i + 3 < punkty.length; i += 2) {
        const v = wPunkcieTarczy(w, s, { x: punkty[i]!, y: punkty[i + 1]! });
        expect(v).not.toBeNull();
        const kat = Math.atan2(punkty[i + 3]! - punkty[i - 1]!, punkty[i + 2]! - punkty[i - 2]!);
        wszystkie++;
        if (Math.abs(Math.sin(kat - v!.kat - obrot)) > 0.2) zle++;
      }
      // Tuż przy narożach otworu kierunek skręca szybciej niż krok linii.
      expect(zle / wszystkie).toBeLessThan(0.03);
    }
  });

  it('najmocniejsze rozciąganie jest dołem między słupami, a ściskanie wchodzi w słupy', () => {
    const { w, s } = licz(belkaSciana());
    const { rozciaganie, sciskanie } = trajektorie(w, s);
    const [t, c] = [rozciaganie[0]!, sciskanie[0]!];
    const srodek = t.punkty.length / 4;
    expect(t.punkty[2 * Math.floor(srodek) + 1]).toBeLessThan(0.3);
    expect(Math.min(...c.sigma)).toBeLessThan(-3);
  });
});

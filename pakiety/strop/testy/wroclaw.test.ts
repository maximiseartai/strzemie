/** Łańcuch z Wrocławia co do setnej: zadania 3 do 6 z research/22c, rozdział 9, i tabela z rozdziału 6.1. */
import { expect, it } from 'vitest';
import { policzSily, silySztuki, skrajneStyku, type Teczka } from '../src/index.ts';
import { rowne, wroclaw, zebroWroclaw, zmienElement } from './pomoc.ts';

const naStyku = (t: Teczka, element: string, podpora: string) => {
  const { stale, zmienne } = skrajneStyku(silySztuki(policzSily(t), element)!.oddaje.find((o) => o.podpora === podpora)!.sila.zajecia);
  return { stale, zmienne: zmienne[0]!.max, kategoria: zmienne[0]!.dzialanie };
};
const pasmo = (t: Teczka, szerokosc?: number): Teczka => ({ ...t, polaczenia: t.polaczenia.map((p) => (p.id === 'p-z' ? { ...p, droga: 'pasmo', ...(szerokosc && { szerokosc }) } : p)) });

it('zadanie 5: płyta oddaje żebru B 8,26 i 15,89 kN/m', () => {
  const s = naStyku(wroclaw(), 'plyta', 'B');
  expect(s.stale).toBeCloseTo(8.26, 2);
  expect(s.zmienne).toBeCloseTo(15.89, 2);
  expect(s.kategoria).toBe('E');
});

it('zadanie 6: żebro z siłami zaokrąglonymi tak jak w źródle oddaje podciągowi 80,82 i 129,25 kN', () => {
  // Samo żebro, bez płyty. Autor wpisuje 8,26 + 2,50 = 10,76 i 15,89 kN/m.
  const zebro = { ...zebroWroclaw([rowne('g', 'G', 10.76, 20.25), rowne('q', 'E', 15.89, 20.25)]), ciezarWlasny: false };
  const t = zmienElement({ ...wroclaw(), polaczenia: [] }, 'zebro', (e) => ({ id: e.id, rodzaj: 'belka', projekt: zebro }));
  const s = naStyku(t, 'zebro', 'B');
  expect(s.stale).toBeCloseTo(80.82, 2);
  expect(s.zmienne).toBeCloseTo(129.25, 2);
});

it('cały łańcuch bez zaokrągleń po drodze różni się od źródła o 0,02 kN', () => {
  const s = naStyku(wroclaw(), 'zebro', 'B');
  expect(s.stale).toBeCloseTo(80.84, 2);
  expect(s.zmienne).toBeCloseTo(129.24, 2);
});

it('z pasma 2,25 m wychodzi 7,51 i 13,50 kN/m, więc reakcja jest o 18% większa', () => {
  const s = naStyku(pasmo(wroclaw(), 2.25), 'plyta', 'B');
  expect(s.stale).toBeCloseTo(7.515, 6);
  expect(s.zmienne).toBeCloseTo(13.5, 6);
  expect(naStyku(wroclaw(), 'plyta', 'B').zmienne / s.zmienne - 1).toBeCloseTo(0.177, 3);
  // Bez podanej szerokości pasmo to połowy sąsiednich przęseł płyty.
  expect(naStyku(pasmo(wroclaw()), 'plyta', 'B').zmienne).toBeCloseTo(((2.225 + 2.1) / 2) * 6, 9);
});

it('żebro z pasma oddaje podciągowi 73,30 i 108,25 kN', () => {
  const zebro = { ...zebroWroclaw([rowne('g', 'G', 10.76, 20.25), rowne('q', 'E', 15.89, 20.25)]), ciezarWlasny: false };
  const t = zmienElement({ ...wroclaw({ droga: 'pasmo' }), polaczenia: [] }, 'zebro', (e) => ({ id: e.id, rodzaj: 'belka', projekt: zebro }));
  const s = naStyku(t, 'zebro', 'B');
  expect(s.stale).toBeCloseTo(73.3, 2);
  expect(s.zmienne).toBeCloseTo(108.25, 2);
});

it('żebro pod płytą waży tyle co środnik: 0,25 · 0,40 · 25 = 2,5 kN/m', () => {
  const bezPlyty = { ...wroclaw(), polaczenia: wroclaw().polaczenia.filter((p) => p.id !== 'p-z') };
  // Bez płyty w teczce żebro waży z całą półką, tak jak zawsze.
  const [zPlyta, sama] = [naStyku(wroclaw(), 'zebro', 'B').stale, skrajneStyku(silySztuki(policzSily(bezPlyty), 'zebro')!.oddaje.find((o) => o.podpora === 'B')!.sila.uklad).stale];
  const wspolczynnik = 80.816 / 10.76;
  expect(zPlyta / wspolczynnik).toBeCloseTo(8.2634 + 2.5, 3);
  expect(sama / wspolczynnik).toBeCloseTo((0.25 * 0.4 + 0.9 * 0.1) * 25, 3);
});

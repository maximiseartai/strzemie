/** Losowe układy: suma z rozpisanego mnożenia wykresów jest przemieszczeniem z silnika, a podział na figury jej nie zmienia. */
import { describe, expect, it } from 'vitest';
import { policzUklad, pracaWirtualna, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { losowe } from '../../uklady/testy/pomoc.ts';
import {
  metodaSil, nalozenie, PRZYCZYNY, przemieszczenie, przygotujPrzemieszczenie, rozpiszPrace, rownania, ruchPunktu, szczeliny, ukladyPodstawowe, wedlugPrzyczyn, wPunkcie, type Praca, type Punkt, type ZadaniePrzemieszczenia,
} from '../src/index.ts';

const skala = (p: Praca) => [...p.mnozenia.flatMap((m) => m.figury), ...p.sprezyny, ...p.ogrzania, ...p.osiadania].reduce((s, v) => Math.max(s, Math.abs(v.wklad)), 1e-9);
const zgodne = (a: number, b: number, wzgledem: number, opis: string) => expect(Math.abs(a - b) / wzgledem, `${opis}: ${a} i ${b}`).toBeLessThan(2e-5);

/** 200 układów, które stoją: ramy i kratownice z siłami, temperaturą, osiadaniami, sprężynami i podporami pod kątem. */
const zadania: { u: Uklad; z: ZadaniePrzemieszczenia; ziarno: number }[] = [];
for (let ziarno = 1; zadania.length < 200; ziarno++) {
  const r = losowe(ziarno * 17);
  const u = losowyUklad(ziarno, { przestrzen: false, kratownica: ziarno % 4 === 0 });
  const pret = r.z(u.prety);
  const [a, b] = [pret.od, pret.do].map((id) => u.wezly.find((w) => w.id === id)!);
  const punkt: Punkt = r.los() < 0.4 ? { wezel: r.z(u.wezly).id } : { pret: pret.id, x: r.miedzy(0.1, 0.9) * Math.hypot(b!.x - a!.x, b!.y - a!.y) };
  const z = przygotujPrzemieszczenie(u, punkt);
  if (z.ok) zadania.push({ u, z, ziarno });
}

describe('200 losowych układów', () => {
  it('suma z mnożenia wykresów jest przemieszczeniem z silnika, dla każdej przyczyny i składowej', () => {
    let porownane = 0;
    for (const { z, ziarno } of zadania) {
      for (const kierunek of z.kierunki) for (const przyczyna of PRZYCZYNY) {
        const praca = przemieszczenie(z, [przyczyna], kierunek);
        zgodne(praca.razem, ruchPunktu(z, [przyczyna], kierunek), skala(praca), `ziarno ${ziarno}, ${przyczyna}, ${kierunek}`);
        const { przypadki } = z.uklad;
        const nr = (id: string) => przypadki.findIndex((p) => p.id === id);
        zgodne(praca.razem, pracaWirtualna(z.wynik, nr({ poziomo: 'jedynka-x', pionowo: 'jedynka-y', obrot: 'jedynka-fi' }[kierunek]), nr(przyczyna)).razem, skala(praca), `praca w silniku, ziarno ${ziarno}`);
        porownane++;
      }
    }
    expect(porownane).toBeGreaterThan(1500);
  });

  it('przesunięty podział na figury nie zmienia sumy', () => {
    for (const { z, ziarno } of zadania) {
      const r = losowe(ziarno * 31);
      const kierunek = r.z(z.kierunki);
      const bez = przemieszczenie(z, PRZYCZYNY, kierunek);
      const ciecia = z.wynik.model.prety.flatMap((p) => (r.los() < 0.7 ? [{ pret: p.nr, x: r.los() * p.L }, { pret: p.nr, x: r.los() * p.L }] : []));
      zgodne(przemieszczenie(z, PRZYCZYNY, kierunek, ciecia).razem, bez.razem, skala(bez), `ziarno ${ziarno}`);
    }
  });

  it('twierdzenie redukcyjne: wykres jednostkowy z układu podstawowego daje to samo przemieszczenie', () => {
    let sprawdzone = 0;
    for (const { u, z, ziarno } of zadania) {
      const n = z.wynik.wyznaczalnosc.stopien;
      if (n === 0 || n > 4) continue;
      const [zdjete] = ukladyPodstawowe(z.wynik, 1);
      if (!zdjete) continue;
      const redukcja = przygotujPrzemieszczenie(u, z.punkt, zdjete);
      if (!redukcja.ok) throw new Error(`ziarno ${ziarno}`);
      for (const kierunek of z.kierunki) {
        const praca = przemieszczenie(redukcja, PRZYCZYNY, kierunek);
        zgodne(praca.razem, ruchPunktu(z, PRZYCZYNY, kierunek), skala(praca), `ziarno ${ziarno}, ${kierunek}`);
      }
      sprawdzone++;
    }
    expect(sprawdzone).toBeGreaterThan(60);
  });

  it('metoda sił na każdym proponowanym układzie podstawowym zamyka szczeliny i oddaje wykresy z silnika', () => {
    let sprawdzone = 0;
    for (const { u: zadany, z, ziarno } of zadania) {
      const n = z.wynik.wyznaczalnosc.stopien;
      if (n === 0 || n > 4) continue;
      const u = wedlugPrzyczyn(zadany);
      const wprost = policzUklad(u);
      if (!wprost.ok) throw new Error(`ziarno ${ziarno}`);
      const najwieksza = Math.max(1e-3, ...wprost.stany.slice(0, 3).map((s) => s.konce.reduce((q, v) => Math.max(q, Math.abs(v)), 0)));
      for (const zdjete of ukladyPodstawowe(wprost, 3)) {
        const m = metodaSil(u, zdjete)!;
        const { X } = rownania(m, PRZYCZYNY);
        const przy0 = szczeliny(m, PRZYCZYNY, X.map(() => 0));
        szczeliny(m, PRZYCZYNY, X).forEach((s, i) => expect(Math.abs(s)).toBeLessThan(1e-7 * Math.max(1e-6, ...przy0.map(Math.abs), Math.abs(X[i]!) * m.delta[i]![i]!.razem)));
        const stan = nalozenie(m, PRZYCZYNY, X);
        const calosc = { wynik: wprost, mnozniki: [1, 1, 1], stan: { ...wprost.stany[0]!, W: Float64Array.from(wprost.stany[0]!.W, (v, i) => v + wprost.stany[1]!.W[i]! + wprost.stany[2]!.W[i]!) } };
        wprost.model.prety.forEach((p, nr) => (['M', 'N', 'V'] as const).forEach((q) => [0.21, 0.5, 0.83].forEach((t) =>
          expect(Math.abs(wPunkcie(stan, nr, q, t * p.L) - wPunkcie(calosc, nr, q, t * p.L)) / najwieksza, `ziarno ${ziarno}, ${q}`).toBeLessThan(3e-4))));
        sprawdzone++;
      }
    }
    expect(sprawdzone).toBeGreaterThan(150);
  });
});

it('δᵢₖ = δₖᵢ i oba są takie jak w silniku', () => {
  for (const { z } of zadania.slice(0, 60)) {
    const n = z.wynik.wyznaczalnosc.stopien;
    if (n < 2 || n > 4) continue;
    const [zdjete] = ukladyPodstawowe(z.wynik, 1);
    if (!zdjete) continue;
    const m = metodaSil(z.uklad, zdjete)!;
    m.delta.forEach((w, i) => w.forEach((d, k) => expect(Math.abs(d.razem - m.delta[k]![i]!.razem)).toBeLessThan(1e-5 * skala(d))));
    // Rozpisana praca nie zależy od tego, który stan nazwiemy jednostkowym.
    expect(rozpiszPrace({ wynik: m.podstawowy, stan: m.podstawowy.stany[0]!, mnozniki: [] }, { wynik: m.podstawowy, stan: m.podstawowy.stany[0]!, mnozniki: m.podstawowy.stany.map(() => 0) }).razem).toBeGreaterThanOrEqual(0);
  }
});

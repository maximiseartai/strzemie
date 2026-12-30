/**
 * Porównuje przekroje z klocków z niezależnym rachunkiem w Pythonie (`klocki.py`): charakterystyki, prawdziwy obrys, części odcięte, naprężenia,
 * rdzeń, środek ścinania.
 *
 *   npx tsx weryfikacja/porownaj-klocki.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo układ bez porównania.
 */
import { readFileSync } from 'node:fs';
import { osieGlowne, przekrojKlockow, rdzenPrzekroju, skrajneSigma, skrecanieKlockow, zKlocek, type Klocek, type SilyKlockow } from '@strzemie/silnik';
import { calkiKomorki, odcietaCzesc } from '../pakiety/silnik/src/przekroj/pasma-klockow.ts';

/**
 * Ułamek wartości albo wymiaru przekroju. Po stronie Pythona łuk ma 1024 cięciwy na ćwiartkę, czyli błąd pola koła 4e-7. Rdzeń silnika bierze łuk
 * co 1°, a środek ścinania i skręcanie porównujemy z siatką trójkątów, na której łuk ma 12 cięciw na ćwiartkę.
 */
const TOLERANCJE = {
  A: 1e-5, 'środek ciężkości': 1e-5, 'I_y': 1e-5, 'I_z': 1e-5, 'I_yz': 1e-5, 'I_1': 1e-5, 'I_2': 1e-5, 'kierunek osi głównych': 1e-5,
  'pole po wycięciu i sklejeniu': 1e-5, 'wspólne pole klocków': 1e-4, 'wycięcie w powietrzu': 1e-4, 'liczba części': 0,
  'część odcięta: pole': 1e-5, 'część odcięta: moment statyczny': 1e-5, 'część odcięta: szerokość': 1e-3,
  'σ skrajne': 1e-4, 'pole rdzenia': 1e-3, 'zasięg rdzenia': 1e-3, 'środek ścinania': 0.01, 'moment na skręcanie': 0.03,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Przypadek {
  id: string;
  klocki: Klocek[];
  A: number; x: number; y: number; Ix: number; Iy: number; Ixy: number; I1: number; I2: number; kat: number;
  zachodza: [number, number, number][];
  wPustym: number;
  poleObszaru: number;
  czesci: number;
  sily: SilyKlockow;
  sigma: [number, number];
  rdzen: { pole: number; ramka: [number, number, number, number] };
  ciecia: { os: 'x' | 'y'; x: number; y: number; A: number; Sx: number; Sy: number; b: number }[];
  skrecanie?: { J: number; x: number; y: number };
}

const wpisy: { wielkosc: Wielkosc; id: string; odchylka: number }[] = [];

function porownaj(q: Przypadek): void {
  const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number, skala = Math.abs(odniesienie)) =>
    wpisy.push({ wielkosc, id: q.id, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
  const p = przekrojKlockow(q.klocki.map((k) => zKlocek.parse(k)));
  if (!p) {
    dodaj('A', Number.NaN, q.A);
    return;
  }
  const rozmiar = Math.sqrt((q.Ix + q.Iy) / q.A);
  dodaj('A', p.A, q.A);
  dodaj('środek ciężkości', Math.hypot(p.x - q.x, p.y - q.y), 0, rozmiar);
  dodaj('I_y', p.Ix, q.Ix);
  dodaj('I_z', p.Iy, q.Iy);
  dodaj('I_yz', p.Ixy, q.Ixy, q.I1);
  const { I1, I2, kat } = osieGlowne(p);
  dodaj('I_1', I1, q.I1);
  dodaj('I_2', I2, q.I2);
  // Oś nie ma zwrotu, więc 90° i -90° to ten sam kierunek. Przy prawie równych momentach kierunek jest nieokreślony.
  if (q.I1 / q.I2 > 1.01) dodaj('kierunek osi głównych', Math.abs(Math.sin(((kat - q.kat) * Math.PI) / 180)), 0, 1);

  const { obszar } = p;
  dodaj('pole po wycięciu i sklejeniu', obszar.pasma.reduce((s, m) => s + m.komorki.reduce((t, k) => t + calkiKomorki(k, m.y0, m.y1).A, 0), 0), q.poleObszaru);
  dodaj('wspólne pole klocków', obszar.zachodza.reduce((s, z) => s + z.A, 0), q.zachodza.reduce((s, z) => s + z[2], 0), q.A);
  // Dwa wycięcia w tym samym miejscu Python liczy inaczej, więc porównujemy układy, w których wycięcia na siebie nie zachodzą.
  if (q.klocki.filter((k) => k.odjety).length < 2) dodaj('wycięcie w powietrzu', obszar.wPustym.reduce((s, z) => s + z.A, 0), q.wPustym, q.A);
  if (q.zachodza.length === 0) dodaj('liczba części', obszar.czesci, q.czesci, 1);

  for (const c of q.ciecia) {
    const o = c.os === 'y' ? odcietaCzesc(obszar, c.x, c.y) : odcietaCzesc(p.pionowy, c.y, c.x);
    if (!o) {
      dodaj('część odcięta: pole', Number.NaN, c.A);
      continue;
    }
    const [Sx, Sy] = c.os === 'y' ? [o.calki.Sx, o.calki.Sy] : [o.calki.Sy, o.calki.Sx];
    dodaj('część odcięta: pole', o.calki.A, c.A, q.A);
    dodaj('część odcięta: moment statyczny', Math.hypot(Sx - c.Sx, Sy - c.Sy), 0, q.A * rozmiar);
    dodaj('część odcięta: szerokość', o.ciecie.reduce((s, k) => s + k.do - k.od, 0), c.b, rozmiar);
  }
  const { min, max } = skrajneSigma(p, q.sily);
  const skala = Math.max(Math.abs(q.sigma[0]), Math.abs(q.sigma[1]));
  dodaj('σ skrajne', min.sigma, q.sigma[0], skala);
  dodaj('σ skrajne', max.sigma, q.sigma[1], skala);

  const rdzen = rdzenPrzekroju(p.sprezysty).map((v) => ({ x: -v.z - p.x, y: v.y - p.y }));
  dodaj('pole rdzenia', Math.abs(rdzen.reduce((s, a, i) => s + a.x * rdzen[(i + 1) % rdzen.length]!.y - rdzen[(i + 1) % rdzen.length]!.x * a.y, 0)) / 2, q.rdzen.pole);
  const ramka = [Math.min(...rdzen.map((v) => v.x)), Math.min(...rdzen.map((v) => v.y)), Math.max(...rdzen.map((v) => v.x)), Math.max(...rdzen.map((v) => v.y))];
  ramka.forEach((v, i) => dodaj('zasięg rdzenia', v, q.rdzen.ramka[i]!, rozmiar));
  if (q.skrecanie) {
    const s = skrecanieKlockow(p);
    dodaj('środek ścinania', s ? Math.hypot(s.srodek.x - q.skrecanie.x, s.srodek.y - q.skrecanie.y) : Number.NaN, 0, rozmiar);
    dodaj('moment na skręcanie', s?.J ?? Number.NaN, q.skrecanie.J);
  }
}

const przypadki = JSON.parse(readFileSync(new URL('./odniesienie/klocki.json', import.meta.url), 'utf8')) as Przypadek[];
przypadki.forEach(porownaj);
let zle = 0;
for (const [wielkosc, tolerancja] of Object.entries(TOLERANCJE) as [Wielkosc, number][]) {
  const te = wpisy.filter((w) => w.wielkosc === wielkosc);
  const najgorszy = te.reduce((a, b) => (b.odchylka > a.odchylka ? b : a), { id: 'brak', odchylka: te.length === 0 ? Infinity : 0 });
  const ok = najgorszy.odchylka <= tolerancja;
  if (!ok) zle++;
  console.log(`${ok ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(32)} ${String(te.length).padStart(4)} porównań, największa odchyłka ${najgorszy.odchylka.toExponential(1)} (${najgorszy.id}), wolno ${tolerancja}`);
}
const ile = (f: (q: Przypadek) => boolean) => przypadki.filter(f).length;
const zLukiem = ['kolo', 'polkole', 'cwiercKole', 'profil'];
console.log(`${przypadki.length} układów: ${ile((q) => q.klocki.some((k) => zLukiem.includes(k.ksztalt.rodzaj)))} z łukami, ${ile((q) => q.klocki.some((k) => k.odjety))} z wycięciami, ${ile((q) => q.klocki.some((k) => k.ksztalt.rodzaj === 'profil'))} z profilami.`);
process.exit(zle > 0 ? 1 : 0);

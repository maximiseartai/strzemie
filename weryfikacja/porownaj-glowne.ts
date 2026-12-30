/**
 * Porównuje naprężenia w punktach przekroju, naprężenia główne oraz fazę I i II z niezależnym rachunkiem w Pythonie (`glowne.py`).
 *
 *   npx tsx weryfikacja/porownaj-glowne.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { fazyPrzekroju, naprezeniaGlowne, poleNiezarysowane, skrecanieSprezyste, type Przekroj, type PrawoMaterialu } from '@strzemie/silnik';
import { przekrojTestowy } from '../pakiety/silnik/testy/przekroj-testowy.ts';

/**
 * Zginanie i ścinanie obie strony liczą dokładnie, więc zostaje błąd zaokrągleń i ilorazów różnicowych. Wyjątkiem są boki pochyłe: silnik
 * całkuje w nich naprężenia po schodkach (`SCHODKI` w `geometria.ts`), a odniesienie dokładnie. Skręcanie to dwie różne metody na dwóch siatkach.
 * W narożu wklęsłym teoria sprężystości daje nieskończone τ, więc blisko niego siatki muszą się różnić. Stąd 3%, a nie początkowe 2%.
 */
const TOLERANCJE = {
  'σ': 1e-6, 'σ, boki pochyłe': 3e-3, 'τ od ścinania': 1e-5, 'τ od skręcania': 0.03, J: 0.005,
  'σ₁ i σ₂ bez skręcania': 1e-5, 'σ₁ i σ₂ bez skręcania, boki pochyłe': 3e-3, 'σ₁ i σ₂ ze skręcaniem': 0.02,
  'kąt bez skręcania, °': 1e-3, 'kąt bez skręcania, boki pochyłe, °': 0.1, 'kąt ze skręcaniem, °': 1,
  'faza I i II, M_cr': 1e-5, 'faza I i II, M_cr, boki pochyłe': 3e-3,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface FazaOdniesienia { x: number; I: number; sigmaC: number; sigmaS: number; sigmaCt?: number }
interface Przypadek {
  id: string; przekroj: Przekroj; prety: { As: number; y: number; z: number }[]; alfaE: number; M: number; V: number; T: number; JT: number | null;
  punkty: { y: number; z: number; sigma: number; tauV: [number, number]; tauT: [number, number]; s1: number; s2: number; kat: number }[];
  fazy: { Mcr: number; I: FazaOdniesienia; II: FazaOdniesienia };
}

const wpisy: { wielkosc: Wielkosc; id: string; odchylka: number }[] = [];

function porownaj(q: Przypadek): void {
  const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number, skala = Math.abs(odniesienie), id = q.id) =>
    wpisy.push({ wielkosc, id, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
  const { model, sekcja } = przekrojTestowy(q.przekroj, { dol: [q.prety[0]!], gora: [q.prety[1]!] });
  const prawo: PrawoMaterialu = { rodzaj: 'liniowe', alfaE: q.alfaE };
  const pole = poleNiezarysowane(model, sekcja, q, prawo);
  const samoV = poleNiezarysowane(model, sekcja, { ...q, T: 0 }, prawo);
  const samoT = poleNiezarysowane(model, sekcja, { ...q, V: 0 }, prawo);
  const { h, A, u, pasy } = model.geometria;
  const boki = pasy.some((p) => p.b0 !== p.b1) ? ', boki pochyłe' : '';
  const skrajne = Math.max(Math.abs(q.fazy.I.sigmaC), q.fazy.I.sigmaCt!);
  // Rząd największego naprężenia od skręcania. W środku przekroju jest ono bliskie zeru, więc do niego samego nie ma co porównywać.
  const odT = q.JT === null ? 0 : (Math.abs(q.T) * 1e6 * 2 * A) / (u * q.JT);
  q.punkty.forEach((p, i) => {
    const id = `${q.id}/${i + 1}`;
    const s = pole(p);
    const [v, t] = [samoV(p).tau, samoT(p).tau];
    const g = naprezeniaGlowne(s.sigma, Math.hypot(s.tau.y, s.tau.z));
    const skala = Math.max(p.s1, -p.s2, odT);
    dodaj(`σ${boki}` as Wielkosc, s.sigma, p.sigma, skrajne, id);
    dodaj('τ od ścinania', Math.hypot(v.y - p.tauV[0], v.z - p.tauV[1]), 0, Math.hypot(...p.tauV), id);
    if (q.T !== 0) dodaj('τ od skręcania', Math.hypot(t.y - p.tauT[0], t.z - p.tauT[1]), 0, odT, id);
    const [glowne, kat] = q.T === 0
      ? [`σ₁ i σ₂ bez skręcania${boki}`, `kąt bez skręcania${boki}, °`] as [Wielkosc, Wielkosc] : ['σ₁ i σ₂ ze skręcaniem', 'kąt ze skręcaniem, °'] as const;
    dodaj(glowne, g.s1, p.s1, skala, id);
    dodaj(glowne, g.s2, p.s2, skala, id);
    dodaj(kat, g.kat, p.kat, 1, id);
  });
  if (q.JT !== null) dodaj('J', skrecanieSprezyste(model.geometria).J, q.JT);
  const f = fazyPrzekroju(model, sekcja, q.M, prawo);
  const fazy = `faza I i II, M_cr${boki}` as Wielkosc;
  dodaj(fazy, f.Mcr, q.fazy.Mcr);
  for (const [s, o] of [[f.I, q.fazy.I], [f.II!, q.fazy.II]] as const) {
    dodaj(fazy, s.x, o.x, h);
    dodaj(fazy, s.I, o.I);
    dodaj(fazy, s.sigmaC, o.sigmaC);
    dodaj(fazy, s.sigmaS, o.sigmaS);
    dodaj(fazy, s.sigmaCt, o.sigmaCt ?? 0, Math.abs(o.sigmaCt ?? 1));
  }
}

const przypadki = JSON.parse(readFileSync(new URL('./odniesienie/glowne.json', import.meta.url), 'utf8')) as Przypadek[];
przypadki.forEach(porownaj);
let zle = 0;
for (const [wielkosc, tolerancja] of Object.entries(TOLERANCJE) as [Wielkosc, number][]) {
  const te = wpisy.filter((w) => w.wielkosc === wielkosc);
  const najgorszy = te.reduce((a, b) => (b.odchylka > a.odchylka ? b : a), { id: 'brak', odchylka: te.length === 0 ? Infinity : 0 });
  const ok = najgorszy.odchylka <= tolerancja;
  if (!ok) zle++;
  console.log(`${ok ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(36)} ${String(te.length).padStart(5)} porównań, największa odchyłka ${najgorszy.odchylka.toExponential(1)} (${najgorszy.id}), wolno ${tolerancja}`);
}
console.log(`${przypadki.length} przekrojów, ${przypadki.reduce((s, q) => s + q.punkty.length, 0)} punktów, w ${przypadki.filter((q) => q.T !== 0).length} przekrojach także skręcanie.`);
process.exit(zle > 0 ? 1 : 0);

/** Zakotwienie i zakład prętów wg 8.4 i 8.7. Pręty proste, rozciągane, bez dodatkowych prętów poprzecznych i docisku. */
import { betonKlasy } from '../materialy.ts';
import type { Model } from '../model.ts';
import { zakresyZ } from '../przekroj/geometria.ts';
import { siegaPoza } from '../przekroj/kawalki.ts';
import { zasiegGrupy } from '../przekroj/prety.ts';
import type { Parametry } from '../schemat.ts';
import type { Krok } from '../wyniki.ts';
import { fyd, pl, polozeniePreta, tex } from './wspolne.ts';

export interface WarunkiZakotwienia {
  /** Rys. 8.2. */
  przyczepnosc: 'dobra' | 'zla';
  /** Naprężenie w pręcie tam, skąd mierzymy zakotwienie, MPa. Domyślnie f_yd, czyli pręt w pełni wykorzystany. */
  sigmaSd?: number;
  /** Najmniejsza z: otuliny z dołu, otuliny z boku i połowy odstępu prętów (rys. 8.3), mm. Bez niej α_2 = 1. */
  cd?: number;
  /** To samo dla pręta zagiętego: otulina z boku i połowa odstępu, bez otuliny z dołu i z góry (rys. 8.3b), mm. */
  cdZagietego?: number;
  /** Pręt z zagięciem 90° albo hakiem na końcu. */
  zagiety?: boolean;
  /** Udział prętów łączonych w jednym miejscu, od 0 do 1. Domyślnie 1, czyli wszystkie. */
  udzialZakladu?: number;
}

export interface DlugoscZakotwienia {
  /** Przyczepność, MPa, i iloczyn α_1·α_2. */
  fbd: number;
  alfa: number;
  /** mm. */
  lbrqd: number;
  lbd: number;
  l0: number;
}

/** Tyle z modelu belki potrzebuje przyczepność. Stopa nie ma modelu belki, więc podaje same materiały. */
export type MaterialyZakotwienia = Pick<Model, 'beton' | 'stal'> & { projekt: { parametry: Pick<Parametry, 'alfaCT' | 'gammaC' | 'gammaS'> } };

/** Mocniejszy beton nie poprawia już przyczepności, 8.4.2(2), MPa. */
export const FCTK_GRANICZNE = betonKlasy('C60/75').fctk005;

/** Tablica 8.3, wartości pośrednie liniowo. */
const ALFA_6 = [[0.25, 1], [0.33, 1.15], [0.5, 1.4]] as const;

function alfa6(udzial: number): number {
  if (udzial > 0.5) return 1.5;
  for (let i = 1; i < ALFA_6.length; i++) {
    const [u1, a1] = ALFA_6[i]!;
    const [u0, a0] = ALFA_6[i - 1]!;
    if (udzial <= u1) return a0 + (a1 - a0) * Math.max(0, (udzial - u0) / (u1 - u0));
  }
  return 1.4;
}

export function dlugoscZakotwienia(model: MaterialyZakotwienia, srednica: number, warunki: WarunkiZakotwienia, slad?: Krok[]): DlugoscZakotwienia {
  const { beton, stal, projekt: { parametry: p } } = model;
  const sigmaSd = warunki.sigmaSd ?? fyd(model, slad);
  let fbd: number;
  if (stal.zebrowana) {
    const eta1 = warunki.przyczepnosc === 'dobra' ? 1 : 0.7;
    const eta2 = srednica <= 32 ? 1 : (132 - srednica) / 100;
    const fctk = Math.min(beton.fctk005, FCTK_GRANICZNE);
    fbd = (2.25 * eta1 * eta2 * p.alfaCT * fctk) / p.gammaC;
    slad?.push({
      symbol: 'f_{bd}', punkt: '8.4.2(2) (8.2)', jednostka: 'MPa', wynik: fbd,
      opis: warunki.przyczepnosc === 'dobra'
        ? 'Przyczepność pręta do betonu. Pręt leży nisko, w dobrze zagęszczonym betonie, więc warunki są dobre.'
        : 'Przyczepność pręta do betonu. Pręt leży wysoko, pod nim zbiera się woda i powietrze, więc norma liczy tylko 70%.',
      wzor: String.raw`f_{bd} = 2{,}25 \cdot \eta_1 \cdot \eta_2 \cdot \frac{\alpha_{ct} \cdot f_{ctk,0{,}05}}{\gamma_C}`,
      podstawienie: String.raw`2{,}25 \cdot ${tex(eta1)} \cdot ${tex(eta2, 2)} \cdot \frac{${tex(p.alfaCT, 2)} \cdot ${tex(fctk, 3)}}{${tex(p.gammaC, 2)}}`,
    });
  } else {
    // Norma z 2008 r. nie obejmuje prętów gładkich. Wzór z prenormy ENV 1992-1-1, tablica 5.3.
    fbd = ((warunki.przyczepnosc === 'dobra' ? 1 : 0.7) * 0.36 * Math.sqrt(beton.fck)) / p.gammaC;
    slad?.push({
      symbol: 'f_{bd}', punkt: 'ENV 1992-1-1, 5.2.2.2', jednostka: 'MPa', wynik: fbd,
      opis: 'Przyczepność pręta gładkiego. PN-EN 1992-1-1 takich prętów nie obejmuje, więc wzór pochodzi z wcześniejszej prenormy.',
      wzor: String.raw`f_{bd} = \eta_1 \cdot \frac{0{,}36 \cdot \sqrt{f_{ck}}}{\gamma_C}`,
      podstawienie: String.raw`${tex(warunki.przyczepnosc === 'dobra' ? 1 : 0.7)} \cdot \frac{0{,}36 \cdot \sqrt{${tex(beton.fck)}}}{${tex(p.gammaC, 2)}}`,
    });
  }

  const lbrqd = (srednica / 4) * (sigmaSd / fbd);
  // Zagięty pręt opiera się o beton w łuku, ale tylko przy grubej otulinie z boku. Inaczej beton się tam rozłupie.
  const prog = warunki.zagiety ? 3 * srednica : srednica;
  const alfa1 = warunki.zagiety && warunki.cd !== undefined && warunki.cd > prog ? 0.7 : 1;
  const alfa2 = warunki.cd === undefined ? 1 : Math.min(1, Math.max(0.7, 1 - (0.15 * (warunki.cd - prog)) / srednica));
  const lbd = Math.max(alfa1 * alfa2 * lbrqd, 0.3 * lbrqd, 10 * srednica, 100);
  const a6 = alfa6(warunki.udzialZakladu ?? 1);
  const l0 = Math.max(alfa2 * a6 * lbrqd, 0.3 * a6 * lbrqd, 15 * srednica, 200);
  slad?.push(
    {
      symbol: 'l_{b,rqd}', punkt: '8.4.3(2) (8.3)', jednostka: 'mm', wynik: lbrqd,
      opis: 'Podstawowa długość, na której beton przejmuje całą siłę z pręta.',
      wzor: String.raw`l_{b,rqd} = \frac{\phi}{4} \cdot \frac{\sigma_{sd}}{f_{bd}}`,
      podstawienie: String.raw`\frac{${tex(srednica)}}{4} \cdot \frac{${tex(sigmaSd, 2)}}{${tex(fbd, 3)}}`,
    },
    {
      symbol: String.raw`\alpha_2`, punkt: '8.4.4(1), tabl. 8.2', jednostka: '', wynik: alfa2,
      opis: 'Grubsza otulina i większy odstęp prętów skracają zakotwienie, najwyżej o 30%.',
      wzor: String.raw`\alpha_2 = \min(1; \max(0{,}7; 1 - \frac{0{,}15 \cdot (c_d - \phi)}{\phi}))`,
      podstawienie: warunki.cd === undefined ? '1'
        : String.raw`\min(1; \max(0{,}7; 1 - \frac{0{,}15 \cdot (${tex(warunki.cd, 2)} - ${tex(prog)})}{${tex(srednica)}}))`,
    },
    ...(warunki.zagiety ? [{
      symbol: String.raw`\alpha_1`, punkt: '8.4.4(1), tabl. 8.2', jednostka: '', wynik: alfa1,
      opis: `Zagięcie skraca zakotwienie o 30% tylko wtedy, gdy z boku pręta jest ponad 3 średnice betonu, tu ${pl(prog)} mm. Jest ${pl(warunki.cd ?? 0)} mm.`,
      wzor: String.raw`\alpha_1 = 0{,}7 \text{ gdy } c_d > 3 \cdot \phi, \text{ inaczej } 1`, podstawienie: tex(alfa1),
    }] : []),
    {
      symbol: 'l_{bd}', punkt: '8.4.4(1) (8.4), (8.6)', jednostka: 'mm', wynik: lbd,
      opis: 'Obliczeniowa długość zakotwienia: tyle pręta musi wystawać poza miejsce, w którym jest potrzebny.',
      wzor: String.raw`l_{bd} = \max(${warunki.zagiety ? String.raw`\alpha_1 \cdot ` : ''}\alpha_2 \cdot l_{b,rqd}; 0{,}3 \cdot l_{b,rqd}; 10 \cdot \phi; 100)`,
      podstawienie: String.raw`\max(${warunki.zagiety ? String.raw`${tex(alfa1)} \cdot ` : ''}${tex(alfa2, 3)} \cdot ${tex(lbrqd)}; 0{,}3 \cdot ${tex(lbrqd)}; 10 \cdot ${tex(srednica)}; 100)`,
    },
    {
      symbol: 'l_0', punkt: '8.7.3(1) (8.10), (8.11)', jednostka: 'mm', wynik: l0,
      opis: 'Długość zakładu, gdyby pręty trzeba było połączyć na długości belki.',
      wzor: String.raw`l_0 = \max(\alpha_2 \cdot \alpha_6 \cdot l_{b,rqd}; 0{,}3 \cdot \alpha_6 \cdot l_{b,rqd}; 15 \cdot \phi; 200)`,
      podstawienie: String.raw`\max(${tex(alfa2, 3)} \cdot ${tex(a6, 2)} \cdot ${tex(lbrqd)}; 0{,}3 \cdot ${tex(a6, 2)} \cdot ${tex(lbrqd)}; 15 \cdot ${tex(srednica)}; 200)`,
    },
  );
  return { fbd, alfa: alfa1 * alfa2, lbrqd, lbd, l0 };
}

/** Warunki przyczepności wg rys. 8.2 dla pręta poziomego na wysokości `y` od spodu, mm. */
export const przyczepnoscPreta = (h: number, y: number): WarunkiZakotwienia['przyczepnosc'] =>
  h <= 250 || (h <= 600 ? y <= 250 : h - y >= 300) ? 'dobra' : 'zla';

/** Warunki zakotwienia każdej grupy prętów, indeks zgodny z `projekt.zbrojenie.prety`. */
export function warunkiGrup(model: Model): WarunkiZakotwienia[] {
  const { geometria, projekt } = model;
  const { h } = geometria;
  const { prety: grupy } = projekt.zbrojenie;
  return grupy.map((g, i) => {
    // Pręty grupy bocznej leżą jeden nad drugim, a najwyższy ma najgorsze warunki.
    const pret = model.prety[i]!.at(-1)!;
    const doBoku = (p: Pret) => Math.max(...zakresyZ(geometria, p.y, g.polozenie === 'bok' ? 'srodnik' : zasiegGrupy(g), 0)
      .map((o) => Math.min(p.z - o.od, o.do - p.z)));
    let cd = Math.min(...model.prety[i]!.map((p) => Math.min(doBoku(p), p.y, h - p.y) - p.srednica / 2));
    let cdZagietego = Math.min(...model.prety[i]!.map((p) => doBoku(p) - p.srednica / 2));
    grupy.forEach((inna, j) => {
      if (inna.odX >= g.doX || g.odX >= inna.doX) return;
      for (const a of model.prety[i]!) {
        for (const b of model.prety[j]!) {
          if (a === b) continue;
          const polowa = odstepWSwietle(a, b) / 2;
          cd = Math.min(cd, polowa);
          cdZagietego = Math.min(cdZagietego, polowa);
        }
      }
    });
    return { przyczepnosc: przyczepnoscPreta(h, pret.y), cd, cdZagietego };
  });
}

type Pret = Model['prety'][number][number];

export const odstepWSwietle = (a: Pret, b: Pret): number =>
  Math.hypot(a.y - b.y, a.z - b.z) - (a.srednica + b.srednica) / 2;

/** l_bd każdej grupy prętów przy pełnym wykorzystaniu stali, mm. */
export const zakotwieniaGrup = (model: Model): number[] => {
  const warunki = warunkiGrup(model);
  return model.projekt.zbrojenie.prety.map((g, i) => dlugoscZakotwienia(model, g.srednica, warunki[i]!).lbd);
};

/** Pręty strony rozciąganej sięgające co najmniej l_bd + d poza przekrój w obie strony, rys. 6.3, mm². Koniec belki jak w `udzialZakotwienia`. */
export function poleZaPrzekrojem(model: Model, sekcja: Model['sekcje'][number], strona: 'dol' | 'gora', lbd: readonly number[], d: number, x: number): number {
  let As = 0;
  for (const p of sekcja.prety) {
    if (polozeniePreta(model, p) === strona && siegaPoza(model.kawalki[p.indeksGrupy]!, x, (lbd[p.indeksGrupy]! + d) / 1000)) As += p.As;
  }
  return As;
}

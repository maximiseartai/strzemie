/** Śnieg na dachu wg PN-EN 1991-1-3 z załącznikiem krajowym NB. */
import { wgNormy, type KrokRachunku } from '@strzemie/silnik';
import type { TerenSniegu } from '@strzemie/uklady';
import { bryla, type DaneHali } from './dane.ts';
import { OPIS_TERENU_SNIEGU } from './tereny.ts';
import { pl, tex } from './zapis.ts';
import type { Czesc, Pasmo, Schemat } from './wynik.ts';

const NORMA = 'PN-EN 1991-1-3';

type StrefaSniegu = DaneHali['snieg']['strefa'];
type Cieplo = NonNullable<DaneHali['snieg']['cieplyDach']>;

/** Tablica NB.1: wzór od wysokości i najmniejsza wartość. W strefach 2 i 4 wysokość się nie liczy. */
const GRUNT: Record<StrefaSniegu, { sk: (A: number) => number; wzor: string; liczby: (A: string) => string; min: number }> = {
  1: { sk: (A) => 0.007 * A - 1.4, wzor: '0{,}007 \\cdot A - 1{,}4', liczby: (A) => `0{,}007 \\cdot ${A} - 1{,}4`, min: 0.7 },
  2: { sk: () => 0.9, wzor: '0{,}9', liczby: () => '0{,}9', min: 0.9 },
  3: { sk: (A) => 0.006 * A - 0.6, wzor: '0{,}006 \\cdot A - 0{,}6', liczby: (A) => `0{,}006 \\cdot ${A} - 0{,}6`, min: 1.2 },
  4: { sk: () => 1.6, wzor: '1{,}6', liczby: () => '1{,}6', min: 1.6 },
  5: { sk: (A) => 0.93 * Math.exp(0.00134 * A), wzor: '0{,}93 \\cdot e^{0{,}00134 \\cdot A}', liczby: (A) => `0{,}93 \\cdot e^{0{,}00134 \\cdot ${A}}`, min: 2 },
};

/** Tablica 5.1. */
const EKSPOZYCJA: Record<TerenSniegu, number> = { wystawiony: 0.8, normalny: 1, osloniety: 1.2 };

/** kN/m³, 6.2(2). */
const CIEZAR_SNIEGU = 2;
/** Do tego spadku stosujemy zaspy z 6.2, bo norma podaje je dla dachów prawie poziomych. Tę samą granicę ma dach płaski w normie wiatrowej. */
const PRAWIE_POZIOMY = 5;

/** s_k, kN/m². */
export function obciazenieGruntu(strefa: StrefaSniegu, A: number, slad?: KrokRachunku[]): number {
  const { sk, wzor, liczby, min } = GRUNT[strefa];
  const wynik = Math.max(sk(A), min);
  const stala = strefa === 2 || strefa === 4;
  slad?.push({
    symbol: 's_k', nazwa: 'Śnieg na gruncie', jednostka: 'kN/m²', wynik, punkt: `${NORMA}, tabl. NB.1`,
    opis: `Strefa ${strefa}. ${stala ? 'Wysokość nad poziomem morza nic tu nie zmienia.' : `A to wysokość nad poziomem morza w metrach. Mniej niż ${pl(min)} kN/m² wziąć nie wolno.`}`,
    wzor: stala ? `s_k = ${wzor}` : String.raw`s_k = \max(${wzor};\ ${tex(min)})`,
    podstawienie: stala ? liczby('') : String.raw`\max(${liczby(tex(A, 1))};\ ${tex(min)})`,
  });
  return wynik;
}

function wlasnyGrunt(sk: number, slad: KrokRachunku[]): number {
  slad.push({ symbol: 's_k', nazwa: 'Śnieg na gruncie', opis: 'Wartość własna, wpisana zamiast tablicy NB.1.', wzor: 's_k', podstawienie: tex(sk, 3), wynik: sk, jednostka: 'kN/m²', punkt: `${NORMA}, 4.1` });
  return sk;
}

/** C_t, wzór (NB.1). Dach ocieplony ma 1. */
export function wspolczynnikTermiczny(sk: number, cieplo?: Cieplo, slad?: KrokRachunku[]): number {
  const punkt = `${NORMA}, 5.2(8), NB1.8`;
  const bezZmniejszenia = !cieplo ? 'Dach zatrzymuje ciepło, więc śnieg się na nim nie topi.'
    : cieplo.U <= 1 ? 'Przez dach o U do 1 W/(m²K) ucieka za mało ciepła, żeby topiło śnieg.'
      : cieplo.U > 4.5 ? 'Wzór załącznika kończy się na U = 4,5 W/(m²K), więc śniegu nie zmniejszamy.'
        : cieplo.temperatura <= 5 ? 'Pod dachem jest najwyżej 5 °C, więc śnieg się nie topi.' : null;
  if (bezZmniejszenia !== null || !cieplo) {
    slad?.push({ symbol: 'C_t', nazwa: 'Współczynnik termiczny', opis: bezZmniejszenia ?? '', wzor: 'C_t = 1', podstawienie: '1', wynik: 1, jednostka: '', punkt });
    return 1;
  }
  const t = Math.min(cieplo.temperatura, 18);
  const kat = 57.3 * (0.4 * cieplo.U - 0.1);
  const wynik = 1 - 0.054 * (sk / 3.5) ** 0.25 * (t - 5) * Math.sin((kat * Math.PI) / 180) ** 0.25;
  slad?.push({
    symbol: 'C_t', nazwa: 'Współczynnik termiczny', wynik, jednostka: '', punkt: `${punkt} (NB.1)`,
    opis: 'Ciepło z hali topi śnieg na dachu. Norma każe tę ulgę dobrze rozważyć, bo hala może kiedyś stać nieogrzewana. Temperatura liczy się najwyżej do 18 °C.',
    wzor: String.raw`C_t = 1 - 0{,}054 \cdot \left(\frac{s_k}{3{,}5}\right)^{0{,}25} \cdot (t_i - 5) \cdot \left\{\sin[57{,}3 \cdot (0{,}4 \cdot U - 0{,}1)]\right\}^{0{,}25}`,
    podstawienie: String.raw`1 - 0{,}054 \cdot \left(\frac{${tex(sk)}}{3{,}5}\right)^{0{,}25} \cdot (${tex(t, 1)} - 5) \cdot \left\{\sin[57{,}3 \cdot (0{,}4 \cdot ${tex(cieplo.U)} - 0{,}1)]\right\}^{0{,}25}`,
  });
  return wynik;
}

/** μ₁ z tablicy 5.2. @param przeszkoda attyka albo bariera, która nie pozwala śniegowi się zsunąć */
export function ksztaltDachu(spadek: number, przeszkoda: boolean, slad?: KrokRachunku[]): number {
  const zTablicy = spadek <= 30 ? 0.8 : spadek < 60 ? (0.8 * (60 - spadek)) / 30 : 0;
  const wynik = przeszkoda ? Math.max(zTablicy, 0.8) : zTablicy;
  const stromy = spadek > 30;
  slad?.push({
    symbol: String.raw`\mu_1`, nazwa: 'Współczynnik kształtu dachu', wynik, jednostka: '', punkt: `${NORMA}, 5.3.2, tabl. 5.2`,
    opis: !stromy ? 'Na dachu do 30° zostaje 80% śniegu z gruntu.'
      : przeszkoda ? 'Śnieg nie zsunie się przez attykę, więc współczynnik nie maleje poniżej 0,8.' : 'Z dachu stromszego niż 30° śnieg się zsuwa, a od 60° nie zostaje nic.',
    wzor: !stromy ? String.raw`\mu_1 = 0{,}8` : przeszkoda ? String.raw`\mu_1 \geq 0{,}8` : spadek < 60 ? String.raw`\mu_1 = \frac{0{,}8 \cdot (60 - \alpha)}{30}` : String.raw`\mu_1 = 0`,
    podstawienie: stromy && !przeszkoda && spadek < 60 ? String.raw`\frac{0{,}8 \cdot (60 - ${tex(spadek)})}{30}` : tex(wynik),
  });
  return wynik;
}

/** Zaspa przy attyce: największy współczynnik i długość, 6.2(2). null = zaspa nie jest większa od równego śniegu. */
export function zaspa(attyka: number, sk: number, mi1: number, slad?: KrokRachunku[]): { mi2: number; ls: number } | null {
  const mi2 = Math.min(2, Math.max(0.8, (CIEZAR_SNIEGU * attyka) / sk));
  if (mi2 <= mi1) return null;
  const ls = Math.min(15, Math.max(5, 2 * attyka));
  slad?.push({
    symbol: String.raw`\mu_2`, nazwa: 'Zaspa przy attyce', wynik: mi2, jednostka: '', punkt: `${NORMA}, 6.2(2) (6.1) i (6.2)`,
    opis: 'Wiatr nawiewa śnieg pod attykę o wysokości h. Śnieg waży 2 kN/m³, a współczynnik mieści się między 0,8 i 2.',
    wzor: String.raw`\mu_2 = \frac{\gamma \cdot h}{s_k},\quad 0{,}8 \leq \mu_2 \leq 2`, podstawienie: String.raw`\frac{2 \cdot ${tex(attyka)}}{${tex(sk)}}`,
  }, {
    symbol: 'l_s', nazwa: 'Długość zaspy', wynik: ls, jednostka: 'm', punkt: `${NORMA}, 6.2(2) (6.3)`,
    opis: 'Na tej długości zaspa maleje do zwykłego śniegu. Najmniej 5 m, najwięcej 15 m.',
    wzor: String.raw`l_s = 2 \cdot h,\quad 5 \leq l_s \leq 15`, podstawienie: String.raw`2 \cdot ${tex(attyka)}`,
  });
  return { mi2, ls };
}

/** Średni współczynnik na pasmie, z którego zbiera rama, gdy zaspy leżą przy obu ścianach szczytowych. */
function sredniaZaspy([od, dokad]: readonly [number, number], dlugosc: number, mi1: number, { mi2, ls }: { mi2: number; ls: number }): number {
  /** Pole pod wykresem współczynnika od szczytu do odległości `t`. */
  const pole = (t: number) => { const z = Math.min(t, ls); return mi1 * t + (mi2 - mi1) * (z - (z * z) / (2 * ls)); };
  const polowa = dlugosc / 2;
  const blizsza = pole(Math.min(dokad, polowa)) - pole(Math.min(od, polowa));
  const dalsza = pole(Math.min(dlugosc - od, polowa)) - pole(Math.min(dlugosc - dokad, polowa));
  return (blizsza + dalsza) / (dokad - od);
}

export function policzSnieg(dane: DaneHali): Czesc {
  const { snieg, hala, wysokoscNpm: A } = dane;
  const b = bryla(dane);
  const d = b.rozpietosc;
  const kroki: KrokRachunku[] = [];
  const uwagi: string[] = [];

  const sk = snieg.wlasneSk === undefined ? obciazenieGruntu(snieg.strefa, A, kroki) : wlasnyGrunt(snieg.wlasneSk, kroki);
  const Ce = EKSPOZYCJA[snieg.teren];
  kroki.push({ symbol: 'C_e', nazwa: 'Współczynnik ekspozycji', opis: OPIS_TERENU_SNIEGU[snieg.teren].opis, wzor: String.raw`C_e`, podstawienie: tex(Ce), wynik: Ce, jednostka: '', punkt: `${NORMA}, 5.2(7), tabl. 5.1` });
  const Ct = wspolczynnikTermiczny(sk, snieg.cieplyDach, kroki);
  const mi1 = ksztaltDachu(b.spadek, b.attyka > 0, kroki);
  const naDachu = Ce * Ct * sk;
  kroki.push({
    symbol: 's', nazwa: 'Śnieg na dachu', wynik: mi1 * naDachu, jednostka: 'kN/m²', punkt: `${NORMA}, 5.2(3) (5.1)`, opis: 'Obciążenie na metr kwadratowy rzutu dachu, pionowo w dół.',
    wzor: String.raw`s = \mu_1 \cdot C_e \cdot C_t \cdot s_k`, podstawienie: String.raw`${tex(mi1)} \cdot ${tex(Ce)} \cdot ${tex(Ct, 3)} \cdot ${tex(sk, 3)}`,
  }, {
    symbol: 'a', nazwa: 'Szerokość, z której zbiera rama', wynik: b.a, jednostka: 'm', punkt: '', opis: 'Po pół odległości do sąsiednich ram. Rama skrajna zbiera tylko z jednej strony.',
    wzor: 'a = y_2 - y_1', podstawienie: `${tex(b.pasmo[1])} - ${tex(b.pasmo[0])}`,
  });

  const schematy: Schemat[] = [];
  const dzialanie = A > 1000 ? 'sniegGory' : 'snieg';
  const metr = (mi: number) => mi * naDachu * b.a;
  const krok = (opis: string, symbol: string, mi: number, coMi: string, liczbaMi = tex(mi, 3)): KrokRachunku => ({
    symbol, opis, wynik: metr(mi), jednostka: 'kN/m', punkt: `${NORMA}, 5.2(3) (5.1)`,
    wzor: String.raw`${symbol} = ${coMi} \cdot C_e \cdot C_t \cdot s_k \cdot a`, podstawienie: String.raw`${liczbaMi} \cdot ${tex(Ce)} \cdot ${tex(Ct, 3)} \cdot ${tex(sk, 3)} \cdot ${tex(b.a)}`,
  });
  const dodaj = (nazwa: string, pasma: Omit<Pasmo, 'powierzchnia'>[], ...swoje: KrokRachunku[]) => {
    const id = `SN${schematy.length + 1}`;
    schematy.push({ id, nazwa, grupa: 'snieg', dzialanie, pasma: pasma.map((p) => ({ powierzchnia: 'dach', ...p })), kroki: wgNormy(null, swoje) });
  };
  const rowne = (od: number, dokad: number, pole: string, mi: number) => ({ pole, od, do: dokad, q1: metr(mi), q2: metr(mi) });

  if (mi1 > 0) {
    const pelny = krok('Pełny śnieg.', 'q', mi1, String.raw`\mu_1`);
    if (hala.dach.rodzaj === 'dwuspadowy') {
      const pol = krok('Połowa śniegu na jednej połaci, bo drugą część wiatr zwiał albo przeniósł.', String.raw`q_{0{,}5}`, mi1 / 2, String.raw`0{,}5 \cdot \mu_1`, String.raw`0{,}5 \cdot ${tex(mi1, 3)}`);
      const uklad = (nazwa: string, lewa: number, prawa: number, ...swoje: KrokRachunku[]) =>
        dodaj(nazwa, [rowne(0, d / 2, lewa === 1 ? 'μ₁' : '0,5 μ₁', lewa * mi1), rowne(d / 2, d, prawa === 1 ? 'μ₁' : '0,5 μ₁', prawa * mi1)], ...swoje);
      uklad('Śnieg równy', 1, 1, pelny);
      uklad('Śnieg, z lewej połowa', 0.5, 1, pelny, pol);
      uklad('Śnieg, z prawej połowa', 1, 0.5, pelny, pol);
    } else {
      dodaj('Śnieg równy', [rowne(0, d, 'μ₁', mi1)], pelny);
    }
  } else {
    uwagi.push('Z dachu od 60° śnieg się zsuwa, więc nie ma schematów śniegu.');
  }

  if (b.attyka > 0) {
    if (b.spadek > PRAWIE_POZIOMY) {
      uwagi.push(`Zaspy przy attyce nie policzono. Wzór z 6.2 jest dla dachów prawie poziomych, a ten ma ${pl(b.spadek, 1)}°.`);
    } else {
      const z = zaspa(b.attyka, sk, mi1, kroki);
      if (z) {
        const { mi2, ls } = z;
        // Na wąskim dachu zaspy spotykają się w środku, zanim zdążą opaść do zwykłego śniegu.
        const zasieg = Math.min(ls, d / 2);
        const naKoncu = mi2 - ((mi2 - mi1) * zasieg) / ls;
        dodaj('Zaspy przy attykach', [
          { pole: 'μ₂', od: 0, do: zasieg, q1: metr(mi2), q2: metr(naKoncu) },
          ...(d - 2 * zasieg > 1e-9 ? [rowne(zasieg, d - zasieg, 'μ₁', mi1)] : []),
          { pole: 'μ₂', od: d - zasieg, do: d, q1: metr(naKoncu), q2: metr(mi2) },
        ], krok('Przy samej attyce. Dalej maleje liniowo.', String.raw`q_{\mu 2}`, mi2, String.raw`\mu_2`), krok('Między zaspami.', 'q', mi1, String.raw`\mu_1`));
        const srednia = sredniaZaspy(b.pasmo, b.dlugosc, mi1, z);
        if (srednia > mi1 + 1e-9) {
          dodaj('Zaspa przy attyce szczytowej', [rowne(0, d, 'μ₂', srednia)],
            krok('Rama stoi w zaspie przy ścianie szczytowej. Współczynnik jest średnią z pasma, z którego zbiera.', String.raw`q_{sr}`, srednia, String.raw`\mu_{sr}`));
        }
      }
    }
  }
  if (snieg.strefa === 4 || A > 300) uwagi.push('Nawisu śniegu za krawędzią dachu nie policzono (6.3). Załącznik każe go sprawdzać w strefie 4 i powyżej 300 m n.p.m., gdy dach wystaje poza ściany.');
  return { ok: true, schematy, rozdzialy: [{ tytul: 'Śnieg na dachu', kroki: wgNormy(null, kroki) }], uwagi };
}

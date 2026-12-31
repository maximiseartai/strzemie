/** Naprężenia w jednym punkcie przekroju z klocków, krok po kroku: σ od wszystkich sił, τ od siły poprzecznej, τ od skręcania i naprężenie zredukowane. */
import { ostatni } from '../krotki.ts';
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { osieGlowne } from './klocki-kroki.ts';
import type { XY } from './kontur.ts';
import { poleKlockow, wypadkoweTau, type PrzekrojKlockow, type SilyKlockow } from './naprezenia-klockow.ts';
import { nadLinia } from './pasma-klockow.ts';
import { skrecanieKlockow } from './scinanie-klockow.ts';
import { naprezenieHubera, naprezenieTreski } from './wytezenie.ts';
import { miejscaDlaCyfr, pl, texKrotko } from '../zapis.ts';

/** Cztery cyfry znaczące, tyle ile na kartce. */
const t = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 6));

const wNawiasie = (v: number): string => (v < 0 ? `(${t(v)})` : t(v));

/** Wymiary prostokąta z jednego nieobróconego klocka: szerokość i wysokość, mm. */
function prostokat({ klocki }: PrzekrojKlockow): { b: number; h: number } | null {
  const [k, ...reszta] = klocki;

  if (!k || reszta.length > 0 || k.ksztalt.rodzaj !== 'prostokat' || k.obrot % 90 !== 0) return null;

  return Math.abs(k.obrot % 180) === 90 ? { b: k.ksztalt.h, h: k.ksztalt.b } : { b: k.ksztalt.b, h: k.ksztalt.h };
}

/** W centymetrach i kN: 1 kN/cm² to 10 MPa. @returns null = w tym miejscu nie ma materiału */
export function krokiPunktuKlockow(p: PrzekrojKlockow, sily: SilyKlockow, q: XY): Krok[] | null {
  const s = poleKlockow(p, sily)(q);

  if (!s) return null;
  const wspolne = { ...Z_MECHANIKI, jednostka: 'MPa' };
  const [tauV, tauS, tau] = [wypadkoweTau({ tau: s.odSily }), Math.hypot(s.odSkrecania.x, s.odSkrecania.y), wypadkoweTau(s)];
  const jestV = sily.V !== 0 || sily.Vbok !== 0;
  const { Ms = 0 } = sily;
  const jestMs = Ms !== 0;

  return [
    { ...wspolne, ...krokSigma(p, sily, q), wynik: s.sigma },
    ...(jestV ? [{ ...wspolne, ...krokOdSily(p, sily, q, s.odSily), wynik: tauV }] : []),
    ...(jestMs ? krokiSkrecania(p, Ms, q, tauS).map((k) => ({ ...wspolne, ...k })) : []),
    ...(jestV && jestMs ? [{
      ...wspolne, symbol: '\\tau', nazwa: 'Naprężenie styczne razem', opis: 'Z jednej strony przekroju skręcanie dodaje się do siły poprzecznej, a z drugiej ją odejmuje, więc składają się ze znakiem, osobno w pionie i w poziomie.', wynik: tau,
      wzor: '\\tau = \\sqrt{(\\tau_{V,z} + \\tau_{s,z})^2 + (\\tau_{V,y} + \\tau_{s,y})^2}', podstawienie: `\\sqrt{(${t(s.odSily.y ?? 0)} + ${wNawiasie(s.odSkrecania.y)})^2 + (${t(s.odSily.x ?? 0)} + ${wNawiasie(s.odSkrecania.x)})^2}`,
    }] : []),
    { ...wspolne, symbol: '\\sigma_H', nazwa: 'Naprężenie zredukowane, Huber', opis: 'Jedno rozciąganie, tak samo groźne jak σ i τ razem.', wzor: '\\sigma_H = \\sqrt{\\sigma^2 + 3\\tau^2}', podstawienie: `\\sqrt{${wNawiasie(s.sigma)}^2 + 3 \\cdot ${t(tau)}^2}`, wynik: naprezenieHubera(s.sigma, tau) },
    { ...wspolne, symbol: '\\sigma_T', nazwa: 'Naprężenie zredukowane, Treska', opis: 'To samo według hipotezy największych naprężeń stycznych. Jest nie mniejsze niż u Hubera.', wzor: '\\sigma_T = \\sqrt{\\sigma^2 + 4\\tau^2}', podstawienie: `\\sqrt{${wNawiasie(s.sigma)}^2 + 4 \\cdot ${t(tau)}^2}`, wynik: naprezenieTreski(s.sigma, tau) },
  ];
}

type Tresc = Pick<Krok, 'symbol' | 'opis' | 'wzor' | 'podstawienie'> & { nazwa: string };

/** Człony, których nie ma w siłach, nie zaśmiecają wzoru. */
function krokSigma(p: PrzekrojKlockow, { N, M, Mbok }: SilyKlockow, q: XY): Tresc {
  const [y, z] = [(q.x - p.x) / 10, (q.y - p.y) / 10];
  const glowne = p.Ixy !== 0;
  const { I1, I2, kat } = osieGlowne(p);
  const [c, s] = [Math.cos((kat * Math.PI) / 180), Math.sin((kat * Math.PI) / 180)];
  // W przekroju bez osi symetrii momenty i położenie punktu rzutuje się na osie główne.
  const [Ma, Ia, a, nA, la] = glowne ? [c * M - s * Mbok, I1, c * z - s * y, '1', '\\eta_2'] as const : [M, p.Ix, z, 'y', 'z'] as const;
  const [Mb, Ib, b, nB, lb] = glowne ? [s * M + c * Mbok, I2, c * y + s * z, '2', '\\eta_1'] as const : [Mbok, p.Iy, y, 'z', 'y'] as const;

  const czlony = [
    ...(N !== 0 ? [{ wzor: '\\frac{N}{A}', liczby: `\\frac{${t(N)}}{${t(p.A / 100)}}` }] : []),
    ...(Math.abs(Ma) > 1e-12 ? [{ wzor: `- \\frac{M_${nA}}{I_${nA}}\\,${la}`, liczby: `- \\frac{${t(100 * Ma)}}{${t(Ia / 1e4)}} \\cdot ${wNawiasie(a)}` }] : []),
    ...(Math.abs(Mb) > 1e-12 ? [{ wzor: `- \\frac{M_${nB}}{I_${nB}}\\,${lb}`, liczby: `- \\frac{${t(100 * Mb)}}{${t(Ib / 1e4)}} \\cdot ${wNawiasie(b)}` }] : []),
  ];

  return {
    symbol: '\\sigma', nazwa: 'Naprężenie normalne',
    opis: `${glowne ? 'Oś 1 i 2 to osie główne, a η to odległości punktu mierzone wzdłuż nich od środka ciężkości.' : 'y i z to położenie punktu względem środka ciężkości, w prawo i w górę.'} Dodatni moment w pionie rozciąga dół, a dodatni w bok lewą stronę. 1 kN/cm² to 10 MPa.`,
    wzor: `\\sigma = ${czlony.map((v) => v.wzor).join(' ') || '0'}`, podstawienie: czlony.length > 0 ? `10 \\cdot \\left(${czlony.map((v) => v.liczby).join(' ')}\\right)` : '0',
  };
}

const W_NAROZU = 'W wolnym narożu naprężenie musiałoby iść wzdłuż dwóch ścianek naraz, więc jest zerem.';

function krokOdSily(p: PrzekrojKlockow, { V, Vbok }: SilyKlockow, q: XY, odSily: { x: number | null; y: number | null }): Tresc {
  const baza = { symbol: '\\tau_V', nazwa: 'Naprężenie od siły poprzecznej', opis: 'S to moment statyczny części nad punktem, a b to szerokość materiału na jego wysokości.' };
  const wolno = p.dozwoloneScinanie(q);

  if (!wolno.x && !wolno.y) return { ...baza, opis: W_NAROZU, wzor: '\\tau_V = 0', podstawienie: '0' };

  if (wolno.y && Vbok === 0 && p.Ixy === 0 && Math.abs(odSily.x ?? 0) < 1e-9) {
    const o = nadLinia(p.obszar, q.y, q.y < ostatni(p.obszar.pasma).y1);
    const b = o.ciecie.reduce((s, c) => s + c.do - c.od, 0);
    const S = Math.abs(o.calki.Sy - o.calki.A * p.y);

    if (b > 1e-3) return { ...baza, wzor: '\\tau_V = \\frac{V\\,S}{I_y\\,b}', podstawienie: `10 \\cdot \\frac{${t(Math.abs(V))} \\cdot ${t(S / 1e3)}}{${t(p.Ix / 1e4)} \\cdot ${t(b / 10)}}` };
  }

  return { ...baza, opis: `Każda siła daje naprężenie w swoim kierunku ze wzoru V·S/(I·b), a w półce także wzdłuż niej.${wolno.x && wolno.y ? '' : ' Punkt leży na wolnej ściance, więc zostaje tylko naprężenie wzdłuż niej.'}`, wzor: '\\tau_V = \\sqrt{\\tau_{V,z}^2 + \\tau_{V,y}^2}', podstawienie: `\\sqrt{${wNawiasie(odSily.y ?? 0)}^2 + ${wNawiasie(odSily.x ?? 0)}^2}` };
}

/** W prostokącie wskaźnik ma wzór z tablic: α przy dłuższym boku i γ przy krótszym. Gdzie indziej naprężenie podaje funkcja naprężeń Prandtla. */
function krokiSkrecania(p: PrzekrojKlockow, Ms: number, q: XY, tauS: number): (Tresc & { wynik: number; jednostka?: string })[] {
  const s = skrecanieKlockow(p);
  const baza = { symbol: '\\tau_s', nazwa: 'Naprężenie od skręcania' };

  if (!s) return [{ ...baza, opis: 'Przekroju w kilku kawałkach albo z klocków, które na siebie zachodzą, nie da się tak policzyć.', wzor: '\\tau_s = 0', podstawienie: '0', wynik: 0 }];
  const wolno = p.dozwoloneScinanie(q);

  if (!wolno.x && !wolno.y) return [{ ...baza, opis: W_NAROZU, wzor: '\\tau_s = 0', podstawienie: '0', wynik: 0 }];
  const M = t(Math.abs(100 * Ms));
  const r = prostokat(p);

  if (r) {
    const [krotszy, dluzszy] = [Math.min(r.b, r.h), Math.max(r.b, r.h)];
    const poziomy = r.b > r.h;
    const srodek = (kierunek: 'dluzszy' | 'krotszy') => s.tau((kierunek === 'dluzszy') === poziomy ? { x: p.x, y: p.y + r.h / 2 } : { x: p.x + r.b / 2, y: p.y });

    const wSrodku = (kierunek: 'dluzszy' | 'krotszy'): number => {
      const { x, y } = srodek(kierunek);

      return Math.hypot(x, y);
    };

    const tauDl = wSrodku('dluzszy');
    const alfa = 1 / (tauDl * dluzszy * krotszy ** 2);
    const gamma = wSrodku('krotszy') / tauDl;
    const [dx, dy] = [Math.abs(q.x - p.x), Math.abs(q.y - p.y)];
    const [wzdluz, wPoprzek] = poziomy ? [dx, dy] : [dy, dx];
    const blisko = (a: number, b: number) => Math.abs(a - b) < 1e-3 * dluzszy;
    const wskaznik = { symbol: 'W_s', nazwa: 'Wskaźnik na skręcanie', opis: `h to dłuższy bok, b krótszy, a α zależy od ich stosunku. Dla h/b = ${pl(dluzszy / krotszy, 2)} jest to ${pl(alfa, 3)}.`, jednostka: 'cm³', wzor: 'W_s = \\alpha\\,h\\,b^2', podstawienie: `${t(alfa)} \\cdot ${t(dluzszy / 10)} \\cdot ${t(krotszy / 10)}^2`, wynik: (alfa * dluzszy * krotszy ** 2) / 1e3 };

    if (blisko(wzdluz, 0) && blisko(wPoprzek, krotszy / 2)) return [wskaznik, { ...baza, opis: 'W środku dłuższego boku jest największe.', wzor: '\\tau_s = \\frac{M_s}{W_s}', podstawienie: `10 \\cdot \\frac{${M}}{${t(wskaznik.wynik)}}`, wynik: tauS }];

    if (blisko(wzdluz, dluzszy / 2) && blisko(wPoprzek, 0)) return [wskaznik, { ...baza, opis: 'W środku krótszego boku jest γ razy mniejsze niż w środku dłuższego.', wzor: '\\tau_s = \\gamma\\,\\frac{M_s}{W_s}', podstawienie: `10 \\cdot ${t(gamma)} \\cdot \\frac{${M}}{${t(wskaznik.wynik)}}`, wynik: tauS }];
  }

  const d = (Math.hypot(s.tau(q).x, s.tau(q).y) * s.J) / 10;

  return [{ ...baza, opis: 'Iₛ to moment bezwładności na skręcanie. Na powierzchni cienkiej ścianki δ to jej grubość, a w innych miejscach liczy ją program z funkcji naprężeń.', wzor: '\\tau_s = \\frac{M_s}{I_s}\\,\\delta', podstawienie: `10 \\cdot \\frac{${M}}{${t(s.J / 1e4)}} \\cdot ${t(d)}`, wynik: tauS }];
}

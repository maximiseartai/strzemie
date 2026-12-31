import { bezResztek, najwiekszyModul, wyboczenie, type Uklad, type Wyboczenie, type ZUwagami } from '@strzemie/uklady';
import { iloczyn2 } from './kartka.ts';
import { rozwiaz } from './metodaSil.ts';
import { metodaPrzemieszczen, type MetodaPrzemieszczen, type PretMetody, type StanMetody } from './metodaPrzemieszczen.ts';
import { funkcjePreta, type FunkcjaPreta } from './pretSciskany.ts';
import { mnoznikiPrzyczyn } from './zadanie.ts';
import { czteryCyfry } from './zapis.ts';

export interface PretStatecznosci extends Pick<PretMetody, 'nr' | 'id' | 'konce' | 'L' | 'EI' | 'typ'> {
  krotnoscP: number;
  nu2PrzezLambda2: number;
  nu2Krytyczne: number;
  dlugoscWyboczeniowa: number | null;
}

export interface WyrazStatecznosci {
  razyEI: number;
  funkcja: FunkcjaPreta | null;
  pret: number | null;
}

export interface WspolczynnikStatecznosci {
  wyrazy: WyrazStatecznosci[];
  razyLambda2EI: number;
}

export interface Statecznosc extends ZUwagami {
  metoda: MetodaPrzemieszczen;
  EI: number;
  prety: PretStatecznosci[];
  wspolczynniki: WspolczynnikStatecznosci[][];
  mnoznikKrytyczny: number;
  lambda2Krytyczne: number;
  wybaczaSie: 'węzły się przesuwają albo obracają' | 'pręt między węzłami';
  z: number[];
  postac: NonNullable<Wyboczenie['postac']>;
  mnoznikDokladny: number;
}

export type WynikStatecznosci = { ok: true; statecznosc: Statecznosc } | { ok: false; powod: string };

const ZNIKOMA = 1e-9;

const ROZBIEZNOSC = 0.02;

type Obroty = readonly [od: number, dokad: number];

const wzgledemCieciwy = (p: PretMetody, s: StanMetody): Obroty => [s.fi[p.od]! - s.ruch.psi[p.nr]!, s.fi[p.do]! - s.ruch.psi[p.nr]!];

function zamocowanieWspornika(p: PretMetody, prety: readonly PretMetody[]): number {
  return prety.some((q) => q.nr !== p.nr && (q.od === p.od || q.do === p.od)) ? p.od : p.do;
}

function wyrazyPreta(p: PretMetody, prety: readonly PretMetody[], a: StanMetody, b: StanMetody): { funkcja: FunkcjaPreta; razyEIprzezL: number }[] {
  const [i, k] = [wzgledemCieciwy(p, a), wzgledemCieciwy(p, b)];

  if (p.typ === 'przegubowy') return [];

  if (p.typ === 'wspornik') {
    const wezel = zamocowanieWspornika(p, prety);

    return [{ funkcja: 'κ', razyEIprzezL: a.fi[wezel]! * b.fi[wezel]! }];
  }

  if (p.typ === 'przegubDo') return [{ funkcja: 'α″', razyEIprzezL: i[0] * k[0] }];

  if (p.typ === 'przegubOd') return [{ funkcja: 'α″', razyEIprzezL: i[1] * k[1] }];

  const [alfa, beta] = [i[0] * k[0] + i[1] * k[1], i[0] * k[1] + i[1] * k[0]];

  if (Math.abs(alfa - beta) < ZNIKOMA * Math.max(Math.abs(alfa), Math.abs(beta))) return [{ funkcja: 'γ′', razyEIprzezL: alfa }];

  return [{ funkcja: 'α′', razyEIprzezL: alfa }, { funkcja: 'β′', razyEIprzezL: beta }];
}

function wspolczynnik(m: MetodaPrzemieszczen, prety: readonly PretStatecznosci[], i: number, k: number): WspolczynnikStatecznosci {
  const [a, b] = [m.jednostkowe[i]!, m.jednostkowe[k]!];
  const zFunkcja: WyrazStatecznosci[] = [];
  let [stala, razyLambda2EI] = [0, 0];

  for (const p of m.prety) {
    const { krotnoscP } = prety[p.nr]!;

    for (const { funkcja, razyEIprzezL } of wyrazyPreta(p, m.prety, a, b)) {
      const razyEI = (razyEIprzezL * p.EI) / p.L / m.EI;

      if (Math.abs(razyEI) < ZNIKOMA) continue;

      if (krotnoscP === 0) stala += razyEI * funkcjePreta(0)[funkcja];
      else zFunkcja.push({ razyEI, funkcja, pret: p.nr });
    }

    razyLambda2EI -= krotnoscP * p.L * a.ruch.psi[p.nr]! * b.ruch.psi[p.nr]!;
  }

  for (const { wezel, kierunek, k: sztywnosc } of m.sprezyny) {
    const ruch = (s: StanMetody) => (kierunek ? iloczyn2(s.ruch.wezly[wezel]!, kierunek) : s.fi[wezel]!);
    stala += (sztywnosc * ruch(a) * ruch(b)) / m.EI;
  }

  return { razyLambda2EI, wyrazy: [...(Math.abs(stala) < ZNIKOMA ? [] : [{ razyEI: stala, funkcja: null, pret: null }]), ...zFunkcja] };
}

type DaneMacierzy = Pick<Statecznosc, 'EI' | 'prety' | 'wspolczynniki'>;

export const lambda2Przy = ({ EI }: Pick<Statecznosc, 'EI'>, mnoznik: number): number => mnoznik / EI;

export function wartoscWspolczynnika({ prety }: Pick<Statecznosc, 'prety'>, { wyrazy, razyLambda2EI }: WspolczynnikStatecznosci, lambda2: number): number {
  return wyrazy.reduce((suma, { razyEI, funkcja, pret }) => suma + razyEI * (funkcja && pret !== null ? funkcjePreta(prety[pret]!.nu2PrzezLambda2 * lambda2)[funkcja] : 1), razyLambda2EI * lambda2);
}

export const macierzStatecznosci = (s: DaneMacierzy, lambda2: number): number[][] => s.wspolczynniki.map((wiersz) => wiersz.map((r) => wartoscWspolczynnika(s, r, lambda2)));

function ujemneNaPrzekatnej(macierz: readonly (readonly number[])[]): number {
  const A = macierz.map((wiersz) => [...wiersz]);
  let ujemne = 0;

  for (let k = 0; k < A.length; k++) {
    const glowny = A[k]![k]! || Number.EPSILON;

    if (glowny < 0) ujemne++;

    for (let i = k + 1; i < A.length; i++) {
      const c = A[i]![k]! / glowny;

      for (let j = k; j < A.length; j++) A[i]![j]! -= c * A[k]![j]!;
    }
  }

  return ujemne;
}

function postaciPretaZZablokowanymiKoncami({ typ }: PretStatecznosci, nu2: number): number {
  if (nu2 <= 0) return 0;

  const nu = Math.sqrt(nu2);
  const f = funkcjePreta(nu2);
  const przegubowego = Math.floor(nu / Math.PI);

  if (typ === 'wspornik') return Math.floor(nu / Math.PI + 0.5);

  if (typ === 'przegubowy') return przegubowego;

  if (typ === 'utwierdzony') return przegubowego - Number(f['γ′'] < 0) - Number(f['α′'] - f['β′'] < 0);

  return przegubowego - Number(f['α″'] < 0);
}

const postaciWPretach = ({ prety }: DaneMacierzy, lambda2: number): number => prety.reduce((suma, p) => suma + postaciPretaZZablokowanymiKoncami(p, p.nu2PrzezLambda2 * lambda2), 0);

const PRZEKROJ_POSZUKIWAN = 200;

function lambda2Krytyczne(s: DaneMacierzy): number {
  const minelo = (lambda2: number) => ujemneNaPrzekatnej(macierzStatecznosci(s, lambda2)) + postaciWPretach(s, lambda2);
  const sciskane = s.prety.flatMap((p) => (p.nu2PrzezLambda2 > 0 ? [p.nu2PrzezLambda2] : []));
  let [dol, gora] = [0, (4.01 * Math.PI ** 2) / Math.max(...sciskane)];

  for (let i = 0; i < PRZEKROJ_POSZUKIWAN && gora - dol > 1e-14 * gora; i++) {
    const srodek = (dol + gora) / 2;

    if (minelo(srodek) > 0) gora = srodek;
    else dol = srodek;
  }

  return (dol + gora) / 2;
}

function postacWezlow(s: DaneMacierzy, lambda2: number): number[] {
  const n = s.wspolczynniki.length;
  const macierz = macierzStatecznosci(s, lambda2 * (1 - 1e-9));
  let z = Array.from({ length: n }, (_, i) => 1 + 0.37 * i);

  for (let krok = 0; krok < 4; krok++) {
    z = rozwiaz(macierz, z);
    const najwieksza = z.reduce((naj, v) => (Math.abs(v) > Math.abs(naj) ? v : naj), 0);
    z = z.map((v) => v / najwieksza);
  }

  const czyste = z.map((v) => bezResztek(v, 1));
  const pierwsza = czyste.find((v) => v !== 0) ?? 1;

  return czyste.map((v) => v / pierwsza);
}

export function statecznosc(zadany: Uklad): WynikStatecznosci {
  const wynik = metodaPrzemieszczen(zadany);

  if (!wynik.ok) return wynik;

  const { metoda } = wynik;
  const dokladnie = wyboczenie(metoda.wprost, mnoznikiPrzyczyn(metoda.wprost, ['sily']), { elementy: [] });

  const powod = dokladnie.uwagi.map((u) => u.tresc).join(' ') || 'Żaden pręt nie jest ściskany, więc nic się nie wyboczy. Dodaj siłę, która ściska słup.';

  if (dokladnie.mnoznik === null || dokladnie.postac === null) return { ok: false, powod };

  const najwieksza = najwiekszyModul(dokladnie.N);

  const bezKrytycznych = metoda.prety.map((p) => {
    const krotnoscP = 0 - bezResztek(dokladnie.N[p.nr]!, najwieksza);

    return { nr: p.nr, id: p.id, konce: p.konce, L: p.L, EI: p.EI, typ: p.typ, krotnoscP, nu2PrzezLambda2: (krotnoscP * p.L ** 2 * metoda.EI) / p.EI, nu2Krytyczne: 0, dlugoscWyboczeniowa: null };
  });

  const n = metoda.niewiadome.length;
  const numery = Array.from({ length: n }, (_, i) => i);
  const dane: DaneMacierzy = { EI: metoda.EI, prety: bezKrytycznych, wspolczynniki: numery.map((i) => numery.map((k) => wspolczynnik(metoda, bezKrytycznych, i, k))) };
  const lambda2 = lambda2Krytyczne(dane);
  const mnoznikKrytyczny = lambda2 * metoda.EI;

  if (Math.abs(mnoznikKrytyczny / dokladnie.mnoznik - 1) > ROZBIEZNOSC) return { ok: false, powod: `Wzory z zajęć nie obejmują tej konstrukcji, bo siła w pręcie zmienia się po długości albo na końcu stoi wspornik z kilku prętów. Dokładny rachunek daje wyboczenie przy obciążeniu ${czteryCyfry(dokladnie.mnoznik)} razy większym.` };

  const ujemnych = (l2: number) => ujemneNaPrzekatnej(macierzStatecznosci(dane, l2));
  const ruszajaSieWezly = n > 0 && ujemnych(lambda2 * (1 + 1e-7)) > ujemnych(lambda2 * (1 - 1e-7));

  return {
    ok: true,
    statecznosc: {
      ...dane,
      metoda,
      uwagi: metoda.uwagi,
      prety: bezKrytycznych.map((p) => {
        const nu2Krytyczne = p.nu2PrzezLambda2 * lambda2;

        return { ...p, nu2Krytyczne, dlugoscWyboczeniowa: nu2Krytyczne > 0 ? (Math.PI * p.L) / Math.sqrt(nu2Krytyczne) : null };
      }),
      mnoznikKrytyczny,
      lambda2Krytyczne: lambda2,
      wybaczaSie: ruszajaSieWezly ? 'węzły się przesuwają albo obracają' : 'pręt między węzłami',
      z: ruszajaSieWezly ? postacWezlow(dane, lambda2) : [],
      postac: dokladnie.postac,
      mnoznikDokladny: dokladnie.mnoznik,
    },
  };
}

function wyznacznik(macierz: readonly (readonly number[])[]): number {
  const A = macierz.map((wiersz) => [...wiersz]);
  let iloczyn = 1;

  for (let k = 0; k < A.length; k++) {
    iloczyn *= A[k]![k]!;

    for (let i = k + 1; i < A.length; i++) {
      const c = A[i]![k]! / A[k]![k]!;

      for (let j = k; j < A.length; j++) A[i]![j]! -= c * A[k]![j]!;
    }
  }

  return iloczyn;
}

export const wyznacznikWzgledny = (s: Statecznosc, lambda2: number): number => wyznacznik(macierzStatecznosci(s, lambda2)) / wyznacznik(macierzStatecznosci(s, 0));

export interface MomentStanu {
  pret: number;
  koniec: 'od' | 'do';
  wyrazy: WyrazStatecznosci[];
}

export function momentyStanu({ metoda, prety }: Statecznosc, stan: number): MomentStanu[] {
  const s = metoda.jednostkowe[stan]!;

  return metoda.prety.flatMap((p): MomentStanu[] => {
    const [a, b] = wzgledemCieciwy(p, s);
    const { krotnoscP } = prety[p.nr]!;

    const moment = (koniec: 'od' | 'do', skladniki: readonly (readonly [FunkcjaPreta, number])[]): MomentStanu[] => {
      const wyrazy = skladniki.flatMap(([funkcja, kat]): WyrazStatecznosci[] => {
        const razyEI = (kat * p.EI) / p.L / metoda.EI;

        if (Math.abs(razyEI) < ZNIKOMA) return [];

        return [krotnoscP === 0 ? { razyEI: razyEI * funkcjePreta(0)[funkcja], funkcja: null, pret: null } : { razyEI, funkcja, pret: p.nr }];
      });

      return wyrazy.length > 0 ? [{ pret: p.nr, koniec, wyrazy: krotnoscP === 0 ? [{ razyEI: wyrazy.reduce((suma, w) => suma + w.razyEI, 0), funkcja: null, pret: null }] : wyrazy }] : [];
    };

    if (p.typ === 'przegubDo') return moment('od', [['α″', a]]);

    if (p.typ === 'przegubOd') return moment('do', [['α″', b]]);

    if (p.typ === 'wspornik') {
      const wOd = zamocowanieWspornika(p, metoda.prety) === p.od;

      return moment(wOd ? 'od' : 'do', [['κ', s.fi[wOd ? p.od : p.do]!]]);
    }

    if (p.typ !== 'utwierdzony') return [];

    if (Math.abs(a - b) < ZNIKOMA) return [...moment('od', [['γ′', a]]), ...moment('do', [['γ′', a]])];

    return [...moment('od', [['α′', a], ['β′', b]]), ...moment('do', [['β′', a], ['α′', b]])];
  });
}

export function razyWiekszeWychylenie(s: Statecznosc, mnoznik: number): number {
  if (mnoznik >= s.mnoznikKrytyczny * (1 - 1e-9)) return Infinity;

  if (s.z.length === 0) return 1 / (1 - mnoznik / s.mnoznikKrytyczny);

  const zaburzenie = macierzStatecznosci(s, 0).map((wiersz) => wiersz.reduce((suma, r, k) => suma + r * s.z[k]!, 0));
  const z = rozwiaz(macierzStatecznosci(s, lambda2Przy(s, mnoznik)), zaburzenie);

  return Math.hypot(...z) / Math.hypot(...s.z);
}

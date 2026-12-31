import { nieDotyczy, pl, sprawdzenie, tex, wGore } from '../sgn/wspolne.ts';
import type { Krok, Sprawdzenie } from '../wyniki.ts';
import { KLASY_TABLIC, type KlasaTablicy } from './tablice.ts';

export const TABLICA_5_8: Record<KlasaTablicy, { grubosc: number; swobodna: number; ciagla: number }> = {
  30: { grubosc: 60, swobodna: 10, ciagla: 10 },
  60: { grubosc: 80, swobodna: 20, ciagla: 10 },
  90: { grubosc: 100, swobodna: 30, ciagla: 15 },
  120: { grubosc: 120, swobodna: 40, ciagla: 20 },
  180: { grubosc: 150, swobodna: 55, ciagla: 30 },
  240: { grubosc: 175, swobodna: 65, ciagla: 40 },
};

export interface KolumnaSlupa {
  b: number;
  a: number;
  osiemPretow?: true;
}
export const TABLICA_5_2A: Record<KlasaTablicy, readonly KolumnaSlupa[]> = {
  30: [{ b: 200, a: 32 }, { b: 300, a: 27 }],
  60: [{ b: 250, a: 46 }, { b: 350, a: 40 }],
  90: [{ b: 350, a: 53 }, { b: 450, a: 40, osiemPretow: true }],
  120: [{ b: 350, a: 57, osiemPretow: true }, { b: 450, a: 51, osiemPretow: true }],
  180: [{ b: 450, a: 70, osiemPretow: true }],
  240: [],
};
export const WYKORZYSTANIE_SLUPA_W_POZARZE = 0.7;
const NAJDLUZSZY_SLUP = 3;
const NAJWIEKSZY_MIMOSROD = 0.15;
const NAJWIECEJ_STALI = 0.04;
const DLUGOSC_W_POZARZE = 0.7;
const OSMIU = 8;

const zaokraglOtuline = (mm: number): number => Math.ceil(mm / 5 - 1e-9) * 5;
const najwyzszaKlasa = (spelnia: (k: KlasaTablicy) => boolean): KlasaTablicy | 0 => KLASY_TABLIC.reduce<KlasaTablicy | 0>((naj, k, i) => (naj === (KLASY_TABLIC[i - 1] ?? 0) && spelnia(k) ? k : naj), 0);

export type PowodSwobodnej = 'jednoPrzeslo' | 'dwaPrzesla' | 'stalNaZimno' | 'klasaPonad60' | 'wyrownaneMomenty';
const POWODY: Record<PowodSwobodnej, string> = {
  jednoPrzeslo: 'Płyta ma jedno przęsło.',
  dwaPrzesla: 'Przy dwóch przęsłach norma każe zbroić górę mocniej (5.7.3(3)), więc program liczy przęsło jak swobodnie podparte.',
  stalNaZimno: 'Pręty są obrabiane na zimno, a wtedy 5.7.3(3) wymaga więcej prętów górnych. Program liczy więc przęsło jak swobodnie podparte.',
  klasaPonad60: 'Od R 90 pręty górne muszą sięgać dalej (5.6.3(3)). Program tego w płycie nie sprawdza, więc liczy przęsło jak swobodnie podparte.',
  wyrownaneMomenty: 'Momenty wyrównano o więcej niż 15%, więc 5.7.3(2) każe liczyć każde przęsło jak swobodnie podparte.',
};

export interface PlytaWTablicy {
  grubosc: number;
  otulina: number;
  srednica: number;
  wymagana: KlasaTablicy;
  jakSwobodna: PowodSwobodnej | null;
}

export function odlegloscOsiPlyty({ wymagana, jakSwobodna }: Pick<PlytaWTablicy, 'wymagana' | 'jakSwobodna'>): number {
  return TABLICA_5_8[wymagana][jakSwobodna ? 'swobodna' : 'ciagla'];
}

export function ogienPlyty(p: PlytaWTablicy, slad?: Krok[]): Sprawdzenie {
  const { grubosc, otulina, srednica, wymagana, jakSwobodna } = p;
  const a = otulina + srednica / 2;
  const potrzeba = (klasa: KlasaTablicy) => ({ h: TABLICA_5_8[klasa].grubosc, a: odlegloscOsiPlyty({ wymagana: klasa, jakSwobodna: jakSwobodna ?? (klasa > 60 ? 'klasaPonad60' : null) }) });
  const osiagnieta = najwyzszaKlasa((k) => { const q = potrzeba(k); return grubosc >= q.h && a >= q.a; });
  const { h: hMin, a: aMin } = potrzeba(wymagana);
  const punkt = 'EN 1992-1-2, 5.7, tabl. 5.8';
  slad?.push({
    symbol: 'h_s', punkt, jednostka: 'mm', wynik: grubosc, opis: `Grubość płyty. Dla REI ${wymagana} potrzeba co najmniej ${pl(hMin)} mm, żeby ogień i żar nie przeszły na drugą stronę.`,
    wzor: String.raw`h_s \ge h_{s,min}`, podstawienie: String.raw`${tex(grubosc, 0)} \ge ${tex(hMin, 0)}`,
  }, {
    symbol: 'a', punkt: 'EN 1992-1-2, 5.2(13), rys. 5.2', jednostka: 'mm', wynik: a, opis: 'Odległość osi prętów dolnych od spodu. To nie jest otulina, bo liczy się oś pręta.',
    wzor: String.raw`a = c_{nom} + \frac{\phi}{2}`, podstawienie: String.raw`${tex(otulina, 0)} + \frac{${tex(srednica, 0)}}{2}`,
  }, {
    symbol: 'a_{min}', punkt, jednostka: 'mm', wynik: aMin, opis: `Najmniejsza odległość osi dla REI ${wymagana}. ${jakSwobodna ? POWODY[jakSwobodna] : 'Płyta jest ciągła, więc bierze się kolumnę 4 (5.7.3(1)).'}`,
    wzor: String.raw`a \ge a_{min}`, podstawienie: String.raw`${tex(a)} \ge ${tex(aMin, 0)}`,
  });
  const rady = [
    ...(grubosc < hMin ? [`Płyta ma mieć co najmniej ${pl(hMin)} mm.`] : []),
    ...(a < aMin ? [`Osie prętów dolnych leżą ${pl(a)} mm od spodu, a potrzeba ${pl(aMin)} mm. Zwiększ otulinę do ${pl(zaokraglOtuline(aMin - srednica / 2))} mm.`] : []),
  ];
  return sprawdzenie({
    id: 'pozar-plyta', nazwa: 'Tablica odporności ogniowej', grupa: 'nosnosc', punkt, warunek: 'min', jednostka: 'min', x: null, wartosc: osiagnieta, granica: wymagana,
    wytezenie: rady.length === 0 ? Math.max(hMin / grubosc, aMin / a) : Math.max(1.001, wymagana / osiagnieta),
    opis: { dobrze: `Grubość i położenie prętów dają klasę REI ${osiagnieta} wprost z tablicy.`, zle: `${rady.join(' ')} To wymagania tablicy dla REI ${wymagana}.` },
  });
}

export interface SlupWTablicy {
  b: number;
  otulina: number;
  strzemie: number;
  srednica: number;
  pretow: number;
  zbrojenie: number;
  l0: number;
  l: number;
  stezony: boolean;
  mimosrod: number;
  wymagana: KlasaTablicy;
}

export function odlegloscOsiSlupa({ b, pretow, wymagana }: Pick<SlupWTablicy, 'b' | 'pretow' | 'wymagana'>): number | null {
  const kolumny = TABLICA_5_2A[wymagana].filter((k) => pretow >= OSMIU || !k.osiemPretow);
  const wezsza = kolumny.findLast((k) => k.b <= b);
  if (!wezsza) return null;
  const szersza = kolumny.find((k) => k.b > b);
  return szersza ? wezsza.a + ((szersza.a - wezsza.a) * (b - wezsza.b)) / (szersza.b - wezsza.b) : wezsza.a;
}

export const dlugoscSlupaWPozarze = ({ l0, l, stezony, wymagana }: Pick<SlupWTablicy, 'l0' | 'l' | 'stezony' | 'wymagana'>): number => (stezony && wymagana > 30 ? Math.min(l0, DLUGOSC_W_POZARZE * l) : l0);

function pozaTablica(s: SlupWTablicy): string | null {
  const l0fi = dlugoscSlupaWPozarze(s);
  if (!s.stezony) return 'Tablica 5.2a dotyczy słupów, których góry coś trzyma, a ten może się przechylić.';
  if (l0fi > NAJDLUZSZY_SLUP) return `Tablica 5.2a dotyczy słupów o długości wyboczeniowej w pożarze do 3 m, a ten ma ${wGore(l0fi, 2)} m.`;
  if (s.mimosrod > NAJWIEKSZY_MIMOSROD) return `Tablica 5.2a dotyczy słupów ściskanych prawie w osi, z mimośrodem do 0,15·h. Tu jest ${wGore(s.mimosrod, 2)}·h.`;
  if (s.zbrojenie >= NAJWIECEJ_STALI) return 'Tablica 5.2a dotyczy słupów, w których prętów jest mniej niż 4% przekroju.';
  return null;
}

export function ogienSlupa(s: SlupWTablicy, slad?: Krok[]): Sprawdzenie {
  const { b, otulina, strzemie, srednica, pretow, wymagana } = s;
  const a = otulina + strzemie + srednica / 2;
  const punkt = 'EN 1992-1-2, 5.3.2, tabl. 5.2a';
  const wspolne = { id: 'pozar-slup', nazwa: 'Tablica odporności ogniowej', grupa: 'nosnosc', punkt, warunek: 'min', jednostka: 'min' } as const;
  const poza = pozaTablica(s);
  if (poza) return { ...nieDotyczy({ ...wspolne, opis: `${poza} Odporność R ${wymagana} trzeba wykazać inaczej, na przykład metodą B z 5.3.3.` }), granica: wymagana, wytezenie: Infinity, przyjete: 'slup.odpornosc' };

  const wystarcza = (wymaganaKlasa: KlasaTablicy) => { const min = odlegloscOsiSlupa({ b, pretow, wymagana: wymaganaKlasa }); return min !== null && a >= min; };
  const osiagnieta = najwyzszaKlasa(wystarcza);
  const aMin = odlegloscOsiSlupa(s);
  const [najwezszy] = TABLICA_5_2A[wymagana];
  const bMin = najwezszy?.b ?? Infinity;
  const l0fi = dlugoscSlupaWPozarze(s);
  slad?.push({
    symbol: 'l_{0,fi}', nazwa: 'Długość wyboczeniowa w pożarze', punkt: 'EN 1992-1-2, 5.3.2(2)', jednostka: 'm', wynik: l0fi, opis: 'Ogień jest na jednej kondygnacji, a zimne piętra trzymają końce słupa mocniej. Tablica pozwala najwyżej na 3 m.',
    ...(wymagana > 30 ? { wzor: String.raw`l_{0,fi} = \min(l_0; 0{,}7 \cdot l)`, podstawienie: String.raw`\min(${tex(s.l0, 2)}; 0{,}7 \cdot ${tex(s.l, 2)})` } : { wzor: String.raw`l_{0,fi} = l_0`, podstawienie: tex(s.l0, 2) }),
  }, {
    symbol: 'a', nazwa: 'Odległość osi prętów', punkt: 'EN 1992-1-2, 5.2(13), rys. 5.2', jednostka: 'mm', wynik: a, opis: 'Od boku słupa do osi pręta podłużnego.',
    wzor: String.raw`a = c_{nom} + \phi_w + \frac{\phi}{2}`, podstawienie: String.raw`${tex(otulina, 0)} + ${tex(strzemie, 0)} + \frac{${tex(srednica, 0)}}{2}`,
  });
  if (aMin !== null) {
    slad?.push({
      symbol: 'a_{min}', nazwa: 'Najmniejsza odległość osi', punkt, jednostka: 'mm', wynik: aMin,
      opis: `Z tablicy dla R ${wymagana} i boku ${pl(b)} mm, przy wykorzystaniu w pożarze ${pl(WYKORZYSTANIE_SLUPA_W_POZARZE, 1)}. To ostrożne założenie, na które pozwala uwaga 1 do 5.3.2(3).`,
      wzor: String.raw`a \ge a_{min}`, podstawienie: String.raw`${tex(a)} \ge ${tex(aMin)}`,
    });
  }
  const zle = !Number.isFinite(bMin) ? `Tablica nie podaje wymiarów dla R ${wymagana}. Osłoń słup albo policz odporność metodą B z 5.3.3.`
    : b < bMin ? `Bok słupa ma mieć co najmniej ${pl(bMin)} mm, a ma ${pl(b)} mm.`
      : aMin === null ? 'Tablica wymaga tu co najmniej 8 prętów.'
        : `Osie prętów leżą ${pl(a)} mm od boku, a potrzeba ${wGore(aMin)} mm. Zwiększ otulinę do ${pl(zaokraglOtuline(aMin - strzemie - srednica / 2))} mm.`;
  return sprawdzenie({
    ...wspolne, x: null, wartosc: osiagnieta, granica: wymagana,
    wytezenie: aMin !== null && a >= aMin ? Math.max(bMin / b, aMin / a) : Math.max(1.001, wymagana / osiagnieta),
    opis: { dobrze: `Bok słupa i położenie prętów dają klasę R ${osiagnieta} wprost z tablicy.`, zle: `${zle} To wymagania tablicy dla R ${wymagana}.` },
  });
}

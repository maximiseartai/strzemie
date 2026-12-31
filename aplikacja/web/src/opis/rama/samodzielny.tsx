import { betonKlasy, stalGatunku, type SilyStopy } from '@strzemie/silnik';
import type { ElementSlup, ElementStopa, StopaUkladu, Uklad } from '@strzemie/uklady';
import { liczba, zapis, zJednostka } from '../../format.ts';
import { TabelaNaKartki } from '../../notka/TabelaNaKartki.tsx';
import { Tekst } from '../../obliczenia/Tekst.tsx';
import { odczytajSily, podparcie, PODPARCIA, wysokoscSlupa, type SilyZestawu } from '@strzemie/edycja/slup';
import type { WierszListy } from '../kartka.ts';

type KolumnaSil = readonly [pole: keyof SilyZestawu, nazwa: string, wielkosc: 'sila' | 'moment'];

const KOLUMNY_SLUPA: readonly KolumnaSil[] = [
  ['N', 'N, kN', 'sila'], ['H', 'H, kN', 'sila'], ['dol', 'M na dole, kNm', 'moment'], ['gora', 'M u góry, kNm', 'moment'], ['Hbok', 'H w bok, kN', 'sila'], ['dolBok', 'M w bok na dole, kNm', 'moment'], ['goraBok', 'M w bok u góry, kNm', 'moment'],
];

export const geometriaSamegoSlupa = (u: Uklad, e: ElementSlup): WierszListy[] => [['Wysokość', zJednostka(wysokoscSlupa(u, e), 'polozenie')], ['Podparcie', PODPARCIA[podparcie(u)].nazwa]];

export function PodaneSilySlupa({ u }: { u: Uklad }) {
  const zestawy = u.przypadki.map((p, nr) => ({ id: p.id, nazwa: p.nazwa || `Zestaw ${nr + 1}`, sily: odczytajSily(u, nr) }));
  const widoczne = KOLUMNY_SLUPA.filter(([pole]) => pole === 'N' || zestawy.some(({ sily }) => Math.abs(sily[pole]) > 1e-9));

  return (
    <TabelaNaKartki
      nazwa="Siły na końcach słupa, obliczeniowe"
      naglowek={<tr><th scope="col">Zestaw</th>{widoczne.map(([pole, nazwa]) => <th key={pole} scope="col">{nazwa}</th>)}</tr>}
      wiersze={zestawy.map((z) => <tr key={z.id}><th scope="row">{z.nazwa}</th>{widoczne.map(([pole, , wielkosc]) => <td key={pole}>{liczba(z.sily[pole], wielkosc)}</td>)}</tr>)}
      dopisek={`Podane już ze współczynnikami.${u.przypadki.some((p) => p.ciezarWlasny) ? '' : ' Ciężaru słupa program nie dolicza, więc ma być w sile N.'} Moment jest dodatni, gdy siła leży na prawo od osi albo bliżej patrzącego.`}
    />
  );
}

type PoliczonaStopa = Extract<StopaUkladu, { ok: true }>;

interface PodanaSila {
  readonly klucz: string;
  readonly nazwa: string;
  readonly sily: SilyStopy;
}

function podane({ element }: PoliczonaStopa): PodanaSila[] {
  return element.sily.flatMap(({ id, nazwa, sily }): PodanaSila[] => (sily.rodzaj === 'obliczeniowe'
    ? [{ klucz: id, nazwa: `${nazwa}, obliczeniowe`, sily: sily.razem }]
    : [{ klucz: `${id}-stale`, nazwa: `${nazwa}, stałe`, sily: sily.stale }, { klucz: `${id}-zmienne`, nazwa: `${nazwa}, zmienne`, sily: sily.zmienne }]));
}

const KOLUMNY_STOPY = [
  { nazwa: 'H wzdłuż L, kN', wielkosc: 'sila', wartosc: (s: SilyStopy) => s.H.L }, { nazwa: 'H wzdłuż B, kN', wielkosc: 'sila', wartosc: (s: SilyStopy) => s.H.B },
  { nazwa: 'M wzdłuż L, kNm', wielkosc: 'moment', wartosc: (s: SilyStopy) => s.M.L }, { nazwa: 'M wzdłuż B, kNm', wielkosc: 'moment', wartosc: (s: SilyStopy) => s.M.B },
] as const;

export function PodaneSilyStopy({ s }: { s: PoliczonaStopa }) {
  const sily = podane(s);
  const widoczne = KOLUMNY_STOPY.filter((k) => sily.some((q) => Math.abs(k.wartosc(q.sily)) > 1e-9));
  const { skadSily } = s.element;

  return (
    <TabelaNaKartki
      nazwa="Siły ze słupa"
      naglowek={<tr><th scope="col">Zestaw</th><th scope="col">N, kN</th>{widoczne.map((k) => <th key={k.nazwa} scope="col">{k.nazwa}</th>)}</tr>}
      wiersze={sily.map((q) => <tr key={q.klucz}><th scope="row">{q.nazwa}</th><td>{liczba(q.sily.V, 'sila')}</td>{widoczne.map((k) => <td key={k.nazwa}>{liczba(k.wartosc(q.sily), k.wielkosc)}</td>)}</tr>)}
      dopisek={`${skadSily ? `Skąd: ${skadSily.nazwa}. ${skadSily.uwaga ?? ''}`.trim() : 'Siły wpisano ręcznie.'} ${s.dane.stopa.poziomSil === undefined ? 'Działają na wierzchu stopy.' : `Działają ${zJednostka(s.dane.stopa.poziomSil, 'polozenie')} nad jej spodem.`}`}
    />
  );
}

export function materialyStopy({ beton, stal, parametry: p }: ElementStopa): WierszListy[] {
  const [b, s] = [betonKlasy(beton), stalGatunku(stal)];

  return [
    ['Beton', <Tekst key="b">{`${beton}, f_ck = ${zJednostka(b.fck, 'sigmaBetonu')}, do obliczeń f_cd = ${zapis((p.alfaCC * b.fck) / p.gammaC, 2)}\u202fMPa`}</Tekst>],
    ['Stal', <Tekst key="s">{`${stal}, f_yk = ${zJednostka(s.fyk, 'sigmaStali')}, do obliczeń f_yd = ${zapis(s.fyk / p.gammaS, 1)}\u202fMPa`}</Tekst>],
  ];
}

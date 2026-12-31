import type { ReactNode } from 'react';
import { krawedzieKsztaltu, srodowiskoPlyty, zakresNaKrawedzi, type Powierzchnia, type Punkt } from '@strzemie/powierzchnie';
import { PARAMETRY_PL, TABELA_ODDZIALYWAN } from '@strzemie/silnik';
import { plKrotko } from '@strzemie/silnik/zapis';
import { liczba, zapis, zJednostka } from '../../format.ts';
import notka from '../../notka/notka.module.css';
import { TabelaNaKartki } from '../../notka/TabelaNaKartki.tsx';
import { TekstNaKartce } from '../../notka/TekstNaKartce.tsx';
import { obszar, type Obciazenie, type Podpora } from '@strzemie/edycja/powierzchnia';
import type { WierszListy } from '../kartka.ts';
import { opisBetonu, opisStali } from '../materialy.ts';
import { Lista } from '../pozycja.tsx';

const metry = (v: number): string => zapis(v, 2);

const punkt = ({ x, y }: Punkt): string => `x = ${metry(x)} m, y = ${metry(y)} m`;

function nazwaKrawedzi(p: Powierzchnia, id: string): string {
  const petle = [{ naroza: p.obrys, wOtworze: false }, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? [{ naroza: o.naroza, wOtworze: true }] : []))];
  const petla = petle.find((q) => q.naroza.some((v) => v.id === id));

  if (!petla) return 'krawędź';
  const nr = petla.naroza.findIndex((v) => v.id === id);

  return petla.wOtworze ? 'krawędź otworu' : `krawędź ${id}${petla.naroza[(nr + 1) % petla.naroza.length]!.id}`;
}

function naOdcinku(p: Powierzchnia, v: Extract<Obciazenie | Podpora, { krawedz: string }>): string {
  const { dlugosc } = krawedzieKsztaltu(p).find((k) => k.id === v.krawedz)!;

  if ('s' in v) return `${nazwaKrawedzi(p, v.krawedz)}, ${metry(v.s)} m od ${v.krawedz}`;
  const [od, dokad] = zakresNaKrawedzi(v, dlugosc);

  return dokad - od > dlugosc - 1e-6 ? `cała ${nazwaKrawedzi(p, v.krawedz)}` : `${nazwaKrawedzi(p, v.krawedz)}, od ${metry(od)} do ${metry(dokad)} m od ${v.krawedz}`;
}

const NAZWA_KIERUNKU = new Map([[0, 'w dół'], [90, 'w prawo'], [-90, 'w lewo'], [180, 'w górę'], [-180, 'w górę']]);

const kierunekSily = (pochylenie = 0): string => NAZWA_KIERUNKU.get(pochylenie) ?? `${plKrotko(pochylenie, 1)}° od pionu`;

interface WierszObciazenia {
  readonly nazwa: string;
  readonly gdzie: string;
  readonly wartosc: string;
  readonly kierunek: string;
}

function opisObciazenia(p: Powierzchnia, o: Obciazenie): WierszObciazenia {
  if ('krawedz' in o) {
    const wartosc = o.rodzaj === 'sila' ? zJednostka(o.P, 'sila') : o.q2 === undefined || o.q2 === o.q ? zJednostka(o.q, 'liniowe') : `${liczba(o.q, 'liniowe')} do ${zJednostka(o.q2, 'liniowe')}`;

    return { nazwa: o.nazwa ?? (o.rodzaj === 'sila' ? `Siła na ${zJednostka(o.szerokosc, 'wymiar')} krawędzi` : 'Obciążenie krawędzi'), gdzie: naOdcinku(p, o), wartosc, kierunek: kierunekSily(o.pochylenie) };
  }

  switch (o.rodzaj) {
    case 'powierzchniowe': {
      const c = o.obszar && obszar(o.obszar);

      return { nazwa: o.nazwa ?? 'Obciążenie płyty', gdzie: c ? `x od ${metry(c.x0)} do ${metry(c.x1)} m, y od ${metry(c.y0)} do ${metry(c.y1)} m` : 'cała płyta', wartosc: `${zapis(o.q, 2)}\u202fkN/m²`, kierunek: 'w dół' };
    }

    case 'liniowe': return { nazwa: o.nazwa ?? 'Ścianka', gdzie: `od ${punkt(o.a)} do ${punkt(o.b)}`, wartosc: zJednostka(o.q, 'liniowe'), kierunek: 'w dół' };
    case 'sila': return { nazwa: o.nazwa ?? 'Siła', gdzie: `${punkt(o)}${o.slad ? `, na ${liczba(o.slad.a, 'wymiar')} × ${zJednostka(o.slad.b, 'wymiar')}` : ''}`, wartosc: zJednostka(o.P, 'sila'), kierunek: 'w dół' };
    default: return o satisfies never;
  }
}

const BEZ_WSPOLCZYNNIKOW = 1;

function oKombinacjach({ parametry: g }: Powierzchnia): string {
  if ([g.gammaGsup, g.gammaGinf, g.gammaQ].every((v) => v === BEZ_WSPOLCZYNNIKOW)) return 'Obciążenia podano już ze współczynnikami, więc program ich nie zwiększa.';

  return `Kombinacja ${g.kombinacja === '6.10' ? '(6.10)' : `(6.10a) i (6.10b), ξ = ${zapis(g.ksi, 2)}`} z PN-EN 1990. Stałe razy ${zapis(g.gammaGsup, 2)}, gdy szkodzą, i ${zapis(g.gammaGinf, 2)}, gdy pomagają. Zmienne razy ${zapis(g.gammaQ, 2)}.`;
}

export function obciazeniaPowierzchni(p: Powierzchnia): ReactNode[] {
  const przypadek = (id: string) => p.przypadki.find((q) => q.id === id)!;
  const oDzialaniu = (id: string): string => [przypadek(id).nazwa, TABELA_ODDZIALYWAN[przypadek(id).dzialanie].nazwa].filter(Boolean).join(', ');

  const ciezar = p.przypadki.filter((q) => q.ciezarWlasny).map((q) => ({ klucz: `ciezar ${q.id}`, nazwa: 'Ciężar własny', gdzie: 'wszędzie', wartosc: `${zapis((p.grubosc / 1000) * p.materialy.ciezar, 2)}\u202fkN/m²`, kierunek: 'w dół', dzialanie: oDzialaniu(q.id) }));
  const wiersze = [...ciezar, ...(p.obciazenia as readonly Obciazenie[]).map((o) => ({ klucz: o.id, ...opisObciazenia(p, o), dzialanie: oDzialaniu(o.przypadek) }))];

  if (wiersze.length === 0) return [<p key="nic">Nic tu nie działa.</p>];

  return [
    <TabelaNaKartki
      key="tabela" nazwa="" dopisek={oKombinacjach(p)}
      naglowek={<tr><th scope="col">Lp.</th><th scope="col" className={notka.doLewej}>Obciążenie</th><th scope="col">Wartość</th><th scope="col" className={notka.doLewej}>Kierunek</th><th scope="col" className={notka.doLewej}>Gdzie</th><th scope="col" className={notka.doLewej}>Rodzaj</th></tr>}
      wiersze={wiersze.map((q, i) => <tr key={q.klucz}><td>{i + 1}</td><th scope="row" className={notka.doLewej}>{q.nazwa}</th><td>{q.wartosc}</td><td className={notka.doLewej}>{q.kierunek}</td><td className={`${notka.doLewej} ${notka.lamany}`}>{q.gdzie}</td><td className={`${notka.doLewej} ${notka.lamany}`}>{q.dzialanie}</td></tr>)}
    />,
  ];
}

function opisPodpory(p: Powierzchnia, v: Podpora): readonly [rodzaj: string, gdzie: string] {
  if ('x' in v && 'krawedz' in v) {
    const trzyma = [...(v.y !== 'wolny' ? ['w pionie'] : []), ...(v.x !== 'wolny' ? ['w poziomie'] : [])].join(' i ');

    return [`${v.rodzaj === 'slup' ? `Słup ${zJednostka(v.szerokosc, 'wymiar')}` : 'Ściana albo ława'}, trzyma ${trzyma}`, naOdcinku(p, v)];
  }

  switch (v.rodzaj) {
    case 'krawedz': return [`${v.obrot === 'wolny' ? 'Krawędź podparta' : 'Krawędź utwierdzona'}${v.tylkoDociska ? ', może się unieść' : ''}`, naOdcinku(p, v)];
    case 'linia': return ['Ściana albo belka pod płytą', `od ${punkt(v.a)} do ${punkt(v.b)}`];
    case 'slup': return [`Słup ${liczba(v.a, 'wymiar')} × ${zJednostka(v.b, 'wymiar')}`, punkt(v)];
    default: return v satisfies never;
  }
}

export const tabelaPodpor = (p: Powierzchnia): ReactNode[] => (p.podpory.length === 0 ? [] : [
  <TabelaNaKartki
    key="podpory" nazwa="Podpory"
    naglowek={<tr><th scope="col">Nr</th><th scope="col" className={notka.doLewej}>Rodzaj</th><th scope="col" className={notka.doLewej}>Gdzie</th></tr>}
    wiersze={(p.podpory as readonly Podpora[]).map((v, i) => { const [rodzaj, gdzie] = opisPodpory(p, v);

 return <tr key={v.id}><td>{i + 1}</td><th scope="row" className={notka.doLewej}>{rodzaj}</th><td className={notka.doLewej}>{gdzie}</td></tr>; })}
  />,
]);

function wymiaryPowierzchni({ obrys, otwory, grubosc }: Powierzchnia): WierszListy[] {
  const c = obszar(obrys);

  return [
    ['Wymiary', `${metry(c.x1 - c.x0)} × ${metry(c.y1 - c.y0)}\u202fm`], ['Grubość', zJednostka(grubosc, 'wymiar')],
    ...(otwory.length > 0 ? [['Otwory', otwory.map((o) => { if (o.ksztalt === 'kolo') return `⌀${metry(2 * o.r)}\u202fm`; const q = obszar(o.naroza);

 return `${metry(q.x1 - q.x0)} × ${metry(q.y1 - q.y0)}\u202fm`; }).join(', ')] as const] : []),
  ];
}

export function DanePowierzchni({ p }: { p: Powierzchnia }) {
  const { zbrojenie: z } = p;

  return <Lista wiersze={[...wymiaryPowierzchni(p), ['Otulina', zJednostka(z.otulina, 'wymiar')], [p.praca === 'tarcza' ? 'Pręty ściągów' : 'Średnica prętów', `⌀${liczba(z.srednica, 'wymiar')}`]]} />;
}

export function MaterialyPowierzchni({ p }: { p: Powierzchnia }) {
  const { materialy: m, parametry: g, praca } = p;
  const { ekspozycja, wilgotnosc } = srodowiskoPlyty(p);

  return (
    <Lista
      wiersze={[
        ['Beton', <TekstNaKartce key="b">{opisBetonu(m.beton, { ...PARAMETRY_PL, ...g })}</TekstNaKartce>],
        ['Stal', <TekstNaKartce key="s">{opisStali(m.stal, g)}</TekstNaKartce>],
        ...(praca === 'plyta' ? [['Środowisko', `klasa ${ekspozycja}, wilgotność ${zJednostka(wilgotnosc, 'procent')}${p.srodowisko ? '' : ', przyjęte przez program'}`] as const] : []),
        ['Metoda', `elementy skończone, sprężyście i bez rys, ν = ${zapis(m.poisson ?? 0.2, 2)}. ${praca === 'tarcza' ? 'Pręty z modelu kratownicowego, 6.5.' : 'Pręty z momentów i momentu skręcającego.'}`],
        ['Zaokrąglenia', 'dopiero w zapisie, więc iloczyn liczb z kartki może się różnić na ostatnim miejscu'],
      ]}
    />
  );
}

import type { ReactNode } from 'react';
import { bezWymiarowania, krokiStopy, miejscaWymiarowania, nazwaBetonu, obieMetody, pretyGorneWPrzesle, wykazPlyty, wymiarujPlyte, wymiarujZginanie, type Projekt, type Sprawdzenie, type WierszPlyty, type WynikAnalizy, type Wymiarowanie } from '@strzemie/silnik';
import { dlugoscPlyty, NAZWY_ZESTAWOW, przesla, skrajneStyku, zestawySil, type Element } from '@strzemie/strop';
import { krokiSlupaUkladu, type SlupUkladu, type StopaUkladu } from '@strzemie/uklady';
import { liczba, zapis, zJednostka } from '../format.ts';
import notka from '../notka/notka.module.css';
import { Dane, Przekroj } from '../notka/Podsumowanie.tsx';
import { Sily } from '../notka/Sily.tsx';
import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import { miejscaPrzekrojow } from '../notka/tresc.ts';
import { WszystkieWarunki } from '../notka/Warunki.tsx';
import { krokiWarunku } from '../obliczenia/kroki.ts';
import { wZapisie, type Zapis } from '../obliczenia/oznaczenia.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { warunkiBelki, widoczny } from '../powloka/werdykt.ts';
import { Schemat } from '../przyklady/Schemat.tsx';
import { jestPlyta } from '../stan/analiza.ts';
import { opisPretow } from '@strzemie/edycja/slup';
import { jednakoweMomenty } from '../teczka/momenty.ts';
import { ZebranieObciazen } from './Obciazenia.tsx';
import { otulinaPozycji, TabelaOtuliny } from './Otulina.tsx';
import { bezPowtorzen, krokiRozdzialow, krokiWarunkow, krokiZNaglowkiem, type BezPowtorzen, type RozdzialKrokow } from './kroki.tsx';
import { PrzekrojSlupa, PrzekrojStopy } from './Rysunki.tsx';
import { RysunekZbrojeniaPlyty, TabelaStaliPlyty } from './ZbrojeniePlyty.tsx';
import { ktoreSztuki, nazwaZrodla, numerPozycji, type OpisStropu, type PozycjaOpisu } from './tresc.ts';
import { wymiaryElementu } from './Zalozenia.tsx';
import css from './opis.module.css';

type Policzona = Extract<WynikAnalizy, { ok: true }>;
type Rozdzialy = Record<'geometria' | 'statyka' | 'nosnosc' | 'uzytkowalnosc' | 'przyjete', ReactNode[]>;

interface Kontekst {
  o: OpisStropu;
  p: PozycjaOpisu;
  pelne: boolean;
  zapisLiter: Zapis;
  szerokosc: number;
}

const TYTULY = ['Geometria', 'Zebranie obciążeń', 'Statyka', 'Nośność', 'Użytkowalność', 'Przyjęte rozwiązanie'] as const;

export function sekcjePozycji(k: Kontekst): Sekcja[] {
  const { o, p } = k;
  const r = rozdzialy(k);
  const tresci = [r.geometria, [<ZebranieObciazen key="obciazenia" o={o} p={p} />], r.statyka, r.nosnosc, r.uzytkowalnosc, r.przyjete];
  const sztuki = ktoreSztuki(p);
  return [
    {
      klucz: `${p.element.id}:tytul`, tytul: null, odNowejStrony: true,
      tresc: <Kawalki><div className={`${notka.tytulowa} ${css.tytulPozycji}`}><h1>Poz. {p.nr}. {p.nazwa}</h1><p className={notka.wniosek} data-zle={p.zle || undefined}><Tekst>{p.zdanie}</Tekst></p>{sztuki ? <p>{sztuki}</p> : null}</div></Kawalki>,
    },
    ...tresci.flatMap((lista, i) => lista.map((tresc, j): Sekcja => ({ klucz: `${p.element.id}:${i}-${j}`, tytul: j === 0 ? `${p.nr}.${i + 1}. ${TYTULY[i]}` : null, rozdzial: `Poz. ${p.nr}. ${p.nazwa}, ${TYTULY[i]!.toLowerCase()}`, tresc }))),
  ];
}

function rozdzialy(k: Kontekst): Rozdzialy {
  const { p: { rachunek: r } } = k;
  switch (r.rodzaj) {
    case 'plyta':
    case 'belka': return zBelki(k, r.projekt, r.wynik);
    case 'slup': return zeSlupa(k, r.wynik?.ok ? r.wynik : null);
    case 'stopa': return zeStopy(k, r.wynik?.ok ? r.wynik : null);
    default: return r satisfies never;
  }
}

const wCzesciach = (klucz: string, czesci: readonly ReactNode[]): ReactNode[] => (czesci.length > 0 ? [<Kawalki key={klucz}>{czesci}</Kawalki>] : []);
const zdanie = (tekst: string): ReactNode[] => [<Kawalki key="zdanie"><p>{tekst}</p></Kawalki>];

const Lista = ({ wiersze }: { wiersze: readonly (readonly [string, ReactNode])[] }) =>
  <dl className={notka.dane}>{wiersze.map(([nazwa, tresc]) => <div key={nazwa}><dt>{nazwa}</dt><dd>{tresc}</dd></div>)}</dl>;

function otulina({ o, p }: Pick<Kontekst, 'o' | 'p'>): ReactNode[] {
  const wiersze = otulinaPozycji(o.t, p);
  return wiersze.length > 0 ? [<TabelaOtuliny key="otulina" wiersze={wiersze} />] : [];
}

const zGrupy = (sprawdzenia: readonly Sprawdzenie[], grupa: Sprawdzenie['grupa']): Sprawdzenie[] => sprawdzenia.filter((s) => s.grupa === grupa && widoczny(s));

const CALOSC: Record<Element['rodzaj'], string> = { plyta: 'cała płyta', belka: 'cała belka', slup: 'cały słup', stopa: 'cała stopa' };
const tabelaWarunkow = ({ p, pelne }: Kontekst, sprawdzenia: readonly Sprawdzenie[], tytul?: string): ReactNode[] => {
  const wiersze = pelne ? sprawdzenia : warunkiBelki(sprawdzenia);
  return wiersze.length > 0 ? [<WszystkieWarunki key="warunki" sprawdzenia={wiersze} calosc={CALOSC[p.element.rodzaj]} {...(tytul !== undefined && { tytul })} />] : [];
};

function zasadyKonstrukcyjne(k: Kontekst): ReactNode[] {
  const zasady = zGrupy(k.p.sprawdzenia, 'konstrukcja');
  if (zasady.length === 0) return [];
  const spelnione = zasady.filter((s) => s.status !== 'przekroczone').length;
  const wynik = `Zasady konstrukcyjne: spełnione ${spelnione} z ${zasady.length}`;
  const tabela = tabelaWarunkow(k, zasady, wynik);
  return tabela.length > 0 ? tabela : zdanie(`${wynik}.`);
}

function zbrojeniePlyty({ o, p, szerokosc }: Kontekst, wynik: Policzona): ReactNode[] {
  if (!jestPlyta(wynik) || !o.sily.ok) return [];
  const wykaz = wykazPlyty(wynik, dlugoscPlyty(p.sily, o.sily));
  return [
    <div key="rysunek"><h3>Rozmieszczenie prętów</h3><RysunekZbrojeniaPlyty plyta={wynik.plyta} wykaz={wykaz} szerokosc={szerokosc} /></div>,
    <TabelaStaliPlyty key="wykaz" wykaz={wykaz} />,
  ];
}

function OddajeDalej({ o, p }: Pick<Kontekst, 'o' | 'p'>) {
  const jednostka = p.element.rodzaj === 'plyta' ? 'kN/m' : 'kN';
  const wiersze = p.sily.oddaje.map((q) => {
    const { stale, zmienne } = skrajneStyku(q.sila[o.t.ustawienia.skladanie]);
    const dalej = q.polaczenie?.do;
    return { klucz: `${q.podpora}-${q.polaczenie?.id ?? ''}`, podpora: q.podpora, dokad: dalej ? `${numerPozycji(o, dalej.element)}, ${nazwaZrodla(o, { element: dalej.element, nry: [dalej.nr ?? 0], podpora: '' })}` : 'ściana', stale, zmienne: zmienne.reduce((s, z) => s + z.max, 0) };
  });
  return (
    <div>
      <h3>Co idzie do następnych pozycji</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Podpora</th><th scope="col" className={notka.doLewej}>Dokąd</th><th scope="col">Stałe, {jednostka}</th><th scope="col">Zmienne, {jednostka}</th></tr></thead>
        <tbody>{wiersze.map((w) => <tr key={w.klucz}><th scope="row">{w.podpora}</th><td className={notka.doLewej}>{w.dokad}</td><td>{zapis(w.stale, 2)}</td><td>{zapis(w.zmienne, 2)}</td></tr>)}</tbody>
      </table>
      <p className={notka.dopisek}>Charakterystyczne, największe na każdej podporze{o.t.ustawienia.droga === 'pasmo' ? ', z pasma' : ''}.</p>
    </div>
  );
}

function opisPrzesel(dlugosci: readonly number[]): string {
  const grupy: { l: number; ile: number }[] = [];
  for (const l of dlugosci) {
    const ostatnia = grupy.at(-1);
    if (ostatnia && Math.abs(ostatnia.l - l) < 5e-4) ostatnia.ile++;
    else grupy.push({ l, ile: 1 });
  }
  return `${grupy.map((g) => (g.ile > 1 ? `${g.ile} × ${zapis(g.l, 2)}` : zapis(g.l, 2))).join(' + ')}\u202fm, w osiach podpór`;
}

function zBelki(k: Kontekst, projekt: Projekt, wynik: WynikAnalizy): Rozdzialy {
  const { p, pelne, szerokosc } = k;
  const podpory = [...projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const s = projekt.przekroj;
  const geometria = (kroki: readonly ReactNode[]): ReactNode[] => wCzesciach('geometria', [
    <Schemat key="schemat" projekt={{ ...projekt, obciazenia: [] }} szerokosc={szerokosc} podpis={() => ''} />,
    <Lista key="wymiary" wiersze={[
      ['Rozpiętości', opisPrzesel(przesla(podpory.map((q) => q.x)))],
      ['Szerokość podpór', [...new Set(podpory.map((q) => zJednostka(q.szerokosc, 'wymiar')))].join(' i ')],
      ['Przekrój', wymiaryElementu(p.element)],
      ...(s.ksztalt === 'teowy' ? [['Półka, która współpracuje', `${liczba(s.bf, 'wymiar')} × ${zJednostka(s.hf, 'wymiar')}`] as const] : []),
      ...(p.element.rodzaj === 'plyta' ? [['Pasmo', '1 m szerokości, zbrojone w jednym kierunku'] as const] : []),
    ]} />,
    ...otulina(k),
    ...kroki,
  ]);
  const przyjete = (analiza: Policzona['analiza'] | null): ReactNode => (
    <div key="przyjete" className={notka.przekrojIDane}>
      {(p.element.rodzaj === 'plyta' ? [] : miejscaPrzekrojow(analiza, projekt.belka.dlugosc)).map((m) => <Przekroj key={m.rozciagana} projekt={projekt} miejsce={m} szerokosc={220} />)}
      <Dane projekt={projekt} />
    </div>
  );
  if (!wynik.ok) return { geometria: geometria([]), statyka: zdanie('Bez wyniku.'), nosnosc: zdanie('Bez wyniku.'), uzytkowalnosc: zdanie('Bez wyniku.'), przyjete: wCzesciach('przyjete', [przyjete(null)]) };

  const { analiza } = wynik;
  const [nosnosc, uzytkowalnosc] = [zGrupy(analiza.sprawdzenia, 'nosnosc'), zGrupy(analiza.sprawdzenia, 'uzytkowalnosc')];
  const nowe = bezPowtorzen();
  const kroki = (id: string) => krokiWarunku(wynik, id);
  const oOtulinie = analiza.sprawdzenia.filter((q) => q.id === 'otulina' || q.id === 'plyta-otulina');
  const miejsca = wymiarowanie(wynik);
  return {
    geometria: geometria(pelne ? krokiWarunkow(oOtulinie, kroki, nowe) : []),
    statyka: [<Sily key="sily" projekt={projekt} analiza={analiza} szerokosc={szerokosc} />, ...wyrownanie(wynik, pelne, nowe), ...wCzesciach('dalej', [<OddajeDalej key="dalej" o={k.o} p={p} />])],
    nosnosc: [
      ...tabelaWarunkow(k, nosnosc),
      ...wCzesciach('wymiarowanie', [...(miejsca.length > 0 ? [<TabelaWymiarowania key="tabela" miejsca={miejsca} plyta={jestPlyta(wynik)} zapisLiter={k.zapisLiter} />] : []), ...(pelne ? krokiWymiarowania(miejsca, k.zapisLiter, nowe) : [])]),
      ...(pelne ? wCzesciach('kroki', krokiWarunkow(nosnosc, kroki, nowe)) : []),
    ],
    uzytkowalnosc: uzytkowalnosc.length > 0 ? [...tabelaWarunkow(k, uzytkowalnosc), ...(pelne ? wCzesciach('kroki', krokiWarunkow(uzytkowalnosc, kroki, nowe)) : [])] : zdanie('Rys w tym elemencie norma nie każe sprawdzać, a innych warunków użytkowalności nie ma.'),
    przyjete: [...wCzesciach('przyjete', [przyjete(analiza), ...zbrojeniePlyty(k, wynik)]), ...zasadyKonstrukcyjne(k)],
  };
}

type DoZbrojenia = Pick<Wymiarowanie, 'strona' | 'MEd' | 'muEff' | 'xiEff' | 'As1' | 'AsMin' | 'AsWBelce' | 'kroki'> & Pick<WierszPlyty, 'rodzaj'>;
interface MiejsceZbrojenia {
  nazwy: string[];
  w: DoZbrojenia;
}

const TYLE_SAMO = 5e-3;

function wymiarowanie(wynik: Policzona): MiejsceZbrojenia[] {
  const { model, analiza } = wynik;
  if (bezWymiarowania(model)) return [];
  const plyty = jestPlyta(wynik) ? wymiarujPlyte(wynik) : [];
  const gorne = jestPlyta(wynik) ? pretyGorneWPrzesle(wynik) : [];
  const miejsca: MiejsceZbrojenia[] = [];
  const dodaj = (nazwa: string, w: DoZbrojenia) => {
    const takie = miejsca.find((q) => q.w.rodzaj === w.rodzaj && q.w.strona === w.strona && Math.abs(q.w.MEd - w.MEd) <= TYLE_SAMO * w.MEd && Math.abs(q.w.AsWBelce - w.AsWBelce) < 1e-6);
    if (takie) takie.nazwy.push(nazwa);
    else miejsca.push({ nazwy: [nazwa], w });
  };
  for (const m of miejscaWymiarowania(model)) {
    const w = plyty.find((q) => q.nazwa === m.nazwa) ?? wymiarujZginanie(model, analiza, m.strona, m);
    if (w) dodaj(m.nazwa, { ...w, rodzaj: m.rodzaj });
  }
  for (const w of gorne) dodaj(w.nazwa.replace(/, góra$/, ''), w);
  return miejsca;
}

const wspolnaNazwa = ([pierwsza, ...reszta]: readonly string[]): string => {
  const [slowo] = pierwsza!.split(' ');
  return reszta.length === 0 ? pierwsza! : `${slowo === 'Podpora' ? 'Podpory' : 'Przęsła'} ${[pierwsza!, ...reszta].map((q) => q.split(' ')[1]).join(', ')}`;
};

function TabelaWymiarowania({ miejsca, plyta, zapisLiter }: { miejsca: readonly MiejsceZbrojenia[]; plyta: boolean; zapisLiter: Zapis }) {
  const pole = plyta ? 'cm²/m' : 'cm²';
  return (
    <div>
      <h3>Pręty na zginanie</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Miejsce</th><th scope="col">M<sub>Ed</sub>, kNm</th><th scope="col">{zapisLiter === 'a0' ? <>A<sub>0</sub></> : <>μ<sub>eff</sub></>}</th><th scope="col">ξ<sub>eff</sub></th><th scope="col">A<sub>s1</sub>, {pole}</th><th scope="col">A<sub>s,min</sub>, {pole}</th><th scope="col">Przyjęto, {pole}</th></tr></thead>
        <tbody>
          {miejsca.map(({ nazwy, w }) => (
            <tr key={`${nazwy[0]}-${w.strona}`}><th scope="row">{wspolnaNazwa(nazwy)}, {w.strona === 'dol' ? 'dół' : 'góra'}</th><td>{zapis(w.MEd, 2)}</td><td>{zapis(w.muEff, 3)}</td><td>{zapis(w.xiEff ?? NaN, 3)}</td><td>{zapis(w.As1 / 100, 2)}</td><td>{zapis(w.AsMin / 100, 2)}</td><td><b>{zapis(w.AsWBelce / 100, 2)}</b></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const krokiWymiarowania = (miejsca: readonly MiejsceZbrojenia[], zapisLiter: Zapis, nowe: BezPowtorzen): ReactNode[] =>
  miejsca.flatMap(({ nazwy, w }) => krokiZNaglowkiem(`${nazwy[0]!}-${w.strona}`, <h3>{wspolnaNazwa(nazwy)}, pręty {w.strona === 'dol' ? 'dolne' : 'górne'}</h3>, nowe(wZapisie(w.kroki, zapisLiter))));

function wyrownanie(wynik: Policzona, pelne: boolean, nowe: BezPowtorzen): ReactNode[] {
  if (!jestPlyta(wynik) || wynik.plyta.metoda !== 'plastyczna') return [];
  const m = obieMetody(wynik.plyta);
  if (!m) return [];
  return wCzesciach('wyrownanie', [
    <div key="momenty">
      <h3>Momenty po wyrównaniu plastycznym</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Miejsce</th><th scope="col">Sprężyście, kNm</th><th scope="col">Po wyrównaniu, kNm</th><th scope="col">Różnica</th></tr></thead>
        <tbody>{jednakoweMomenty(m.miejsca).map((w) => <tr key={w.nazwa}><th scope="row">{w.nazwa}</th><td>{zapis(w.sprezysty, 2)}</td><td><b>{zapis(w.wyrownany, 2)}</b></td><td>{w.sprezysty > 0 ? `${zapis((w.wyrownany / w.sprezysty - 1) * 100, 0)}%` : '–'}</td></tr>)}</tbody>
      </table>
      <p className={notka.dopisek}>{m.dozwolona ? 'Obwiednia momentów wyżej jest już po wyrównaniu. Siła poprzeczna, reakcje i ugięcie zostają sprężyste. Wzory są dla co najmniej dwóch przęseł różnych do 20%, obciążenia równego na całej długości i stali klasy B albo C, a strefa ściskana może zająć najwyżej 0,25·d.' : m.powod}</p>
    </div>,
    ...(pelne ? krokiZNaglowkiem('wzory', <h3>Skąd te momenty</h3>, nowe(krokiWarunku(wynik, 'plyta-wyrownanie'))) : []),
  ]);
}

function TabelaZestawow({ p, o }: Pick<Kontekst, 'p' | 'o'>) {
  const e = p.element as Extract<Element, { rodzaj: 'slup' | 'stopa' }>;
  const { parametry } = e.rodzaj === 'slup' ? e.slup : e.stopa;
  const zestawy = zestawySil(p.sily.przekroje!, o.t.ustawienia.skladanie, parametry);
  return (
    <table className={notka.tabela}>
      <thead><tr><th scope="col">Zestaw obliczeniowy</th><th scope="col">N góra, kN</th><th scope="col">M góra, kNm</th><th scope="col">N dół, kN</th><th scope="col">M dół, kNm</th><th scope="col">H, kN</th></tr></thead>
      <tbody>{zestawy.map((z) => <tr key={z.id}><th scope="row">{NAZWY_ZESTAWOW[z.id]}</th><td>{liczba(z.N, 'sila')}</td><td>{liczba(z.M, 'moment')}</td><td>{liczba(z.Ndol, 'sila')}</td><td>{liczba(z.Mdol, 'moment')}</td><td>{liczba(z.H, 'sila')}</td></tr>)}</tbody>
    </table>
  );
}

const BEZ_PRETOW = 'Nie ma jeszcze prętów, więc nie ma czego sprawdzić.';

function zeSlupa(k: Kontekst, s: SlupUkladu | null): Rozdzialy {
  const { o, p, pelne } = k;
  const { slup } = p.element as Extract<Element, { rodzaj: 'slup' }>;
  const nowe = bezPowtorzen();
  const kroki: RozdzialKrokow[] = s && pelne ? krokiSlupaUkladu(s) : [];
  const sprawdzenia = s?.wynik.sprawdzenia ?? [];
  const z = s?.dane.zbrojenie;
  return {
    geometria: wCzesciach('geometria', [
      <Lista key="wymiary" wiersze={[
        ['Przekrój', wymiaryElementu(p.element)], ['Wysokość', zJednostka(slup.wysokosc, 'polozenie')], ['Podstawa', slup.podstawa === 'utwierdzenie' ? 'utwierdzona w stopie' : 'przegub'], ['Góra', 'trzyma ją strop'],
        ...(s ? [['Długość wyboczeniowa', [...new Set((['pion', 'bok'] as const).map((q) => zJednostka(s.dane.kierunki[q].l0, 'polozenie')))].join(' i ')] as const] : []),
      ]} />,
      ...otulina(k),
      ...krokiRozdzialow(kroki, ['slup-dane', 'dlugoscWyboczeniowa'], nowe),
    ]),
    statyka: wCzesciach('statyka', [<TabelaZestawow key="zestawy" p={p} o={o} />, ...krokiRozdzialow(kroki, ['slup-sily', 'slup-smuklosc', 'slup-imperfekcje', 'slup-momenty'], nowe)]),
    nosnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('kroki', krokiRozdzialow(kroki, ['slup-zbrojenie', 'slup-nosnosc', 'slup-ukosne', 'slup-scinanie', 'slup-pozar'], nowe))] : zdanie(BEZ_PRETOW),
    uzytkowalnosc: zdanie('Rys i skrócenia słupa program nie liczy. Słup jest ściskany, więc rys zwykle nie ma, ale przy dużym mimośrodzie trzeba je sprawdzić osobno.'),
    przyjete: s && z ? [
      ...wCzesciach('przyjete', [
        <div key="slup" className={css.przyjete}>
          <PrzekrojSlupa dane={s.dane} geometria={s.wynik.geometria} />
          <Lista wiersze={[
            ['Przekrój', wymiaryElementu(p.element)], ['Materiały', `${nazwaBetonu(s.dane.beton28)}, ${s.dane.stal.gatunek}`], ['Pręty', `${opisPretow(z.prety)}, ${zJednostka(s.wynik.geometria.As / 100, 'pole')}`],
            ['Strzemiona', `⌀${liczba(z.strzemiona.srednica, 'wymiar')} co ${zJednostka(z.strzemiona.rozstaw, 'wymiar')}, przy końcach co ${zJednostka(z.strzemiona.rozstawPrzyKoncach, 'wymiar')}${z.strzemiona.spinki ? ', ze spinkami' : ''}`],
            ['Otulina', zJednostka(z.otulina, 'wymiar')],
          ]} />
        </div>,
      ]),
      ...zasadyKonstrukcyjne(k), ...wCzesciach('kroki', krokiRozdzialow(kroki, ['slup-konstrukcja'], nowe)),
    ] : zdanie(BEZ_PRETOW),
  };
}

function zeStopy(k: Kontekst, s: Extract<StopaUkladu, { ok: true }> | null): Rozdzialy {
  const { o, p, pelne } = k;
  const { stopa } = p.element as Extract<Element, { rodzaj: 'stopa' }>;
  const nowe = bezPowtorzen();
  const kroki: RozdzialKrokow[] = s && pelne ? krokiStopy(s.dane, s.wynik) : [];
  const sprawdzenia = s?.wynik.sprawdzenia ?? [];
  const grunt = s?.dane.grunt;
  return {
    geometria: wCzesciach('geometria', [
      <Lista key="wymiary" wiersze={[
        ['Podstawa', `${zapis(stopa.B, 2)} × ${zapis(stopa.L, 2)}\u202fm, B leży wzdłuż podciągu`], ['Wysokość', zJednostka(stopa.wysokosc, 'polozenie')],
        ...(s ? [['Spód pod posadzką', zJednostka(s.dane.stopa.glebokosc, 'polozenie')] as const] : []),
        ...(grunt?.rodzaj === 'opor' ? [['Opór gruntu', `${zJednostka(grunt.q, 'nacisk')}, ${grunt.wartosc === 'obliczeniowy' ? 'obliczeniowy' : 'dopuszczalny'}`] as const] : []),
      ]} />,
      ...otulina(k),
      ...krokiRozdzialow(kroki, ['dane'], nowe),
    ]),
    statyka: wCzesciach('statyka', [<TabelaZestawow key="zestawy" p={p} o={o} />, ...krokiRozdzialow(kroki, ['obciazenia', 'naprezenia'], nowe)]),
    nosnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('kroki', krokiRozdzialow(kroki, ['grunt', 'przesuw', 'zginanie', 'zakotwienie', 'przebicie', 'scinanie'], nowe))] : zdanie(BEZ_PRETOW),
    uzytkowalnosc: [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'uzytkowalnosc')), ...zdanie('Osiadania program nie liczy.')],
    przyjete: s ? [
      ...wCzesciach('przyjete', [
        <div key="stopa" className={css.przyjete}>
          <PrzekrojStopy dane={s.dane} wynik={s.wynik} />
          <Lista wiersze={[
            ['Wymiary', wymiaryElementu(p.element)], ['Materiały', `${nazwaBetonu(s.dane.beton)}, ${s.dane.stal.gatunek}`],
            ...(['B', 'L'] as const).map((q) => [`Pręty wzdłuż ${q}`, `${s.wynik.prety[q].liczba}⌀${liczba(s.wynik.prety[q].srednica, 'wymiar')} co ${zJednostka(s.wynik.prety[q].rozstaw, 'wymiar')}${s.dane.stopa.zbrojenie.dolem === q ? ', na samym dole' : ''}`] as const),
            ['Otulina od spodu', zJednostka(s.dane.stopa.zbrojenie.otulina, 'wymiar')],
          ]} />
        </div>,
      ]),
      ...zasadyKonstrukcyjne(k),
    ] : zdanie(BEZ_PRETOW),
  };
}

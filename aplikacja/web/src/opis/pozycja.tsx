import type { ReactNode } from 'react';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { bezWymiarowania, GRUNTY, krokiStopy, miejscaWymiarowania, nazwaBetonu, obieMetody, pretyGorneWPrzesle, wykazPlyty, wymiarujPlyte, wymiarujZginanie, type Grunt, type Projekt, type RozdzialStopy, type Sprawdzenie, type Uwaga, type WarstwaGruntu, type WierszPlyty, type WynikAnalizy, type Wymiarowanie } from '@strzemie/silnik';
import { przesla } from '@strzemie/strop';
import { krokiSlupaUkladu, type Rozdzial, type SlupUkladu, type StopaUkladu } from '@strzemie/uklady';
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
import { opisPretow } from '../slup/model.ts';
import { WykresMN } from '../slup/WykresMN.tsx';
import { najgorszyKierunek, type Kierunek } from '../slup/wynik.ts';
import { jednakoweMomenty } from '../teczka/momenty.ts';
import { tytulPozycji, type PozycjaKartki, type WierszListy } from './kartka.ts';
import { otulinaPozycji, TabelaOtuliny } from './Otulina.tsx';
import { bezPowtorzen, krokiDzialu, krokiWarunkow, krokiZNaglowkiem, type BezPowtorzen } from './kroki.tsx';
import { PrzekrojSlupa, PrzekrojStopy } from './Rysunki.tsx';
import { RysunekZbrojeniaPlyty, TabelaStaliPlyty } from './ZbrojeniePlyty.tsx';
import { uwagiRachunku, type Rachunek } from './tresc.ts';
import css from './opis.module.css';

type Policzona = Extract<WynikAnalizy, { ok: true }>;

type RozdzialyRachunku = Record<'geometria' | 'statyka' | 'nosnosc' | 'uzytkowalnosc' | 'przyjete', ReactNode[]>;

export type Rozdzialy = RozdzialyRachunku & { readonly obciazenia: ReactNode[] };

export type NaglowekKartki = Pick<PozycjaKartki, 'id' | 'nr' | 'nazwa' | 'zdanie' | 'zle' | 'dopisek'> & { readonly uwagi: readonly Uwaga[] };

interface Kontekst {
  p: PozycjaKartki;
  pelne: boolean;
  zapisLiter: Zapis;
  szerokosc: number;
}

const NIC_W_ROZDZIALE = 'Program nic tu nie policzył.';

const TYTULY = ['Geometria', 'Zebranie obciążeń', 'Statyka', 'Nośność', 'Użytkowalność', 'Przyjęte rozwiązanie'] as const;

const UwagiProgramu = ({ uwagi }: Pick<NaglowekKartki, 'uwagi'>) => (
  <div className={css.dopisz}>
    <h3>Uwagi programu</h3>
    <ul>{uwagi.map((u) => <li key={u.tresc}><Tekst>{u.tresc}</Tekst></li>)}</ul>
  </div>
);

export const sekcjePozycji = (k: Kontekst, odNowejStrony = true): Sekcja[] => sekcjeKartki({ ...k.p, uwagi: uwagiRachunku(k.p.rachunek) }, { ...rozdzialy(k), obciazenia: [k.p.obciazenia] }, odNowejStrony);

export function sekcjeKartki(p: NaglowekKartki, r: Rozdzialy, odNowejStrony = true): Sekcja[] {
  const tresci = [r.geometria, r.obciazenia, r.statyka, r.nosnosc, r.uzytkowalnosc, r.przyjete].map((lista) => (lista.length > 0 ? lista : zdanie(NIC_W_ROZDZIALE)));

  return [
    {
      klucz: `${p.id}:tytul`, tytul: null, odNowejStrony,
      tresc: (
        <Kawalki>
          <div className={`${notka.tytulowa} ${css.tytulPozycji}`}><h1>{tytulPozycji(p)}</h1><p className={notka.wniosek} data-zle={p.zle || undefined}><Tekst>{p.zdanie}</Tekst></p>{p.dopisek ? <p>{p.dopisek}</p> : null}</div>
          {p.uwagi.length > 0 ? <UwagiProgramu uwagi={p.uwagi} /> : null}
        </Kawalki>
      ),
    },
    ...tresci.flatMap((lista, i) => lista.map((tresc, j): Sekcja => ({ klucz: `${p.id}:${i}-${j}`, tytul: j === 0 ? `${p.nr}.${i + 1}. ${TYTULY[i]}` : null, rozdzial: `${tytulPozycji(p)}, ${TYTULY[i]!.toLowerCase()}`, tresc }))),
  ];
}

function rozdzialy(k: Kontekst): RozdzialyRachunku {
  const { p: { rachunek: r } } = k;

  switch (r.rodzaj) {
    case 'plyta':
    case 'belka': return zBelki(k, r.projekt, r.wynik);
    case 'slup': return zeSlupa(k, r.wynik?.ok ? r.wynik : null);
    case 'stopa': return zeStopy(k, r.wynik?.ok ? r.wynik : null);
    default: return r satisfies never;
  }
}

export const wCzesciach = (klucz: string, czesci: readonly ReactNode[]): ReactNode[] => (czesci.length > 0 ? [<Kawalki key={klucz}>{czesci}</Kawalki>] : []);

export const zdanie = (tekst: string): ReactNode[] => [<Kawalki key="zdanie"><p>{tekst}</p></Kawalki>];

export const Lista = ({ wiersze }: { wiersze: readonly WierszListy[] }) =>
  <dl className={notka.dane}>{wiersze.map(([nazwa, tresc]) => <div key={nazwa}><dt>{nazwa}</dt><dd>{tresc}</dd></div>)}</dl>;

function otulina({ p }: Pick<Kontekst, 'p'>): ReactNode[] {
  const wiersze = otulinaPozycji(p);

  return wiersze.length > 0 ? [<TabelaOtuliny key="otulina" wiersze={wiersze} />] : [];
}

const zGrupy = (sprawdzenia: readonly Sprawdzenie[], grupa: Sprawdzenie['grupa']): Sprawdzenie[] => sprawdzenia.filter((s) => s.grupa === grupa && widoczny(s));

const CALOSC: Record<Rachunek['rodzaj'], string> = { plyta: 'cała płyta', belka: 'cała belka', slup: 'cały słup', stopa: 'cała stopa' };

const tabelaWarunkow = ({ p, pelne }: Kontekst, sprawdzenia: readonly Sprawdzenie[], tytul?: string): ReactNode[] => {
  const wiersze = pelne ? sprawdzenia : warunkiBelki(sprawdzenia);

  return wiersze.length > 0 ? [<WszystkieWarunki key="warunki" sprawdzenia={wiersze} calosc={CALOSC[p.rachunek.rodzaj]} {...(tytul !== undefined && { tytul })} />] : [];
};

function zasadyKonstrukcyjne(k: Kontekst): ReactNode[] {
  const zasady = zGrupy(k.p.sprawdzenia, 'konstrukcja');

  if (zasady.length === 0) return [];
  const spelnione = zasady.filter((s) => s.status !== 'przekroczone').length;
  const wynik = `Zasady konstrukcyjne: spełnione ${spelnione} z ${zasady.length}`;
  const tabela = tabelaWarunkow(k, zasady, wynik);

  return tabela.length > 0 ? tabela : zdanie(`${wynik}.`);
}

function zbrojeniePlyty({ p, szerokosc }: Kontekst, wynik: Policzona): ReactNode[] {
  if (!jestPlyta(wynik) || p.szerokoscPlytyM === undefined) return [];
  const wykaz = wykazPlyty(wynik, p.szerokoscPlytyM);

  return [
    <div key="rysunek"><h3>Rozmieszczenie prętów</h3><RysunekZbrojeniaPlyty plyta={wynik.plyta} wykaz={wykaz} szerokosc={szerokosc} /></div>,
    <TabelaStaliPlyty key="wykaz" wykaz={wykaz} />,
  ];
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

function zBelki(k: Kontekst, projekt: Projekt, wynik: WynikAnalizy): RozdzialyRachunku {
  const { p, pelne, szerokosc } = k;
  const podpory = [...projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const s = projekt.przekroj;

  const geometria = (kroki: readonly ReactNode[]): ReactNode[] => wCzesciach('geometria', [
    <Schemat key="schemat" projekt={{ ...projekt, obciazenia: [] }} szerokosc={szerokosc} podpis={() => ''} />,
    <Lista key="wymiary" wiersze={[
      ['Rozpiętości', opisPrzesel(przesla(podpory.map((q) => q.x)))],
      ['Szerokość podpór', [...new Set(podpory.map((q) => zJednostka(q.szerokosc, 'wymiar')))].join(' i ')],
      ['Przekrój', p.wymiary],
      ...(s.ksztalt === 'teowy' ? [['Półka, która współpracuje', `${liczba(s.bf, 'wymiar')} × ${zJednostka(s.hf, 'wymiar')}`] as const] : []),
      ...p.geometria,
    ]} />,
    ...otulina(k),
    ...kroki,
  ]);

  const przyjete = (analiza: Policzona['analiza'] | null): ReactNode => (
    <div key="przyjete" className={notka.przekrojIDane}>
      {(p.rachunek.rodzaj === 'plyta' ? [] : miejscaPrzekrojow(analiza, projekt.belka.dlugosc)).map((m) => <Przekroj key={m.rozciagana} projekt={projekt} miejsce={m} szerokosc={220} />)}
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
    statyka: [...wCzesciach('przed', p.silyPrzedWykresami), <Sily key="sily" projekt={projekt} analiza={analiza} szerokosc={szerokosc} />, ...wyrownanie(wynik, pelne, nowe), ...wCzesciach('dalej', p.silyPoWykresach)],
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

const W_KIERUNKU: Record<Kierunek, string> = { pion: 'zginanie na wysokości przekroju', bok: 'zginanie w bok', ukosnie: 'zginanie w obu kierunkach naraz' };

type DzialKrokow = keyof RozdzialyRachunku;

type IdRozdzialuSlupa = Extract<Rozdzial['id'], 'przechyl' | 'dlugoscWyboczeniowa' | `slup-${string}`>;

export const KROKI_SLUPA = {
  'slup-dane': 'geometria', dlugoscWyboczeniowa: 'geometria', przechyl: 'statyka', 'slup-sily': 'statyka', 'slup-smuklosc': 'statyka', 'slup-imperfekcje': 'statyka', 'slup-momenty': 'statyka',
  'slup-zbrojenie': 'nosnosc', 'slup-nosnosc': 'nosnosc', 'slup-ukosne': 'nosnosc', 'slup-scinanie': 'nosnosc', 'slup-pozar': 'nosnosc', 'slup-konstrukcja': 'przyjete',
} as const satisfies Record<IdRozdzialuSlupa, DzialKrokow>;

export const KROKI_STOPY = {
  dane: 'geometria', obciazenia: 'statyka', naprezenia: 'statyka', grunt: 'nosnosc', przesuw: 'nosnosc', zginanie: 'nosnosc', zakotwienie: 'nosnosc', przebicie: 'nosnosc', scinanie: 'nosnosc',
  warstwy: 'nosnosc', osiadanie: 'uzytkowalnosc',
} as const satisfies Record<RozdzialStopy['id'], DzialKrokow>;

const BEZ_PRETOW = 'Nie ma jeszcze prętów, więc nie ma czego sprawdzić.';

const WYSOKOSC_KRZYWEJ_PX = 340;

function KrzywaNosnosci({ s, szerokosc }: { s: SlupUkladu; szerokosc: number }) {
  const nr = s.wynik.miarodajny;
  const z = s.wynik.zestawy[nr]!;
  const kierunek = najgorszyKierunek(z);

  return (
    <figure className={css.krzywa}>
      <h3>Krzywa nośności, {W_KIERUNKU[kierunek]}</h3>
      <WykresMN w={{ s }} nr={nr} kierunek={kierunek} szer={szerokosc} wys={WYSOKOSC_KRZYWEJ_PX} waski={false} onPrzesun={null} />
      <figcaption>Duże punkty to zestaw {z.zestaw.nazwa}, który decyduje, a małe to pozostałe. Punkt w środku krzywej znaczy, że przekrój wytrzyma.</figcaption>
    </figure>
  );
}

function zeSlupa(k: Kontekst, s: SlupUkladu | null): RozdzialyRachunku {
  const { p, pelne, szerokosc } = k;
  const nowe = bezPowtorzen();
  const kroki = s && pelne ? krokiSlupaUkladu(s) : [];
  const wDziale = (dzial: DzialKrokow): ReactNode[] => krokiDzialu(kroki, KROKI_SLUPA, dzial, nowe);
  const sprawdzenia = s?.wynik.sprawdzenia ?? [];
  const z = s?.dane.zbrojenie;

  return {
    geometria: wCzesciach('geometria', [
      <Lista key="wymiary" wiersze={[
        ['Przekrój', p.wymiary], ...p.geometria,
        ...(s ? [['Długość wyboczeniowa', [...new Set((['pion', 'bok'] as const).map((q) => zJednostka(s.dane.kierunki[q].l0, 'polozenie')))].join(' i ')] as const] : []),
      ]} />,
      ...otulina(k),
      ...wDziale('geometria'),
    ]),
    statyka: wCzesciach('statyka', [...p.silyPrzedWykresami, ...wDziale('statyka')]),
    nosnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('krzywa', [<KrzywaNosnosci key="krzywa" s={s} szerokosc={szerokosc} />]), ...wCzesciach('kroki', wDziale('nosnosc'))] : zdanie(BEZ_PRETOW),
    uzytkowalnosc: zdanie('Rys i skrócenia słupa program nie liczy. Słup jest ściskany, więc rys zwykle nie ma, ale przy dużym mimośrodzie trzeba je sprawdzić osobno.'),
    przyjete: s && z ? [
      ...wCzesciach('przyjete', [
        <div key="slup" className={css.przyjete}>
          <PrzekrojSlupa dane={s.dane} geometria={s.wynik.geometria} />
          <Lista wiersze={[
            ['Przekrój', p.wymiary], ['Materiały', `${nazwaBetonu(s.dane.beton28)}, ${s.dane.stal.gatunek}`], ['Pręty', `${opisPretow(z.prety)}, ${zJednostka(s.wynik.geometria.As / 100, 'pole')}`],
            ['Strzemiona', `⌀${liczba(z.strzemiona.srednica, 'wymiar')} co ${zJednostka(z.strzemiona.rozstaw, 'wymiar')}, przy końcach co ${zJednostka(z.strzemiona.rozstawPrzyKoncach, 'wymiar')}${z.strzemiona.spinki ? ', ze spinkami' : ''}`],
            ['Otulina', zJednostka(z.otulina, 'wymiar')],
          ]} />
        </div>,
      ]),
      ...zasadyKonstrukcyjne(k), ...wCzesciach('kroki', wDziale('przyjete')),
    ] : zdanie(BEZ_PRETOW),
  };
}

type Parametry = Extract<Grunt, { rodzaj: 'parametry' }>;

const wytrzymaloscGruntu = ({ fi, c, cu, ciezar }: Pick<Parametry, 'fi' | 'c' | 'cu' | 'ciezar'>): string =>
  [`φ′ = ${zapisKrotko(fi, 1)}°`, `c′ = ${zapisKrotko(c, 1)} kPa`, ...(cu === undefined ? [] : [`c_u = ${zapisKrotko(cu, 1)} kPa`]), `γ = ${zapisKrotko(ciezar, 1)} kN/m³`].join(', ');

const opisWody = (woda: number | undefined): string => (woda === undefined ? 'Bez wody.' : `Woda ${zapisKrotko(woda)} m pod terenem.`);

function opisWarstwy(w: WarstwaGruntu, nr: number, warstwy: readonly WarstwaGruntu[]): string {
  const spod = warstwy[nr + 1]?.strop;
  const zasieg = spod === undefined ? `od ${zapisKrotko(w.strop)} m` : `${zapisKrotko(w.strop)}–${zapisKrotko(spod)} m`;

  return `${GRUNTY[w.rodzaj].nazwa} ${zasieg}: ${wytrzymaloscGruntu(w)}`;
}

function opisGruntu(g: Grunt): WierszListy {
  switch (g.rodzaj) {
    case 'opor': return ['Opór gruntu', `${zJednostka(g.q, 'nacisk')}, ${g.wartosc === 'obliczeniowy' ? 'obliczeniowy' : 'dopuszczalny'}`];
    case 'parametry': {
      return ['Grunt', <Tekst key="grunt">{`${wytrzymaloscGruntu(g)}. ${opisWody(g.woda)}${g.slabsza ? ` Głębiej słabsza warstwa: ${wytrzymaloscGruntu(g.slabsza)}.` : ''}`}</Tekst>];
    }

    case 'profil': return ['Grunt od terenu w głąb', <Tekst key="grunt">{`${g.warstwy.map(opisWarstwy).join('. ')}. ${opisWody(g.woda)}`}</Tekst>];

    default: return g satisfies never;
  }
}

function zeStopy(k: Kontekst, s: Extract<StopaUkladu, { ok: true }> | null): RozdzialyRachunku {
  const { p, pelne } = k;
  const nowe = bezPowtorzen();
  const kroki = s && pelne ? krokiStopy(s.dane, s.wynik).filter((r) => !(p.silySaWTabeli && r.id === 'obciazenia')) : [];
  const wDziale = (dzial: DzialKrokow): ReactNode[] => krokiDzialu(kroki, KROKI_STOPY, dzial, nowe);
  const sprawdzenia = s?.wynik.sprawdzenia ?? [];
  const bezOsiadania = s?.wynik.nieObejmuje.find(({ id }) => id === 'osiadanie');

  return {
    geometria: wCzesciach('geometria', [
      <Lista key="wymiary" wiersze={[
        ...p.geometria,
        ...(s ? [['Głębokość do spodu', zJednostka(s.dane.stopa.glebokosc, 'polozenie')] as const] : []),
        ...(s ? [opisGruntu(s.dane.grunt)] : []),
      ]} />,
      ...otulina(k),
      ...wDziale('geometria'),
    ]),
    statyka: wCzesciach('statyka', [...p.silyPrzedWykresami, ...wDziale('statyka')]),
    nosnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('kroki', wDziale('nosnosc'))] : zdanie(BEZ_PRETOW),
    uzytkowalnosc: [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'uzytkowalnosc')), ...wCzesciach('kroki', wDziale('uzytkowalnosc')), ...(bezOsiadania ? zdanie(bezOsiadania.tresc) : [])],
    przyjete: s ? [
      ...wCzesciach('przyjete', [
        <div key="stopa" className={css.przyjete}>
          <PrzekrojStopy dane={s.dane} wynik={s.wynik} />
          <Lista wiersze={[
            ['Wymiary', p.wymiary], ['Materiały', `${nazwaBetonu(s.dane.beton)}, ${s.dane.stal.gatunek}`],
            ...(['B', 'L'] as const).map((q) => [`Pręty wzdłuż ${q}`, `${s.wynik.prety[q].liczba}⌀${liczba(s.wynik.prety[q].srednica, 'wymiar')} co ${zJednostka(s.wynik.prety[q].rozstaw, 'wymiar')}${s.dane.stopa.zbrojenie.dolem === q ? ', na samym dole' : ''}`] as const),
            ['Otulina od spodu', zJednostka(s.dane.stopa.zbrojenie.otulina, 'wymiar')],
          ]} />
        </div>,
      ]),
      ...zasadyKonstrukcyjne(k),
    ] : zdanie(BEZ_PRETOW),
  };
}

import type { ReactNode } from 'react';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { bezWymiarowania, dwieDrogi, ileStrzemion, krokiStopy, miejscaWymiarowania, nazwaBetonu, obieMetody, pretyGorneWPrzesle, wykazPlyty, wymiarujPlyte, wymiarujZginanie, zakotwieniePretowSlupa, type DwieDrogi, type Grunt, type Projekt, type RozdzialStopy, type Sprawdzenie, type Uwaga, type WierszPlyty, type WynikAnalizy, type Wymiarowanie } from '@strzemie/silnik';
import { przesla } from '@strzemie/strop';
import { krokiSlupaUkladu, opisPretaStalowego, type BelkaStalowaUkladu, type PretStalowyUkladu, type Rozdzial, type SlupUkladu, type StopaUkladu } from '@strzemie/uklady';
import { ktoTrzymaSlowem, masaNaMetr } from '../stal/slowa.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import notka from '../notka/notka.module.css';
import { Dane, Przekroj } from '../notka/Podsumowanie.tsx';
import { Sily } from '../notka/Sily.tsx';
import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import { miejscaPrzekrojow } from '../notka/tresc.ts';
import { TabelaNaKartki } from '../notka/TabelaNaKartki.tsx';
import { WszystkieWarunki } from '../notka/Warunki.tsx';
import { dokladnie, NAZWA_DROGI, uproszczenie } from '../obliczenia/drogi.ts';
import { krokiWarunku } from '../obliczenia/kroki.ts';
import { wZapisie, type Zapis } from '../obliczenia/oznaczenia.ts';
import { uwagiDlaCzytelnika } from '../notka/dla-czytelnika.ts';
import { TekstNaKartce } from '../notka/TekstNaKartce.tsx';
import { widoczny } from '../powloka/werdykt.ts';
import { Schemat } from '../przyklady/Schemat.tsx';
import { jestPlyta } from '../stan/analiza.ts';
import { krokiWarunkuSlupa, krokiWarunkuStopy } from '@strzemie/edycja/kroki-warunku';
import { opisPretow } from '@strzemie/edycja/slup';
import { WykresMN } from '../slup/WykresMN.tsx';
import { najgorszyKierunek, type Kierunek } from '../slup/wynik.ts';
import { SKAD_PRETY_SLUPA } from '../stopa/slowa.ts';
import { jednakoweMomenty } from '../teczka/momenty.ts';
import { jestSilaPodluzna, OPIS_SILY_PODLUZNEJ, pominieteZSilami, type MiejsceZSilami } from '@strzemie/edycja/wymiarowanie-rygla';
import { tytulPozycji, type PolkaKartki, type PozycjaKartki, type WierszListy } from './kartka.ts';
import { otulinaPozycji, TabelaOtuliny } from './Otulina.tsx';
import { bezPowtorzen, krokiDecydujacego, krokiDzialu, krokiWarunkow, krokiZNaglowkiem, type BezPowtorzen, type RachunekWarunku } from './kroki.tsx';
import { PrzekrojSlupa, PrzekrojStopy } from './Rysunki.tsx';
import { opisWody, TabelaGruntu, WarstewkiNaKartce } from './grunt.tsx';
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
    <ul>{uwagiDlaCzytelnika(uwagi).map((u) => <li key={u.tresc}><TekstNaKartce>{u.tresc}</TekstNaKartce></li>)}</ul>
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
          <div className={`${notka.tytulowa} ${css.tytulPozycji}`}><h1>{tytulPozycji(p)}</h1><p className={notka.wniosek} data-zle={p.zle || undefined}><TekstNaKartce>{p.zdanie}</TekstNaKartce></p>{p.dopisek ? <p>{p.dopisek}</p> : null}</div>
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
    case 'belkaStalowa': return zeStali(k, r.wynik.ok ? r.wynik : null);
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

const CALOSC: Record<Rachunek['rodzaj'], string> = { plyta: 'cała płyta', belka: 'cała belka', slup: 'cały słup', stopa: 'cała stopa', belkaStalowa: 'cała belka' };

const tabelaWarunkow = ({ p }: Pick<Kontekst, 'p'>, sprawdzenia: readonly Sprawdzenie[], tytul?: string): ReactNode[] =>
  (sprawdzenia.length > 0 ? [<WszystkieWarunki key="warunki" sprawdzenia={sprawdzenia} calosc={CALOSC[p.rachunek.rodzaj]} {...(tytul !== undefined && { tytul })} />] : []);

function zasadyKonstrukcyjne(k: Pick<Kontekst, 'p'>): ReactNode[] {
  const zasady = zGrupy(k.p.sprawdzenia, 'konstrukcja');

  const spelnione = zasady.filter((s) => s.status !== 'przekroczone').length;

  return tabelaWarunkow(k, zasady, `Zasady konstrukcyjne: spełnione ${spelnione} z ${zasady.length}`);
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

const wierszWstepny = ({ wstepne }: PozycjaKartki): WierszListy[] => (wstepne ? [['Wymiary wstępne', <TekstNaKartce key="wstepne">{`${wstepne.zdanie}.`}</TekstNaKartce>]] : []);

const krokiWstepne = ({ p: { wstepne }, pelne, zapisLiter }: Kontekst): ReactNode[] => (pelne && wstepne ? krokiZNaglowkiem('wstepne', <h3>Wymiary wstępne</h3>, wZapisie(wstepne.kroki, zapisLiter)) : []);

function oPrzyjetejPolce({ przyjeta, miejsca }: PolkaKartki): string {
  const wezsze = miejsca.flatMap((m) => (m.bEff < przyjeta - 1 ? [m.nazwa.charAt(0).toLowerCase() + m.nazwa.slice(1)] : []));
  const calosc = `Do obliczeń przyjęto jedną szerokość, ${mm(przyjeta)}`;

  return wezsze.length === 0 ? `${calosc}. Nigdzie nie jest większa od współpracującej.` : `${calosc}. To więcej, niż współpracuje tu: ${wezsze.join(', ')}. Wpisz mniejszą szerokość półki.`;
}

function szerokoscPolki({ p: { polka }, pelne }: Kontekst): ReactNode[] {
  if (!polka) return [];

  return [
    <div key="polka">
      <h3>Szerokość współpracująca płyty</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Miejsce</th><th scope="col">l<sub>0</sub></th><th scope="col">b<sub>eff</sub></th></tr></thead>
        <tbody>{polka.miejsca.map((m) => <tr key={m.nazwa}><th scope="row">{m.nazwa}</th><td>{zJednostka(m.l0, 'polozenie')}</td><td>{mm(m.bEff)}</td></tr>)}</tbody>
      </table>
      <p className={notka.dopisek}>{oPrzyjetejPolce(polka)} Wzór (5.7a), 5.3.2.1.</p>
    </div>,
    ...(pelne ? polka.miejsca.flatMap((m) => krokiZNaglowkiem(`polka-${m.nazwa}`, <h3>{m.nazwa}, szerokość współpracująca</h3>, m.kroki)) : []),
  ];
}

const NAPIS_ROZNICY = 5e-4;

function silyZTablicIProgramu({ p: { tablice }, pelne }: Kontekst): ReactNode[] {
  if (!tablice) return [];

  return wCzesciach('tablice', [
    <TabelaNaKartki
      key="tablice"
      nazwa="Siły z tablic i z programu"
      naglowek={<tr><th scope="col">Miejsce</th><th scope="col">Siła</th><th scope="col">Z tablic</th><th scope="col">Z programu</th><th scope="col">Różnica</th></tr>}
      wiersze={tablice.wiersze.map((w) => {
        const roznica = w.zTablic / w.zProgramu - 1;

        return <tr key={w.nazwa}><th scope="row">{w.nazwa}</th><td>{w.wielkosc === 'moment' ? 'M, kNm' : 'V, kN'}</td><td>{liczba(w.zTablic, w.wielkosc)}</td><td><b>{liczba(w.zProgramu, w.wielkosc)}</b></td><td>{Math.abs(roznica) < NAPIS_ROZNICY ? '0%' : `${roznica > 0 ? '+' : ''}${zapis(roznica * 100, 1)}%`}</td></tr>;
      })}
      dopisek={`${tablice.roznicaPrzesel < NAPIS_ROZNICY ? 'Przęsła są równe, jak w tablicach.' : `Najdłuższe przęsło jest o ${zapis(tablice.roznicaPrzesel * 100, 1)}% dłuższe od najkrótszego, a tablice są dla równych.`} Nad podporą program daje mniejszy moment, bo liczy go z szerokością podpory, 5.3.2.2(4). Dalej idą siły z programu.`}
    />,
    ...(pelne ? krokiZNaglowkiem('z-tablic', <h3>Siły z tablic, wzory</h3>, tablice.kroki) : []),
  ]);
}

const drogaNaKartce = ({ rodzaj, gdzie }: DwieDrogi): string => `${NAZWA_DROGI[rodzaj]}, ${gdzie}`;

const bezLiczenia = (d: DwieDrogi): string => (d.uproszczona ? `${d.rodzaj === 'rysa' ? '' : 'l/d = '}${uproszczenie(d)}, ${d.uproszczona.wystarcza ? 'wystarczy' : 'trzeba policzyć'}` : (d.powod ?? ''));

function rysyIUgiecieDwiemaDrogami({ p, pelne }: Kontekst, wynik: Policzona, nowe: BezPowtorzen): ReactNode[] {
  const drogi = p.rachunek.rodzaj === 'belka' ? dwieDrogi(wynik) : [];

  if (drogi.length === 0) return [];

  return wCzesciach('dwie-drogi', [
    <TabelaNaKartki
      key="dwie-drogi"
      nazwa="Rysy i ugięcie dwiema drogami"
      naglowek={<tr><th scope="col">Co i gdzie</th><th scope="col" className={notka.doLewej}>Bez liczenia, 7.3.3 i 7.4.2</th><th scope="col">Dokładnie, 7.3.4 i 7.4.3</th></tr>}
      wiersze={drogi.map((d) => <tr key={drogaNaKartce(d)}><th scope="row">{drogaNaKartce(d)}</th><td className={`${notka.doLewej} ${notka.lamany}`}>{bezLiczenia(d)}</td><td>{dokladnie(d)}</td></tr>)}
      dopisek="Pierwsza droga mówi tylko, kiedy rysy i ugięcia nie trzeba liczyć. Rozstrzyga druga."
    />,
    ...(pelne ? drogi.flatMap((d) => (d.uproszczona ? krokiZNaglowkiem(`bez-liczenia-${drogaNaKartce(d)}`, <h3>{drogaNaKartce(d)}, bez liczenia</h3>, nowe(d.uproszczona.kroki)) : [])) : []),
  ]);
}

function zBelki(k: Kontekst, projekt: Projekt, wynik: WynikAnalizy): RozdzialyRachunku {
  const { p, pelne, szerokosc } = k;
  const podpory = [...projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const s = projekt.przekroj;

  const geometria = (kroki: readonly ReactNode[]): ReactNode[] => wCzesciach('geometria', [
    <Schemat key="schemat" projekt={{ ...projekt, obciazenia: [] }} szerokosc={szerokosc} podpis={() => ''} />,
    <Lista key="wymiary" wiersze={[
      ['Rozpiętości', opisPrzesel(przesla(podpory.map((q) => q.x)))],
      ...(p.swiatlo && p.swiatlo.length > 0 ? [['Światło', `${p.swiatlo.map((q) => zapis(q.ln, 2)).join(' + ')}\u202fm, między licami podpór`] as const] : []),
      ['Szerokość podpór', [...new Set(podpory.map((q) => zJednostka(q.szerokosc, 'wymiar')))].join(' i ')],
      ['Przekrój', p.wymiary],
      ...(s.ksztalt === 'teowy' ? [['Półka, która współpracuje', `${liczba(s.bf, 'wymiar')} × ${zJednostka(s.hf, 'wymiar')}`] as const] : []),
      ...p.geometria,
      ...wierszWstepny(p),
    ]} />,
    ...otulina(k),
    ...(pelne && p.swiatlo && p.swiatlo.length > 0 ? krokiZNaglowkiem('swiatlo', <h3>Rozpiętości ze światła</h3>, p.swiatlo.map((q) => q.krok)) : []),
    ...krokiWstepne(k),
    ...szerokoscPolki(k),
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
  const krokiWybranych = (grupa: readonly Sprawdzenie[]): ReactNode[] => (pelne ? krokiWarunkow(grupa, kroki, nowe) : krokiDecydujacego(grupa, (id) => ({ kroki: kroki(id) }), nowe));
  const oOtulinie = analiza.sprawdzenia.filter((q) => q.id === 'otulina' || q.id === 'plyta-otulina');
  const miejsca = wymiarowanie(wynik, p.doZbrojenia);

  return {
    geometria: geometria(pelne ? krokiWarunkow(oOtulinie, kroki, nowe) : []),
    statyka: [...wCzesciach('przed', p.silyPrzedWykresami), <Sily key="sily" projekt={projekt} analiza={analiza} szerokosc={szerokosc} />, ...silyZTablicIProgramu(k), ...wyrownanie(wynik, pelne, nowe), ...wCzesciach('dalej', p.silyPoWykresach)],
    nosnosc: [
      ...tabelaWarunkow(k, nosnosc),
      ...wCzesciach('wymiarowanie', [...(miejsca.length > 0 ? [<TabelaWymiarowania key="tabela" miejsca={miejsca} plyta={jestPlyta(wynik)} zapisLiter={k.zapisLiter} />] : bezTabeli(wynik)), ...(pelne ? krokiWymiarowania(miejsca, k.zapisLiter, nowe) : [])]),
      ...wCzesciach('kroki', krokiWybranych(nosnosc)),
    ],
    uzytkowalnosc: uzytkowalnosc.length > 0 ? [...tabelaWarunkow(k, uzytkowalnosc), ...rysyIUgiecieDwiemaDrogami(k, wynik, nowe), ...wCzesciach('kroki', krokiWybranych(uzytkowalnosc))] : zdanie('Rys w tym elemencie norma nie każe sprawdzać, a innych warunków użytkowalności nie ma.'),
    przyjete: [...wCzesciach('przyjete', [przyjete(analiza), ...zbrojeniePlyty(k, wynik)]), ...zasadyKonstrukcyjne(k)],
  };
}

type DoZbrojenia = Partial<Pick<Wymiarowanie, 'NEd'>> & Pick<Wymiarowanie, 'strona' | 'MEd' | 'muEff' | 'xiEff' | 'As1' | 'AsMin' | 'AsWBelce' | 'kroki'> & Pick<WierszPlyty, 'rodzaj'>;

interface MiejsceZbrojenia {
  nazwy: string[];
  w: DoZbrojenia;
}

const TYLE_SAMO = 5e-3;

function bezTabeli(wynik: Policzona): ReactNode[] {
  const powod = bezWymiarowania(wynik.model, pominieteZSilami(wynik));

  return powod ? [<div key="tabela"><h3>Pręty na zginanie</h3><p>{powod}</p></div>] : [];
}

const zPodanychSil = ({ model, analiza }: Policzona, miejsca: readonly MiejsceZSilami[]): MiejsceZbrojenia[] => miejsca.flatMap((m) => {
  const w = wymiarujZginanie(model, analiza, m.strona, m, m.sily);

  return w ? [{ nazwy: [m.nazwa], w: { ...w, rodzaj: m.rodzaj } }] : [];
});

function wymiarowanie(wynik: Policzona, zSilami: readonly MiejsceZSilami[] | null | undefined): MiejsceZbrojenia[] {
  const { model, analiza } = wynik;

  if (zSilami) return zPodanychSil(wynik, zSilami);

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
  const zSila = jestSilaPodluzna(miejsca.map(({ w }) => w));

  return (
    <div>
      <h3>Pręty na zginanie</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Miejsce</th><th scope="col">M<sub>Ed</sub>, kNm</th>{zSila ? <th scope="col">N<sub>Ed</sub>, kN</th> : null}<th scope="col">{zapisLiter === 'a0' ? <>A<sub>0</sub></> : <>μ<sub>eff</sub></>}</th><th scope="col">ξ<sub>eff</sub></th><th scope="col">A<sub>s1</sub>, {pole}</th><th scope="col">A<sub>s,min</sub>, {pole}</th><th scope="col">Przyjęto, {pole}</th></tr></thead>
        <tbody>
          {miejsca.map(({ nazwy, w }) => (
            <tr key={`${nazwy[0]}-${w.strona}`}><th scope="row">{wspolnaNazwa(nazwy)}, {w.strona === 'dol' ? 'dół' : 'góra'}</th><td>{zapis(w.MEd, 2)}</td>{zSila ? <td>{zapis(w.NEd ?? 0, 1)}</td> : null}<td>{zapis(w.muEff, 3)}</td><td>{zapis(w.xiEff ?? NaN, 3)}</td><td>{zapis(w.As1 / 100, 2)}</td><td>{zapis(w.AsMin / 100, 2)}</td><td><b>{zapis(w.AsWBelce / 100, 2)}</b></td></tr>
          ))}
        </tbody>
      </table>
      {zSila ? <p className={notka.dopisek}>{OPIS_SILY_PODLUZNEJ}</p> : null}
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
  'slup-zbrojenie': 'nosnosc', 'slup-nosnosc': 'nosnosc', 'slup-ukosne': 'nosnosc', 'slup-scinanie': 'nosnosc', 'slup-skrecanie': 'nosnosc', 'slup-rysy': 'uzytkowalnosc', 'slup-pozar': 'nosnosc', 'slup-konstrukcja': 'przyjete',
} as const satisfies Record<IdRozdzialuSlupa, DzialKrokow>;

export const KROKI_STOPY = {
  dane: 'geometria', obciazenia: 'statyka', naprezenia: 'statyka', grunt: 'nosnosc', przesuw: 'nosnosc', zginanie: 'nosnosc', zakotwienie: 'nosnosc', przebicie: 'nosnosc', scinanie: 'nosnosc', polaczenie: 'nosnosc',
  warstwy: 'nosnosc', osiadanie: 'uzytkowalnosc', rysy: 'uzytkowalnosc',
} as const satisfies Record<RozdzialStopy['id'], DzialKrokow>;

const BEZ_PRETOW = 'Nie ma jeszcze prętów, więc nie ma czego sprawdzić.';

const WYSOKOSC_KRZYWEJ_PX = 226;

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

const NAZWY_SIL = [['N', 'Siła podłużna', 'sila'], ['Vz', 'Siła poprzeczna', 'sila'], ['Vy', 'Siła poprzeczna w bok', 'sila'], ['My', 'Moment', 'moment'], ['Mz', 'Moment w bok', 'moment']] as const;

function najwiekszeSily({ przekroje }: PretStalowyUkladu['wynik']): WierszListy[] {
  const sily = Object.values(przekroje).map((q) => q.sily);

  return NAZWY_SIL.flatMap(([co, nazwa, wielkosc]) => {
    const najwieksza = Math.max(...sily.map((s) => Math.abs(s[co]))) / (wielkosc === 'sila' ? 1e3 : 1e6);

    return najwieksza > 0.005 ? [[nazwa, zJednostka(najwieksza, wielkosc)] as const] : [];
  });
}

function silyStali(w: BelkaStalowaUkladu | PretStalowyUkladu): WierszListy[] {
  if (w.rodzaj === 'dowolna') return najwiekszeSily(w.wynik);

  return [['Obciążenie obliczeniowe', `${zapis(w.belka.obliczenioweKNm, 2)}\u202fkN/m`], ['Największy moment', zJednostka(w.wynik.MEdKNm, 'moment')], ['Siła przy podporze', zJednostka(w.wynik.VEdKN, 'sila')]];
}

function zeStali(k: Kontekst, w: BelkaStalowaUkladu | PretStalowyUkladu | null): RozdzialyRachunku {
  const { p, pelne } = k;

  if (!w) return { geometria: wCzesciach('geometria', [<Lista key="wymiary" wiersze={p.geometria} />]), statyka: zdanie('Bez wyniku.'), nosnosc: zdanie('Bez wyniku.'), uzytkowalnosc: zdanie('Bez wyniku.'), przyjete: zdanie('Bez wyniku.') };
  const { wynik, sprawdzenia, kroki } = w;
  const belka = opisPretaStalowego(w);
  const nowe = bezPowtorzen();
  const grupa = (id: string): ReactNode[] => kroki.flatMap((g) => (pelne && g.id === id ? krokiZNaglowkiem(id, <h3>{g.nazwa}</h3>, nowe(g.kroki)) : []));
  const dzial = (ktory: Sprawdzenie['grupa']): ReactNode[] => zGrupy(sprawdzenia, ktory).flatMap((s) => grupa(s.id));
  const krokiWybranych = (ktory: Sprawdzenie['grupa']): ReactNode[] => (pelne ? dzial(ktory) : krokiDecydujacego(zGrupy(sprawdzenia, ktory), (id) => kroki.find((g) => g.id === id) ?? null, nowe));
  const masa = `${zapis(masaNaMetr(belka.przekroj), 1)}\u202fkg/m`;

  return {
    geometria: wCzesciach('geometria', [
      <Lista key="wymiary" wiersze={[[w.rodzaj === 'rownomierna' ? 'Rozpiętość' : 'Długość', zJednostka(belka.dlugoscM, 'polozenie')], ['Profil', `${belka.przekroj.nazwa}, ${masa}`], ['Górny pas trzyma', ktoTrzymaSlowem(belka)], ['Obciążenie leży', belka.obciazenieNa === 'gornyPas' ? 'na górnym pasie' : 'w osi belki']]} />,
      ...grupa('przekroj'),
    ]),
    statyka: wCzesciach('statyka', [
      <Lista key="sily" wiersze={silyStali(w)} />,
      ...grupa('obciazenie'),
    ]),
    nosnosc: [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('kroki', krokiWybranych('nosnosc')), ...zasadyKonstrukcyjne(k), ...wCzesciach('zasady', dzial('konstrukcja'))],
    uzytkowalnosc: [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'uzytkowalnosc')), ...wCzesciach('ugiecie', krokiWybranych('uzytkowalnosc'))],
    przyjete: wCzesciach('przyjete', [<Lista key="przyjete" wiersze={[['Profil', belka.przekroj.nazwa], ['Stal', `${belka.gatunek}, f_y = ${zapis(wynik.fy, 0)}\u202fMPa`], ['Masa', masa]]} />]),
  };
}

function rachunekSlupa(s: SlupUkladu, id: string): RachunekWarunku | null {
  const r = krokiWarunkuSlupa(s, id);

  return r && { kroki: r.kroki, dlaCzego: s.dane.zestawy.length > 1 ? `Zestaw sił: ${r.zestaw}` : undefined };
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
        ['Przekrój', p.wymiary], ...p.geometria, ...wierszWstepny(p),
        ...(s ? [['Długość wyboczeniowa', [...new Set((['pion', 'bok'] as const).map((q) => zJednostka(s.dane.kierunki[q].l0, 'polozenie')))].join(' i ')] as const] : []),
      ]} />,
      ...otulina(k),
      ...krokiWstepne(k),
      ...wDziale('geometria'),
    ]),
    statyka: wCzesciach('statyka', [...p.silyPrzedWykresami, ...wDziale('statyka')]),
    nosnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('krzywa', [<KrzywaNosnosci key="krzywa" s={s} szerokosc={szerokosc} />]), ...wCzesciach('kroki', pelne ? wDziale('nosnosc') : krokiDecydujacego(zGrupy(sprawdzenia, 'nosnosc'), (id) => rachunekSlupa(s, id), nowe))] : zdanie(BEZ_PRETOW),
    uzytkowalnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'uzytkowalnosc')), ...wCzesciach('kroki', pelne ? wDziale('uzytkowalnosc') : krokiDecydujacego(zGrupy(sprawdzenia, 'uzytkowalnosc'), (id) => rachunekSlupa(s, id), nowe))] : zdanie(BEZ_PRETOW),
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

type PoliczonaStopa = Extract<StopaUkladu, { ok: true }>;

const wytrzymaloscGruntu = ({ fi, c, cu, ciezar }: Pick<Parametry, 'fi' | 'c' | 'cu' | 'ciezar'>): string =>
  [`φ′ = ${zapisKrotko(fi, 1)}°`, `c′ = ${zapisKrotko(c, 1)} kPa`, ...(cu === undefined ? [] : [`c_u = ${zapisKrotko(cu, 1)} kPa`]), `γ = ${zapisKrotko(ciezar, 1)} kN/m³`].join(', ');

function opisGruntu(g: Grunt): WierszListy | null {
  switch (g.rodzaj) {
    case 'opor': return ['Opór gruntu', `${zJednostka(g.q, 'nacisk')}, ${g.wartosc === 'obliczeniowy' ? 'obliczeniowy' : 'dopuszczalny'}`];
    case 'parametry': {
      return ['Grunt', <TekstNaKartce key="grunt">{`${wytrzymaloscGruntu(g)}. ${opisWody(g.woda)}${g.slabsza ? ` Głębiej słabsza warstwa: ${wytrzymaloscGruntu(g.slabsza)}.` : ''}`}</TekstNaKartce>];
    }

    case 'profil': return null;

    default: return g satisfies never;
  }
}

const mm = (v: number): string => zJednostka(v, 'wymiar');

function zakotwienieSlupa(s: PoliczonaStopa, pelne: boolean, nowe: BezPowtorzen): ReactNode[] {
  const { slup, skadPrety, strzemiona } = s.wynik.polaczenie;

  const wyniki = zakotwieniePretowSlupa(s.dane, slup);

  return [
    <div key="zakotwienie">
      <h3>Zakotwienie prętów słupa w stopie</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Pręty startowe</th><th scope="col">Potrzeba l<sub>bd</sub></th><th scope="col">Prosto w stopie</th><th scope="col">Zagięcie</th><th scope="col">Zakład ze słupem</th></tr></thead>
        <tbody>{wyniki.map((w) => <tr key={w.srednica}><th scope="row">⌀{liczba(w.srednica, 'wymiar')}</th><td>{mm(w.lbd)}</td><td>{mm(w.naProsto)}</td><td>{mm(w.ramie)}</td><td>{mm(w.zaklad)}</td></tr>)}</tbody>
      </table>
      <p className={notka.dopisek}>Pręty stoją na siatce i są zakotwione tak, jakby były w pełni wykorzystane. Obejmują je {ileStrzemion(strzemiona)}. {SKAD_PRETY_SLUPA[skadPrety]}</p>
    </div>,
    ...(pelne ? wyniki.flatMap((w) => krokiZNaglowkiem(`startowe-${w.srednica}`, <h3>Pręty startowe ⌀{liczba(w.srednica, 'wymiar')}</h3>, nowe(w.kroki))) : []),
  ];
}

function zeStopy(k: Kontekst, s: PoliczonaStopa | null): RozdzialyRachunku {
  const { p, pelne } = k;
  const nowe = bezPowtorzen();
  const kroki = s && pelne ? krokiStopy(s.dane, s.wynik).filter((r) => !(p.silySaWTabeli && r.id === 'obciazenia')) : [];
  const wDziale = (dzial: DzialKrokow): ReactNode[] => krokiDzialu(kroki, KROKI_STOPY, dzial, nowe);
  const sprawdzenia = s?.wynik.sprawdzenia ?? [];
  const krokiWybranych = (dzial: 'nosnosc' | 'uzytkowalnosc'): ReactNode[] => (pelne ? wDziale(dzial) : krokiDecydujacego(zGrupy(sprawdzenia, dzial), (id) => s && krokiWarunkuStopy(s.dane, s.wynik, id), nowe));
  const grunt = s?.dane.grunt;
  const wierszGruntu = grunt ? opisGruntu(grunt) : null;
  const osiadanie = s?.wynik.osiadanie;
  const oOsiadaniu = (s?.wynik.uwagi.find(({ pole }) => pole === 'grunt.M0') ?? s?.wynik.nieObejmuje.find(({ id }) => id === 'osiadanie'))?.tresc;

  return {
    geometria: wCzesciach('geometria', [
      <Lista key="wymiary" wiersze={[
        ...p.geometria,
        ...wierszWstepny(p),
        ...(s ? [['Głębokość do spodu', zJednostka(s.dane.stopa.glebokosc, 'polozenie')] as const] : []),
        ...(wierszGruntu ? [wierszGruntu] : []),
      ]} />,
      ...(grunt?.rodzaj === 'profil' ? [<TabelaGruntu key="grunt" {...grunt} />] : []),
      ...otulina(k),
      ...krokiWstepne(k),
      ...wDziale('geometria'),
    ]),
    statyka: wCzesciach('statyka', [...p.silyPrzedWykresami, ...wDziale('statyka')]),
    nosnosc: s ? [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'nosnosc')), ...wCzesciach('kroki', krokiWybranych('nosnosc'))] : zdanie(BEZ_PRETOW),
    uzytkowalnosc: [...tabelaWarunkow(k, zGrupy(sprawdzenia, 'uzytkowalnosc')), ...wCzesciach('kroki', krokiWybranych('uzytkowalnosc')), ...(s && pelne && osiadanie && 'warstewki' in osiadanie ? wCzesciach('osiadanie', [<WarstewkiNaKartce key="warstewki" wynik={osiadanie} />]) : []), ...(oOsiadaniu ? zdanie(oOsiadaniu) : [])],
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
        ...zakotwienieSlupa(s, pelne, nowe),
      ]),
      ...zasadyKonstrukcyjne(k),
    ] : zdanie(BEZ_PRETOW),
  };
}

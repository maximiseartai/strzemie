import type { ReactNode } from 'react';
import { TABELA_ODDZIALYWAN, ZDANIE_O_DACHU, type StanKombinacji } from '@strzemie/silnik';
import { dachOsobno, krokiPrzechylu, parametryWRamie, PRZECHYL, reakcjaWezla, type ObciazenieUkladu, type RamaWKombinacjach, type Uklad } from '@strzemie/uklady';
import { liczba, wykorzystanie, zapis } from '../../format.ts';
import { NazwaUkladu } from '../../klimat/NazwaUkladu.tsx';
import notka from '../../notka/notka.module.css';
import { Kawalki, type Sekcja } from '../../notka/Strony.tsx';
import { jestKratownica, nazwaPreta, rola } from '@strzemie/edycja/uklad';
import { NAZWA_SCHEMATU_OSIADAN } from '@strzemie/edycja/osiadanie';
import { grupaPochodzenia, jestPusty, relacje, schematy, type RelacjaPochodzenia, type Schemat } from '@strzemie/edycja/schematy';
import { bezZer } from '../../uklad/rozmieszczenie.ts';
import { silyPreta } from '../../uklad/wykres.ts';
import { jestObliczona, naRysunku, widziany, type Obliczona, type Wielkosc } from '../../uklad/wynik.ts';
import { zestawienia } from '../../uklad/zestawienia.ts';
import { tytulPozycji, type WierszListy } from '../kartka.ts';
import { krokiZNaglowkiem } from '../kroki.tsx';
import { Lista } from '../pozycja.tsx';
import { rozdzialKlimatu } from './klimat.tsx';
import { typyPretow, wymiaryPrzekroju } from './przekroje.ts';
import { RysunekRamy, type Warstwa } from './Rysunek.tsx';
import { spisKombinacji } from './spis.ts';
import { obciazeniaZeStropow } from './stropy.tsx';
import { wymiaryWstepneRamy } from './wstepne.tsx';
import type { Wybor } from '../Okno.tsx';
import { kombinacjeZestawien, listaKombinacji, naKartki, tabeleZestawien } from './Tabele.tsx';
import { NR_RAMY, type OpisRamy } from './tresc.ts';
import css from './rama.module.css';

const WYKRESY = [
  { wielkosc: 'M', nazwa: 'Moment zginający', jednostka: 'kNm', rzednaPx: 46 }, { wielkosc: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN', rzednaPx: 32 }, { wielkosc: 'N', nazwa: 'Siła podłużna', jednostka: 'kN', rzednaPx: 26 },
] as const satisfies readonly { wielkosc: Wielkosc; nazwa: string; jednostka: string; rzednaPx: number }[];

const zMalej = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

const wymien = (co: readonly string[]): string => (co.length > 3 ? `${co[0]} do ${co.at(-1)}` : co.join(', '));

const silyOsiowe = (u: Uklad, w: Obliczona): Warstwa => ({ co: 'silyPretow', wartosci: new Map(u.prety.map((p, nr) => [p.id, bezZer(silyPreta(w, nr).N, 1)])) });

function przekroje(u: Uklad, w: Obliczona): ReactNode[] {
  return naKartki({
    nazwa: '',
    naglowek: <tr><th scope="col">Przekrój</th><th scope="col">Materiał</th><th scope="col">A, cm²</th><th scope="col">I, cm⁴</th><th scope="col">Ciężar, kN/m</th><th scope="col" className={notka.doLewej}>Pręty</th></tr>,
    wiersze: typyPretow(u, w).map((t) => (
      <tr key={t.klucz}>
        <th scope="row">{t.wymiary}</th><td>{t.material}</td><td>{zapis(t.poleCm2, 0)}</td><td>{zapis(t.bezwladnoscCm4, 0)}</td><td>{zapis(t.ciezarKNm, 2)}</td>
        <td className={`${notka.doLewej} ${notka.lamany}`}>{t.prety.map((p) => p.id).join(', ')}</td>
      </tr>
    )),
  });
}

function zCiezarem(u: Uklad, w: Obliczona, { p }: Schemat): Uklad {
  const naSchemacie = naRysunku(u, { schemat: p.id });

  if (!p.ciezarWlasny) return naSchemacie;

  const ciezar = w.policzony.model.prety.flatMap(({ dane, L, cechy }): ObciazenieUkladu[] =>
    (rola(u, dane) === 'slup' ? [] : [{ id: `ciezar ${dane.id}`, przypadek: p.id, rodzaj: 'liniowe', prety: [dane.id], x1: 0, x2: L, q1: cechy.ciezar, q2: cechy.ciezar }]));

  return { ...naSchemacie, obciazenia: [...ciezar, ...naSchemacie.obciazenia] };
}

function ciezarSlupow(u: Uklad, w: Obliczona, { p }: Schemat): string {
  const ciezary = w.policzony.model.prety.flatMap(({ dane, cechy }) => (rola(u, dane) === 'slup' ? [zapis(cechy.ciezar, 2)] : []));

  return p.ciezarWlasny && ciezary.length > 0 ? `. Do tego ciężar słupów, wzdłuż ich osi: ${[...new Set(ciezary)].join(' i ')}\u202fkN/m` : '';
}

const ODSTEP_RYSUNKOW_PX = 16;

const ROZMIAR = { obok: { najwyzej: 236, rzednaPx: 22, liczby: 'najwieksza' }, duzy: { najwyzej: 300, rzednaPx: 40, liczby: 'wszystkie' } } as const;

function RysunekSchematu({ u, w, s, szerokosc, pelne: wPelnych, zSilami }: { u: Uklad; w: Obliczona; s: Schemat; szerokosc: number; pelne: boolean; zSilami: boolean }) {
  const kratownica = jestKratownica(u);
  const pelne = wPelnych || kratownica;
  const szer = pelne ? szerokosc : Math.floor((szerokosc - ODSTEP_RYSUNKOW_PX) / 2);
  const { najwyzej, rzednaPx, liczby } = ROZMIAR[pelne ? 'duzy' : 'obok'];
  const zeSchematu = widziany(u, w, { schemat: s.p.id }, null);
  const { wielkosc, nazwa, jednostka } = WYKRESY[kratownica ? 2 : 0];
  const tytul = `${s.symbol}. ${s.nazwa}`;

  return (
    <div className={css.schemat} data-duzy={pelne || undefined}>
      <h3><NazwaUkladu>{tytul}</NazwaUkladu></h3>
      <figure>
        <RysunekRamy u={zCiezarem(u, w, s)} warstwa={{ co: 'obciazenia' }} szer={szer} najwyzej={najwyzej} opis={`Obciążenie charakterystyczne, ${tytul}`} />
        <figcaption>Obciążenie charakterystyczne{ciezarSlupow(u, w, s)}</figcaption>
      </figure>
      {zSilami && jestObliczona(zeSchematu) ? (
        <figure>
          <RysunekRamy u={u} warstwa={kratownica ? silyOsiowe(u, zeSchematu) : { co: 'wykres', wielkosc, w: zeSchematu, rzednaPx, liczby }} szer={szer} najwyzej={najwyzej} opis={`${nazwa}, ${jednostka}, ${tytul}`} />
          <figcaption>{nazwa}, {jednostka}</figcaption>
        </figure>
      ) : null}
    </div>
  );
}

const JAK_RAZEM: Record<RelacjaPochodzenia['jak'], string> = { zawsze: 'wszystkie naraz, zawsze', gdySzkodzi: 'tylko wtedy, gdy szkodzi', jedenNaraz: 'najwyżej jeden naraz, zawsze w całości', dowolnie: 'każdy zestaw, który szkodzi' };

function wspolczynniki(u: Uklad): WierszListy[] {
  const p = parametryWRamie(u);

  return [
    ['Kombinacja', p.kombinacja === '6.10' ? '(6.10) z PN-EN 1990' : `(6.10a) i (6.10b) z PN-EN 1990, ξ = ${zapis(p.ksi, 2)}. Liczy się gorsza z nich.`],
    ['Stałe', `${zapis(p.gammaGsup, 2)}, gdy szkodzą, i ${zapis(p.gammaGinf, 2)}, gdy pomagają. Każdy schemat stały osobno.`],
    ['Zmienne', p.szachownica ? 'Użytkowe działa tylko na tych prętach, na których szkodzi.' : 'Użytkowe działa na wszystkich prętach naraz.'],
  ];
}

function TabelaRelacji({ u }: { u: Uklad }) {
  const { gammaGsup, gammaGinf, gammaQ } = parametryWRamie(u);

  return (
    <div>
      <h3>Które schematy działają razem</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Pochodzenie</th><th scope="col" className={notka.doLewej}>Schematy</th><th scope="col" className={notka.doLewej}>Razem</th><th scope="col">γ</th><th scope="col">ψ<sub>0</sub></th><th scope="col">ψ<sub>1</sub></th><th scope="col">ψ<sub>2</sub></th></tr></thead>
        <tbody>
          {relacje(u).map((r) => {
            const { nazwa, psi, gamma } = TABELA_ODDZIALYWAN[r.dzialanie];
            const grupa = grupaPochodzenia(r.dzialanie);
            const g = r.jak === 'gdySzkodzi' ? zapis(gammaGsup, 2) : grupa === 'stale' ? `${zapis(gammaGsup, 2)} albo ${zapis(gammaGinf, 2)}` : zapis(grupa === 'wyjatkowe' ? gamma.niekorzystne : gammaQ, 2);

            return (
              <tr key={r.symbole[0]}>
                <th scope="row">{r.jak === 'gdySzkodzi' ? NAZWA_SCHEMATU_OSIADAN : nazwa}</th><td className={notka.doLewej}>{wymien(r.symbole)}</td><td className={notka.doLewej}>{JAK_RAZEM[r.jak]}</td><td>{g}</td>
                {psi ? [psi.psi0, psi.psi1, psi.psi2].map((v, i) => <td key={i}>{zapis(v, 1)}</td>) : <td colSpan={3}>–</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {dachOsobno(u) ? <p>{ZDANIE_O_DACHU}</p> : null}
    </div>
  );
}

function przechyl(r: RamaWKombinacjach, pelne: boolean): ReactNode[] {
  if (!r.przechyl) return [<p key="przechyl">Rama jest liczona jako prosta, bez odchyłek od pionu.</p>];
  const { theta, sposob, wgMaterialu } = r.przechyl;
  const wedlugNormy = wgMaterialu ? `według ${PRZECHYL[wgMaterialu].powolanie}` : 'policzone z wysokości ramy i liczby słupów';
  const podstawa = sposob === 'norma' ? wedlugNormy : 'bez zmniejszania, jak na zajęciach';

  const zdanie = <p key="przechyl">Obok ramy prostej liczy się rama krzywa w prawo i w lewo o 1/{zapis(1 / theta, 0)}, {podstawa}. To siły poziome θ·N w węzłach, tak samo jak przesunięcie węzłów.</p>;
  const [kat] = krokiPrzechylu(r.rama, r.przechyl, r.opis.map(() => 1)).kroki;

  return pelne && kat ? [zdanie, ...krokiZNaglowkiem('theta', <h3>Przechył ramy</h3>, [kat])] : [zdanie];
}

const OBWIEDNIA_NAJWYZEJ_PX = 400;

const ZERO_KN = 1e-6;

function wykresy({ u, sily }: OpisRamy, szerokosc: number): ReactNode[] {
  if (!sily) return [];

  const kratownica = jestKratownica(u);
  const widoczne = kratownica ? WYKRESY.slice(-1) : WYKRESY;

  return widoczne.map(({ wielkosc, nazwa, jednostka, rzednaPx }) => {
    const naraz = u.przypadki.length > 1 ? ', wszystkie schematy naraz bez współczynników' : '';
    const tytul = `${sily.obwiednia ? `Obwiednia: ${zMalej(nazwa)}` : `${nazwa}${naraz}`}, ${jednostka}`;

    if (Math.abs(sily.naj[wielkosc].wartosc) < ZERO_KN) return <p key={wielkosc}>{nazwa} w każdym pręcie wynosi 0.</p>;
    const warstwa: Warstwa = kratownica && !sily.obwiednia ? silyOsiowe(u, sily) : { co: 'wykres', wielkosc, w: sily, rzednaPx, liczby: 'wszystkie' };

    return (
      <figure key={wielkosc} className={css.obwiednia}>
        <h3>{tytul}</h3>
        <RysunekRamy u={u} warstwa={warstwa} szer={szerokosc} najwyzej={OBWIEDNIA_NAJWYZEJ_PX} opis={tytul} />
        {wielkosc === 'M' ? <figcaption>Wykres leży po stronie rozciąganej. Liczby na końcach prętów są w osiach węzłów.</figcaption> : null}
      </figure>
    );
  });
}

const tabelaPretow = (u: Uklad, sily: Obliczona): ReactNode[] => naKartki({
  nazwa: 'Największe siły w prętach',
  naglowek: <tr><th scope="col">Pręt</th><th scope="col">M, kNm</th><th scope="col">V, kN</th><th scope="col">N, kN</th></tr>,
  wiersze: u.prety.map((p, nr) => {
    const s = silyPreta(sily, nr);

    return <tr key={p.id}><th scope="row">{nazwaPreta(u, p)}</th><td>{liczba(s.M, 'moment')}</td><td>{liczba(s.V, 'sila')}</td><td>{liczba(s.N, 'sila')}</td></tr>;
  }),
});

const pracaPreta = (N: number): string => (Math.abs(N) < 0.05 ? 'nie pracuje' : N > 0 ? 'rozciągany' : 'ściskany');

const tabelaKratownicy = (u: Uklad, sily: Obliczona): ReactNode[] => naKartki({
  nazwa: 'Siły w prętach',
  naglowek: <tr><th scope="col">Pręt</th><th scope="col">Długość, m</th><th scope="col">Przekrój</th><th scope="col">N, kN</th><th scope="col" className={notka.doLewej}>Praca</th></tr>,
  wiersze: u.prety.map((p, nr) => {
    const { N } = silyPreta(sily, nr);

    return <tr key={p.id}><th scope="row">{p.id}</th><td>{zapis(sily.policzony.model.prety[nr]!.L, 2)}</td><td>{wymiaryPrzekroju(u.przekroje.find((q) => q.id === p.przekroj)!)}</td><td>{liczba(N, 'sila')}</td><td className={notka.doLewej}>{pracaPreta(N)}</td></tr>;
  }),
});

const ZALOZENIE_STALI = 'Warunki są z PN-EN 1993-1-1. Przyjęto, że oba końce pręta coś trzyma z boku. Wyboczenie w płaszczyźnie ramy jest z obciążenia, przy którym traci ona stateczność.';

const tabelaStali = (stalowe: ReturnType<OpisRamy['stalowe']>): ReactNode[] => (stalowe.length === 0 ? [] : naKartki({
  nazwa: '', dopisek: ZALOZENIE_STALI,
  naglowek: <tr><th scope="col">Pręt</th><th scope="col" className={notka.doLewej}>Profil</th><th scope="col">Stal</th><th scope="col">Długość, m</th><th scope="col">Wykorzystanie</th><th scope="col" className={notka.doLewej}>Decyduje</th></tr>,
  wiersze: stalowe.map((s) => <tr key={s.id}><th scope="row">{s.nazwa}</th><td className={notka.doLewej}>{s.profil}</td><td>{s.gatunek}</td><td>{zapis(s.dlugoscM, 2)}</td><td>{wykorzystanie(s.wytezenie)}</td><td className={notka.doLewej}>{s.decyduje}</td></tr>),
}));

function silyBezObwiedni({ u, sily }: OpisRamy): ReactNode[] {
  if (!sily || sily.obwiednia) return [];
  const kratownica = jestKratownica(u);
  const { model } = sily.policzony;

  return [
    ...(kratownica ? tabelaKratownicy(u, sily) : tabelaPretow(u, sily)),
    ...naKartki({
      nazwa: 'Reakcje',
      naglowek: <tr><th scope="col">Węzeł</th><th scope="col">w poziomie, kN</th><th scope="col">w pionie, kN</th><th scope="col">moment, kNm</th></tr>,
      wiersze: u.wezly.flatMap((w) => {
        if (!w.podpora) return [];
        const { sila, moment } = reakcjaWezla(sily.teraz, model.numerWezla.get(w.id)!);

        return [<tr key={w.id}><th scope="row">{w.id}</th><td>{liczba(sila[0], 'sila')}</td><td>{liczba(sila[1], 'sila')}</td><td>{liczba(moment[2], 'moment')}</td></tr>];
      }),
    }),
  ];
}

const STANY = [{ stan: 'charakterystyczna', nazwa: 'charakterystyczne' }, { stan: 'quasiStala', nazwa: 'prawie stałe' }] as const satisfies readonly { stan: StanKombinacji; nazwa: string }[];

function tabele({ u, zestawienia: z }: OpisRamy, pelne: boolean): ReactNode[] {
  if (!z) return [];

  const uzytkowe = pelne ? STANY.flatMap(({ stan, nazwa }) => {
    const q = zestawienia(u, stan);

    return q ? [{ q, nazwa }] : [];
  }) : [];

  const spis = spisKombinacji(u, z.r, [z, ...uzytkowe.map(({ q }) => q)].flatMap(kombinacjeZestawien));

  return [...tabeleZestawien(u, z, spis, 'obliczeniowe'), ...uzytkowe.flatMap(({ q, nazwa }) => tabeleZestawien(u, q, spis, nazwa)), ...listaKombinacji(spis)];
}

export function sekcjeRamy(o: OpisRamy, { pelne, zapisLiter, liczyStal = false }: Pick<Wybor, 'pelne' | 'zapisLiter'> & { readonly liczyStal?: boolean }, szerokosc: number): Sekcja[] {
  const { u, bezSchematow: w, zestawienia: z, powod } = o;
  const czynne = schematy(u).filter(({ p }) => !jestPusty(u, p));
  const wOpisie = new Set(o.pozycje.flatMap(({ element }) => (element.rodzaj === 'belka' ? element.prety : [])));

  const rozdzialy: { tytul: string; tresc: ReactNode[] }[] = [
    { tytul: 'Przekroje', tresc: w ? przekroje(u, w) : [] },
    { tytul: 'Obciążenia ze stropów', tresc: obciazeniaZeStropow(u) },
    { tytul: 'Śnieg i wiatr', tresc: rozdzialKlimatu(u, pelne) },
    { tytul: 'Wymiary wstępne', tresc: wymiaryWstepneRamy(u, { pelne, zapisLiter }, wOpisie) },
    { tytul: 'Schematy obciążeń', tresc: w ? czynne.map((s) => <RysunekSchematu key={s.p.id} u={u} w={w} s={s} szerokosc={szerokosc} pelne={pelne} zSilami={czynne.length > 1 || !jestKratownica(u)} />) : [] },
    { tytul: 'Kombinacje', tresc: z ? [<TabelaRelacji key="relacje" u={u} />, <Lista key="wspolczynniki" wiersze={wspolczynniki(u)} />, ...przechyl(z.r, pelne)] : [] },
    { tytul: 'Siły w prętach', tresc: powod === null ? [...wykresy(o, szerokosc), ...silyBezObwiedni(o), ...tabele(o, pelne)] : [<p key="powod">{powod}</p>] },
    { tytul: 'Pręty stalowe', tresc: liczyStal ? [<p key="liczy">Program jeszcze liczy.</p>] : tabelaStali(o.stalowe()) },
  ];

  const niepuste = rozdzialy.filter((r) => r.tresc.length > 0);
  const nazwa = tytulPozycji({ nr: NR_RAMY, nazwa: o.nazwa });

  return [
    { klucz: 'rama:tytul', tytul: null, odNowejStrony: true, tresc: <Kawalki><div className={notka.tytulowa}><h1>{nazwa}</h1></div></Kawalki> },
    ...niepuste.map((r, i): Sekcja => ({ klucz: `rama:${i}`, tytul: `${NR_RAMY}.${i + 1}. ${r.tytul}`, rozdzial: `${nazwa}, ${zMalej(r.tytul)}`, tresc: <Kawalki>{r.tresc}</Kawalki> })),
  ];
}

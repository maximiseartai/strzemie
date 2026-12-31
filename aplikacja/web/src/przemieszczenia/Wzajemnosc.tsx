import { useMemo } from 'react';
import {
  odPrzyczyn,
  reakcjePodpor,
  symbolWiezi,
  tex4,
  texNazwy,
  wzajemnosc,
  type JednostkoweDzialanie,
  type LiterySztywnosci,
  type RuchReakcji,
  type StanWzajemnosci,
  type Twierdzenie,
  type Wzajemnosc,
} from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Wybor } from '../ui/index.tsx';
import { Arkusz, type Policzona, type PropsMetody } from './Arkusz.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { wezelWiezi } from './KrokKontroli.tsx';
import { macierzTex, Szeroki, wektorTex } from './KrokiMacierzy.tsx';
import { W4 } from './liczby.ts';
import { Mnozenie } from './Mnozenie.tsx';
import { jestBelka, Plotno } from './Plotno.tsx';
import { Przesuwka, type MiejsceNaPrecie } from './Przesuwka.tsx';
import { dobierzPowiekszenie, Nazwy, Obciazenia, Odksztalcona, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, type Rzut } from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { Wykresy } from './Wykresy.tsx';
import css from './przemieszczenia.module.css';
import { wPare, wymagane } from '@strzemie/silnik/krotki';

const GRECKIE = ['α', 'β'] as const;

const GRECKIE_TEX = ['\\alpha', '\\beta'] as const;

const NAZWY_PODPOR: Record<RuchReakcji, string> = { x: 'Przesuń w poziomie podporę', y: 'Opuść podporę', wokolZ: 'Obróć podporę' };

interface MozliweDzialanie {
  klucz: string;
  etykieta: (litera: string) => string;
  dzialanie: (punkt: MiejsceNaPrecie) => JednostkoweDzialanie;
}

function mozliweDzialania(wynik: Policzona): MozliweDzialanie[] {
  return [
    { klucz: 'sila pionowo', etykieta: (l) => `Siła pionowa w ${l}`, dzialanie: (punkt) => ({ co: 'sila', ...punkt, kierunek: 'pionowo' }) },
    { klucz: 'sila poziomo', etykieta: (l) => `Siła pozioma w ${l}`, dzialanie: (punkt) => ({ co: 'sila', ...punkt, kierunek: 'poziomo' }) },
    { klucz: 'moment', etykieta: (l) => `Moment w ${l}`, dzialanie: (punkt) => ({ co: 'moment', ...punkt }) },
    ...reakcjePodpor(odPrzyczyn(wynik, ['sily'])).map(({ wezel, ruch }): MozliweDzialanie => ({
      klucz: `podpora ${ruch} ${wezel}`,
      etykieta: () => `${NAZWY_PODPOR[ruch]} ${wezel}`,
      dzialanie: () => ({ co: 'podpora', wezel, ruch }),
    })),
  ];
}

function domyslnePunkty({ model }: Policzona): [MiejsceNaPrecie, MiejsceNaPrecie] {
  const poDlugosci = model.prety.toSorted((a, b) => b.L - a.L);
  const najdluzszy = wymagane(poDlugosci[0], 'pręt');
  const drugi = poDlugosci[1] ?? najdluzszy;
  const na = (p: typeof najdluzszy, udzial: number) => ({ pret: p.dane.id, x: Math.round(20 * udzial * p.L) / 20 });

  return [na(najdluzszy, drugi === najdluzszy ? 0.3 : 0.5), na(drugi, drugi === najdluzszy ? 0.7 : 0.5)];
}

function symbolOdpowiedzi(d: JednostkoweDzialanie, nr: 0 | 1): string {
  if (d.co === 'podpora') return `R_{${texNazwy(d.wezel)}}`;

  return `${d.co === 'moment' ? '\\varphi' : '\\delta'}_{${GRECKIE_TEX[nr]}}`;
}

const symbolPrzyczyny = (d: JednostkoweDzialanie): string => (d.co === 'sila' ? 'P = 1' : d.co === 'moment' ? 'M = 1' : d.ruch === 'wokolZ' ? '\\varphi = 1' : '\\Delta = 1');

const innyStan = (nr: 0 | 1): 0 | 1 => (nr === 0 ? 1 : 0);

const symbolStanu = ({ stany }: Wzajemnosc, nr: 0 | 1): string => `${symbolOdpowiedzi(stany[innyStan(nr)].dzialanie, innyStan(nr))}(${symbolPrzyczyny(stany[nr].dzialanie)})`;

interface ZapisWartosci {
  razy: number;
  jednostka: string;
}

function wartoscStanu({ stany }: Wzajemnosc, nr: 0 | 1): ZapisWartosci {
  const [przyczyna, skutek] = [stany[nr].dzialanie, stany[innyStan(nr)].dzialanie];

  if (przyczyna.co === 'podpora') return { razy: 1, jednostka: '' };

  return skutek.co === 'podpora' ? { razy: 1, jednostka: '' } : { razy: 1000, jednostka: skutek.co === 'moment' ? 'mrad' : 'mm' };
}

const ROWNOSC: Record<Twierdzenie, string> = {
  'o wzajemności przemieszczeń': '\\delta_{ik} = \\delta_{ki}',
  'o wzajemności reakcji': 'r_{ik} = r_{ki}',
  'o wzajemności reakcji i przemieszczeń': 'r_{ik} = -\\delta_{ki}',
};

const AUTOR: Record<Twierdzenie, string> = {
  'o wzajemności przemieszczeń': 'twierdzenie Maxwella',
  'o wzajemności reakcji': 'twierdzenie Rayleigha',
  'o wzajemności reakcji i przemieszczeń': 'twierdzenie o wzajemności reakcji i przemieszczeń',
};

const zmienDzialanie = (nr: 0 | 1, klucz: string) => ustaw((s) => ({ wzajemnosc: { ...s.wzajemnosc, dzialania: nr === 0 ? [klucz, s.wzajemnosc.dzialania[1]] : [s.wzajemnosc.dzialania[0], klucz] } }));

const zmienPunkt = (nr: 0 | 1, punkt: MiejsceNaPrecie) => ustaw((s) => ({ wzajemnosc: { ...s.wzajemnosc, punkty: nr === 0 ? [punkt, s.wzajemnosc.punkty[1]] : [s.wzajemnosc.punkty[0], punkt] } }));

export function TwierdzeniaOWzajemnosci({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const stan = usePrzemieszczenia((s) => s.wzajemnosc);
  const mozliwe = useMemo(() => mozliweDzialania(wynik), [wynik]);
  const domyslne = useMemo(() => domyslnePunkty(wynik), [wynik]);

  const [a, b] = wPare([0, 1] as const, (nr) => {
    const punkt = stan.punkty[nr];
    const jest = punkt && wynik.model.numerPreta.has(punkt.pret) ? punkt : domyslne[nr];
    const wybrane = mozliwe.find((q) => q.klucz === stan.dzialania[nr]) ?? wymagane(mozliwe[nr === 0 ? 0 : 2], 'możliwa wartość');

    return { punkt: jest, wybrane, dzialanie: wybrane.dzialanie(jest) };
  });

  const policzone = useMemo(() => wzajemnosc(podstawa.uklad, a.dzialanie, b.dzialanie), [podstawa.uklad, JSON.stringify([a.dzialanie, b.dzialanie])]);

  const dane = (
    <section className={css.dane} aria-label="Dwa stany">
      <div className={css.wyborStanow}>
        {[a, b].map(({ wybrane }, nr) => (
          <Wybor key={nr} nazwa={`Stan ${nr + 1}`} wartosc={wybrane.klucz} opcje={mozliwe.map((q) => ({ wartosc: q.klucz, etykieta: q.etykieta(wymagane(GRECKIE[nr], 'litera grecka')) }))} onZmiana={(klucz) => zmienDzialanie(nr === 0 ? 0 : 1, klucz)} />
        ))}
      </div>
    </section>
  );

  if (!policzone.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} dane={dane} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>Tego się tu nie policzy</h1><p>{policzone.powod}</p></div>} />;

  const w = policzone.wzajemnosc;
  const { razy, jednostka } = wartoscStanu(w, 0);
  const taSamaJednostka = jednostka === wartoscStanu(w, 1).jednostka;
  const wartosc = `${W4(Math.abs(razy * w.stany[0].odpowiedz))}${jednostka && taSamaJednostka ? `\u202f${jednostka}` : ''}`;

  const odpowiedz = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>Obie liczby to <span className={css.liczba}>{wartosc}</span></h1>
      <p>To {AUTOR[w.twierdzenie]}. {w.znak === 1 ? 'Skutek w jednym miejscu od przyczyny w drugim jest taki sam jak na odwrót.' : 'Liczby są równe, ale mają przeciwne znaki.'}</p>
      <Wzor tex={`${symbolStanu(w, 0)} = ${w.znak === 1 ? '' : '-'}${symbolStanu(w, 1)}`} />
    </div>
  );

  return (
    <Arkusz podstawa={podstawa} uwagi={w.uwagi} gora={gora} dane={dane} odpowiedz={odpowiedz}>
      <div className={`${css.dwaRysunki} ${css.dwaStany}`} data-belka={jestBelka(w.uklad) || undefined}>
        {([0, 1] as const).map((nr) => <RysunekStanu key={nr} w={w} nr={nr} wynik={wynik} punkty={[a.punkt, b.punkt]} najwyzej={najwyzej} onPunkt={zmienPunkt} />)}
      </div>
      <Kroki kroki={[krokTwierdzenia(w), krokStanu(w, 0, podstawa.litery), krokStanu(w, 1, podstawa.litery), krokPorownania(w, podstawa.litery)]} />
    </Arkusz>
  );
}

interface PropsRysunku {
  w: Wzajemnosc;
  nr: 0 | 1;
  wynik: Policzona;
  punkty: readonly [MiejsceNaPrecie, MiejsceNaPrecie];
  najwyzej: number;
  onPunkt: (nr: 0 | 1, punkt: MiejsceNaPrecie) => void;
}

const jednostkowo = (_v: number, jednostka: string): string => (jednostka === 'mm' || jednostka === 'mrad' ? '1' : jednostka === 'kNm' ? 'M = 1' : 'P = 1');

function RysunekStanu({ w, nr, wynik, punkty, najwyzej, onPunkt }: PropsRysunku) {
  const { rachunek, obciazenie, odpowiedz } = w.stany[nr];
  const skutek = innyStan(nr);
  const { razy, jednostka } = wartoscStanu(w, nr);
  const belka = jestBelka(w.uklad);

  return (
    <figure className={css.podMechanizmem}>
      <figcaption><b>Stan {nr + 1}</b> <Wzor tex={`${symbolStanu(w, nr)} = ${tex4(razy * odpowiedz)}${jednostka ? `\\;\\text{${jednostka}}` : ''}`} /></figcaption>
      <Plotno uklad={w.uklad} margines={{ gora: 84, prawo: belka ? 60 : 84, dol: belka ? 104 : 72, lewo: belka ? 60 : 84 }} najwyzej={najwyzej} opis={`Stan ${nr + 1}: konstrukcja odkształcona`} poczatkowa={440}>
        {(rzut) => (
          <>
            <Schemat uklad={w.uklad} rzut={rzut} cien />
            <Podpory uklad={w.uklad} rzut={rzut} />
            <Odksztalcona wynik={rachunek.wynik} stan={rachunek.stan} rzut={rzut} powiekszenie={dobierzPowiekszenie(rachunek.wynik, rachunek.stan, rzut, 26)} />
            <Obciazenia uklad={{ ...w.uklad, obciazenia: [obciazenie] }} rzut={rzut} zapis={jednostkowo} />
            <Przeguby uklad={w.uklad} rzut={rzut} />
            <Nazwy uklad={w.uklad} rzut={rzut} />
            {([0, 1] as const).map((ktory) => (w.stany[ktory].dzialanie.co === 'podpora' ? null : (
              <g key={ktory}>
                <PunktStanu rzut={rzut} w={w} punkt={punkty[ktory]} litera={GRECKIE[ktory]} szukany={ktory === skutek} />
                {ktory === nr ? <Przesuwka nazwa={`Miejsce ${GRECKIE[ktory]}`} miejsce={punkty[ktory]} onZmiana={(punkt) => onPunkt(ktory, punkt)} wynik={wynik} rzut={rzut} /> : null}
              </g>
            )))}
          </>
        )}
      </Plotno>
    </figure>
  );
}

function PunktStanu({ rzut, w, punkt, litera, szukany }: { rzut: Rzut; w: Wzajemnosc; punkt: MiejsceNaPrecie; litera: string; szukany: boolean }) {
  const pret = pretNaEkranie(w.uklad, w.uklad.prety.findIndex((p) => p.id === punkt.pret), rzut);
  const [x, y] = punktPreta(pret, punkt.x);

  return (
    <g pointerEvents="none">
      <circle className={szukany ? css.punktKrzywej : css.kolkoWiezi} cx={x} cy={y} r={szukany ? 5 : 3.5} />
      <text className={css.kat} x={x - pret.dol[0] * 16 + 8} y={y - pret.dol[1] * 16 + 4}>{litera}</text>
    </g>
  );
}

function krokTwierdzenia({ twierdzenie }: Wzajemnosc): KrokMetody {
  return {
    id: 'twierdzenie',
    tytul: 'Twierdzenie',
    wynik: ROWNOSC[twierdzenie],
    tresc: (
      <>
        <Wzor tex="\sum P_i^{(1)}\,\delta_i^{(2)} + \sum R_j^{(1)}\,\Delta_j^{(2)} = \sum P_i^{(2)}\,\delta_i^{(1)} + \sum R_j^{(2)}\,\Delta_j^{(1)}" />
        <p>To twierdzenie Bettiego: siły pierwszego stanu na przemieszczeniach drugiego wykonują tę samą pracę co siły drugiego na przemieszczeniach pierwszego. Gdy w każdym stanie działa jedna przyczyna równa 1, zostaje:</p>
        <Wzor tex={ROWNOSC[twierdzenie]} />
      </>
    ),
  };
}

function MetodaSilStanu({ stan, w, litery }: { stan: StanWzajemnosci; w: Wzajemnosc; litery: LiterySztywnosci }) {
  const { metodaSil: m } = stan;

  if (!m) return <p>Układ jest statycznie wyznaczalny, więc wykres momentów wynika z samej równowagi.</p>;

  const nazwa = wezelWiezi({ uklad: w.uklad });

  return (
    <>
      <Wzor tex={m.zdjete.map((q, i) => `X_{${i + 1}} = ${symbolWiezi(q, nazwa)}`).join(',\\qquad ')} />
      <Szeroki opis="Równania kanoniczne" tex={`\\frac{1}{${litery}}\\,${macierzTex(m.delta.map((wiersz) => wiersz.map((v) => v * w.EI)), 1)}${wektorTex(m.X.map((_, i) => `X_{${i + 1}}`))} + \\frac{1}{${litery}}\\,${wektorTex(m.wolne.map((v) => v * w.EI))} = \\mathbf 0 \\;\\Rightarrow\\; ${wektorTex(m.X.map((_, i) => `X_{${i + 1}}`))} = ${wektorTex(m.X)}`} />
    </>
  );
}

function krokStanu(w: Wzajemnosc, nr: 0 | 1, litery: LiterySztywnosci): KrokMetody {
  const stan = w.stany[nr];
  const { razy, jednostka } = wartoscStanu(w, nr);
  const symbol = symbolStanu(w, nr);
  const odPodpory = stan.dzialanie.co === 'podpora';

  return {
    id: `stanWzajemnosci${nr + 1}`,
    tytul: `Stan ${nr + 1}: ${odPodpory ? 'ruch podpory' : stan.dzialanie.co === 'moment' ? 'moment 1' : 'siła 1'}`,
    wynik: `${symbol} = ${tex4(razy * stan.odpowiedz)}${jednostka ? `\\;\\text{${jednostka}}` : ''}`,
    pytanie: { co: symbol, wartosc: razy * stan.odpowiedz, jednostka },
    tresc: (
      <>
        <MetodaSilStanu stan={stan} w={w} litery={litery} />
        {stan.praca ? (
          <Mnozenie
            rzeczywisty={stan.rachunek}
            jednostkowy={stan.praca.jednostkowy}
            praca={stan.praca.praca}
            EI={w.EI}
            litery={litery}
            nazwy={{ rzeczywisty: `M^{(${nr + 1})}`, jednostkowy: '\\bar M', wynik: symbol }}
            jednostki={{ rzeczywisty: odPodpory ? 'kNm' : 'm', jednostkowy: 'm' }}
          />
        ) : (
          <>
            <Wykresy uklad={w.uklad} puste stany={[{ klucz: 'M', nazwa: `M^{(${nr + 1})}${odPodpory ? ` : ${litery}` : '\\;[\\text{m}]'}`, opis: `Momenty w stanie ${nr + 1}`, rachunek: stan.rachunek, wielkosc: 'M', ...(odPodpory && { przez: w.EI }) }]} />
            <p>Reakcja wychodzi z równowagi, gdy moment jest już znany. Liczy się ją w tę stronę, w którą w drugim stanie rusza się podpora.</p>
          </>
        )}
      </>
    ),
  };
}

function krokPorownania(w: Wzajemnosc, litery: LiterySztywnosci): KrokMetody {
  const [pierwszy, drugi] = wPare([0, 1] as const, (nr) => {
    const { razy, jednostka } = wartoscStanu(w, nr);

    return `${symbolStanu(w, nr)} = ${tex4(razy * w.stany[nr].odpowiedz)}${jednostka ? `\\;\\text{${jednostka}}` : ''}`;
  });

  return {
    id: 'porownanie',
    tytul: 'Porównanie',
    tresc: (
      <>
        <Wzor tex={pierwszy} />
        <Wzor tex={drugi} />
        <p data-dobrze>{w.znak === 1 ? 'Liczby są równe, choć stany są zupełnie inne.' : 'Liczby różnią się tylko znakiem, tak jak mówi twierdzenie.'}</p>
        {w.twierdzenie === 'o wzajemności reakcji i przemieszczeń' ? null : <Wzor tex={`\\int \\frac{M^{(1)} M^{(2)}}{${litery}}\\,dx = \\int \\frac{M^{(2)} M^{(1)}}{${litery}}\\,dx`} />}
      </>
    ),
  };
}

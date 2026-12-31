/** Próba do zniszczenia: obciążenie rośnie od zera, aż belka pęknie. Suwak prowadzi bryłę i krzywą jednocześnie. */
import { useEffect, useMemo, useState } from 'react';
import { domyslnaPodloga, krzywaMK, zbudujModel, type Model, type Proba, type Projekt } from '@strzemie/silnik';
import { jednostka, liczba, zapis, zJednostka } from '../format.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Bryla, Z_PASKIEM } from '../scena/Bryla.tsx';
import { wPunkcie } from '../scena/pola.ts';
import { wysokoscPodpor } from '../scena/obciazenia.ts';
import { rysyBelki } from '../scena/rysy.ts';
import { jestRuchem, zbadaj, type Materialy } from '../stan/liczydlo.ts';
import { CALE_DOJSCIE, utworzPokaz, type Pokaz } from '../stan/pokaz.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { doProby } from '../stan/uklad.ts';
import { otworzGrupe, type GrupaDanych } from '../stan/widok.ts';
import { daSieZbadac } from '../stan/zniszczenie.ts';
import { Przycisk, Pusto, Segmenty } from '../ui/index.tsx';
import { Droga } from './Droga.tsx';
import { Krzywa, type Znak } from './Krzywa.tsx';
import { prowadzenie } from './prowadzenie.ts';
import { obciazenieTeraz, razem, wytrzymala } from './slowa.ts';
import { Stan } from './Stan.tsx';
import { Ugiecie } from './Ugiecie.tsx';
import { opisPrzed, przyMnozniku, przystankiProby, type Przystanek, ostatniKrok, pierwszyKrok } from './zdarzenia.ts';
import css from './proba.module.css';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { ZnakPrzekroju } from '../ui/znaki.tsx';
import { element, wymagane } from '@strzemie/silnik/krotki';

interface Zbadana {
  projekt: Projekt;
  model: Model;
  pokaz: Pokaz;
  przystanki: readonly Przystanek[];
}

export default function WidokProby() {
  const projekt = doProby(useProjekt((s) => s.projekt));
  const [materialy, ustawMaterialy] = useState<Materialy>('srednie');
  const [zbadana, ustawZbadana] = useState<Zbadana | null>(null);
  const [brak, ustawBrak] = useState<PropsBraku | null>(null);
  useEffect(() => {
    let aktualne = true;
    ustawBrak((b) => (b?.nieudane ? null : b));

    zbadaj('widokProby', projekt, materialy, 'zawsze', ({ proba, ruch, powod }) => {
      if (!aktualne) return;

      if (ruch === 'awaria') ustawBrak({ powod: 'Nie udało się zbadać tej belki. Każda zmiana bada ją od nowa.', grupa: 'obciazenia', przycisk: 'Zmień obciążenia', nieudane: true });
      else if (!proba || powod) ustawBrak({ powod: powod ?? 'Tej belki nie da się zbadać.', grupa: 'obciazenia', przycisk: 'Zmień obciążenia' });
      else if (ruch === 'przerwany') ustawBrak({ powod: 'Belka jest za cienka, żeby policzyć, jak pęka.', grupa: 'przekroj', przycisk: 'Zmień przekrój' });

      if (!proba || powod || !jestRuchem(ruch)) return;
      ustawBrak(null);
      ustawZbadana((poprzednia) => {
        const przystanki = przystankiProby(proba);
        const pokaz = utworzPokaz({ proba, ...ruch }, { ...CALE_DOJSCIE, przystanki: [1, ...przystanki.map((p) => p.mnoznik)].map((m) => m / proba.mnoznikGraniczny) });

        // Po zmianie belki obciążenie zostaje takie, jakie było. Belka, która już pękła, zaczyna od nowa.
        if (poprzednia && poprzednia.pokaz.t < 0) pokaz.ustaw(pokaz.chwilaObciazenia(Math.min(poprzednia.pokaz.mnoznik / proba.mnoznikGraniczny, 0.98)));

        return { projekt, model: zbudujModel(projekt), pokaz, przystanki };
      });
    });

    return () => { aktualne = false; };
  }, [projekt, materialy]);

  const wynik = useAnaliza();

  if (!wynik.ok) return <Pusto>Najpierw popraw belkę.</Pusto>;

  if (!daSieZbadac(projekt)) return <Brak powod="Próbę robi się na długiej belce, która wygina się tylko w dół. Tej nie da się tak zbadać." grupa="belka" przycisk="Zmień belkę" />;

  if (brak) return <Brak {...brak} />;

  return zbadana ? <Stanowisko {...zbadana} materialy={materialy} onMaterialy={ustawMaterialy} /> : null;
}

interface PropsBraku {
  nieudane?: true;
  powod: string;
  grupa: GrupaDanych;
  przycisk: string;
}

const Brak = ({ powod, grupa, przycisk }: PropsBraku) => <Pusto przyciski={<Przycisk znak={ZNAK_GRUPY[grupa]} wariant="glowny" onClick={() => otworzGrupe(grupa)}>{przycisk}</Przycisk>}>{powod}</Pusto>;

const WYSOKOSC_UGIECIA = 128;

/** Obok drogi obciążenia z ugięciem wykres przekroju kończy się na tej samej wysokości. */
const WYSOKOSC_PRZEKROJU = 204;

function Stanowisko({ projekt, model, pokaz, przystanki, materialy, onMaterialy }: Zbadana & { materialy: Materialy; onMaterialy: (m: Materialy) => void }) {
  const { proba } = pokaz;
  const [wiecej, ustawWiecej] = useState(false);
  const [ref, szerokosc] = useSzerokosc(800);
  const steruj = useMemo(() => prowadzenie(pokaz, przystanki), [pokaz, przystanki]);
  const suma = useMemo(() => razem(projekt), [projekt]);
  const rysy = useMemo(() => rysyBelki(model, proba.rysy, ostatniKrok(proba).pola.sily), [model, proba]);
  const podloga = Math.max(wysokoscPodpor(model), domyslnaPodloga(model, proba));
  // Belkę, która ucieka też w bok, próba bada tak, jakby trzymał ją strop. Silnik mówi, co z tego wynika.
  const zastrzezenie = model.przestrzen === null ? undefined : proba.uwagi.find((u) => u.poziom === 'ostrzezenie' && u.pole.startsWith('przekroj'));
  const mnoznik = () => (pokaz.t < 0 ? pokaz.mnoznik : 0);
  const szer = szerokoscWykresu(szerokosc, wiecej);
  const opis = () => (pokaz.t < 0 ? [...obciazenieTeraz(pokaz.mnoznik, suma), opisPrzed(proba, pokaz.mnoznik)].filter(Boolean).join(', ') : wytrzymala(proba.mnoznikGraniczny, suma));

  return (
    <div className={css.proba} data-wiecej={wiecej || undefined} data-waska={!mieszczaSieObok(szerokosc) || undefined}>
      <div className={css.bryla}>
        <Bryla
          model={model} pola={pierwszyKrok(proba).pola} mapa="brak" skalaUgiecia={1} rysy={rysy} pelny pokaz={pokaz} podloga={podloga} rosnace zaslonieta={Z_PASKIEM}
          x={model.projekt.belka.dlugosc / 2} przeciety={false} przekroj={null} pasek={<Stan model={model} pokaz={pokaz} prowadzenie={steruj} suma={suma} />}
        />
      </div>
      <section ref={ref} className={css.wykresy} aria-label="Krzywe z próby">
        {zastrzezenie ? <p>{zastrzezenie.tresc}</p> : null}
        <div className={css.rzad}>
          <div>
            <Droga pokaz={pokaz} przystanki={przystanki} prowadzenie={steruj} szerokosc={szer} opis={opis} />
            <Ugiecie pokaz={pokaz} przystanki={przystanki} prowadzenie={steruj} szerokosc={szer} wysokosc={WYSOKOSC_UGIECIA} />
          </div>
          {wiecej ? <PrzekrojWProbie model={model} pokaz={pokaz} materialy={materialy} mnoznik={mnoznik} szerokosc={szerokoscWykresu(szerokosc, true)} /> : null}
        </div>
        <div className={css.wiecej}>
          <Przycisk znak={ZnakPrzekroju} rozwija aria-expanded={wiecej} onClick={() => ustawWiecej(!wiecej)}>Przekrój i wytrzymałości</Przycisk>
          {wiecej ? (
            <div className={css.wytrzymalosci}>
              <Segmenty nazwa="Wytrzymałości" wartosc={materialy} opcje={WYTRZYMALOSCI} onZmiana={onMaterialy} />
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

const WYTRZYMALOSCI = [{ wartosc: 'srednie', etykieta: 'Prawdziwe' }, { wartosc: 'obliczeniowe', etykieta: 'Z zapasem normy' }] as const satisfies readonly { wartosc: Materialy; etykieta: string }[];

const mieszczaSieObok = (calosc: number): boolean => calosc >= 700;

const szerokoscWykresu = (calosc: number, dwa: boolean): number => {
  const bezMarginesow = calosc - (mieszczaSieObok(calosc) ? 48 : 32);

  return dwa && mieszczaSieObok(calosc) ? (bezMarginesow - 24) / 2 : bezMarginesow;
};

/** Jak zgina się sam przekrój, od którego zależy koniec: moment, przy którym pęka beton, płyną pręty i wyczerpuje się nośność. */
function PrzekrojWProbie({ model, pokaz, materialy, mnoznik, szerokosc }: { model: Model; pokaz: Pokaz; materialy: Materialy; mnoznik: () => number; szerokosc: number }) {
  const { proba } = pokaz;

  const { x, krzywa } = useMemo(() => {
    const miejsce = miejsceZginania(proba);
    const M = wPunkcie(proba.x, ostatniKrok(proba).pola.sily.M, miejsce);
    const sekcja = wymagane(model.sekcje.find((s) => miejsce <= s.doX) ?? model.sekcje.at(-1), 'sekcja belki');

    return { x: miejsce, krzywa: krzywaMK(model, sekcja, M < 0 ? 'gora' : 'dol', materialy) };
  }, [model, proba, materialy]);

  // Za szczytem moment już tylko opada, a próba kończy się na szczycie.
  const szczyt = krzywa.punkty.findIndex((p) => p.M >= krzywa.Mu * (1 - 1e-6));
  const punkty = krzywa.punkty.slice(0, szczyt < 0 ? undefined : szczyt + 1).map((p) => ({ x: p.krzywizna * 1000, y: p.M }));
  const koniec = wymagane(punkty.at(-1), 'punkty krzywej');
  const przy = (M: number) => punkty.find((p) => p.y >= M * (1 - 1e-9))?.x ?? koniec.x;

  const znaki: Znak[] = [
    { x: przy(krzywa.Mcr), y: krzywa.Mcr, nazwa: 'Beton pęka' },
    ...(krzywa.My === null || krzywa.krzywiznaY === null ? [] : [{ x: krzywa.krzywiznaY * 1000, y: krzywa.My, nazwa: 'Pręty płyną' }]),
    { x: koniec.x, y: krzywa.Mu, nazwa: krzywa.postac === 'zmiazdzenie' ? 'Beton się kruszy' : 'Pręt się zrywa' },
  ];

  /** Średnia krzywizna z próby, a moment z krzywej, więc kropka stoi zawsze na linii. */
  const biezacy = () => {
    const w = (t: 'M' | 'krzywizna') => Math.abs(przyMnozniku(proba, mnoznik(), ({ pola }) => wPunkcie(proba.x, t === 'M' ? pola.sily.M : pola.krzywizna, x)));

    if (pokaz.t >= 0) return { x: koniec.x, y: 0 };
    const M = Math.min(w('M'), krzywa.Mu);

    if (krzywa.My === null || M < krzywa.My) return { x: przy(M), y: M };
    const kappa = Math.min(w('krzywizna') * 1000, koniec.x);
    const b = Math.max(punkty.findIndex((p) => p.x >= kappa), 1);
    const [p, q] = [wymagane(punkty[b - 1], 'punkt krzywej'), wymagane(punkty[b], 'punkt krzywej')];

    return { x: kappa, y: p.y + ((q.y - p.y) * (kappa - p.x)) / Math.max(q.x - p.x, 1e-12) };
  };

  return (
    <Krzywa
      tytul={`Moment i krzywizna w x = ${zJednostka(x, 'polozenie')}`} szerokosc={szerokosc} wysokosc={WYSOKOSC_PRZEKROJU} punkty={punkty} znaki={znaki}
      naOsiX={(v, ostatnia) => `${zapis(v, v % 1 ? 1 : 0)}${ostatnia ? '\u202fmrad/m' : ''}`} naOsiY={(v) => (v === 0 ? `0\u202f${jednostka('moment')}` : liczba(v, 'wymiar'))}
      biezacy={biezacy} sluchaj={pokaz.sluchaj}
    />
  );
}

/** Przy ścinaniu i skręcaniu przekrój z największym momentem, bo w miejscu pęknięcia zginanie nic nie mówi. */
function miejsceZginania(proba: Proba): number {
  const { zniszczenie: z } = proba;

  if (z.rodzaj !== 'rysaUkosna' && z.rodzaj !== 'rysaSpiralna') return z.x;
  const { M } = ostatniKrok(proba).pola.sily;

  return element(proba.x, M.reduce((n, v, i) => (Math.abs(v) > Math.abs(element(M, n)) ? i : n), 0));
}

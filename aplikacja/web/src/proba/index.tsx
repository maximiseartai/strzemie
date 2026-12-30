/** Próba do zniszczenia: obciążenie rośnie od zera, aż belka pęknie. Suwak prowadzi bryłę i krzywą jednocześnie. */
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { domyslnaPodloga, krzywaMK, zbudujModel, type Model, type Proba, type Projekt } from '@strzemie/silnik';
import { jednostka, liczba, zapis, zJednostka } from '../format.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Bryla } from '../scena/Bryla.tsx';
import { wPunkcie } from '../scena/pola.ts';
import { wysokoscPodpor } from '../scena/obciazenia.ts';
import { Odtwarzacz, tempo } from '../scena/Odtwarzacz.tsx';
import { rysyBelki } from '../scena/rysy.ts';
import { zbadaj, type Materialy } from '../stan/liczydlo.ts';
import { CALE_DOJSCIE, chwilePekania, utworzPokaz, type Pokaz } from '../stan/pokaz.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworzGrupe, type GrupaDanych } from '../stan/widok.ts';
import { daSieZbadac, zdanieKoncowe } from '../stan/zniszczenie.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { Krzywa, type Znak } from './Krzywa.tsx';
import { przyMnozniku, zdarzeniaProby, type Zdarzenie } from './zdarzenia.ts';
import css from './proba.module.css';

interface Zbadana {
  projekt: Projekt;
  model: Model;
  pokaz: Pokaz;
}

export default function WidokProby() {
  const projekt = useProjekt((s) => s.projekt);
  const [materialy, ustawMaterialy] = useState<Materialy>('srednie');
  const [zbadana, ustawZbadana] = useState<Zbadana | null>(null);
  const [brak, ustawBrak] = useState<PropsBraku | null>(null);
  useEffect(() => {
    let aktualne = true;
    zbadaj('widokProby', projekt, materialy, 'zawsze', ({ proba, ruch, powod }) => {
      if (!aktualne) return;
      if (!proba || powod) ustawBrak({ powod: powod ?? 'Tej belki nie da się zbadać.', grupa: 'obciazenia', przycisk: 'Zmień obciążenia' });
      else if (ruch === 'przerwany') ustawBrak({ powod: 'Belka jest za cienka, żeby policzyć, jak pęka.', grupa: 'przekroj', przycisk: 'Zmień przekrój' });
      if (!proba || powod || !ruch || ruch === 'przerwany') return;
      ustawBrak(null);
      ustawZbadana((poprzednia) => {
        const pokaz = utworzPokaz({ proba, ...ruch }, CALE_DOJSCIE);
        // Po zmianie belki obciążenie zostaje takie, jakie było. Na początku jest takie jak w projekcie.
        const bylo = poprzednia ? poprzednia.pokaz.udzial * poprzednia.pokaz.proba.mnoznikGraniczny : 1;
        pokaz.ustaw(pokaz.chwilaObciazenia(Math.min(bylo / proba.mnoznikGraniczny, 0.98)));
        return { projekt, model: zbudujModel(projekt), pokaz };
      });
    });
    return () => { aktualne = false; };
  }, [projekt, materialy]);

  if (!daSieZbadac(projekt)) return <Brak powod="Próbę robi się na długiej belce, która wygina się tylko w dół. Tej nie da się tak zbadać." grupa="belka" przycisk="Zmień belkę" />;
  if (brak) return <Brak {...brak} />;
  return zbadana ? <Stanowisko {...zbadana} materialy={materialy} onMaterialy={ustawMaterialy} /> : null;
}

interface PropsBraku {
  powod: string;
  grupa: GrupaDanych;
  przycisk: string;
}

function Brak({ powod, grupa, przycisk }: PropsBraku) {
  return (
    <div className={css.brak}>
      <p>{powod}</p>
      <Przycisk wariant="glowny" onClick={() => otworzGrupe(grupa)}>{przycisk}</Przycisk>
    </div>
  );
}

const WYSOKOSC_WYKRESU = 180;

function Stanowisko({ model, pokaz, materialy, onMaterialy }: Zbadana & { materialy: Materialy; onMaterialy: (m: Materialy) => void }) {
  const { proba, przebieg } = pokaz;
  const mGr = proba.mnoznikGraniczny;
  const [wiecej, ustawWiecej] = useState(false);
  const [ref, szerokosc] = useSzerokosc(800);
  const zdarzenia = useMemo(() => zdarzeniaProby(proba), [proba]);
  const rysy = useMemo(() => rysyBelki(model, proba.rysy, proba.kroki.at(-1)!.pola.sily), [model, proba]);
  const podloga = Math.max(wysokoscPodpor(model), domyslnaPodloga(model, proba));
  // Belkę, która ucieka też w bok, próba bada tak, jakby trzymał ją strop. Silnik mówi, co z tego wynika.
  const zastrzezenie = model.przestrzen === null ? undefined : proba.uwagi.find((u) => u.poziom === 'ostrzezenie' && u.pole.startsWith('przekroj'));
  const idz = (mnoznik: number) => pokaz.ustaw(pokaz.chwilaObciazenia(mnoznik / mGr));
  // Zniszczenie oglądamy od chwili pęknięcia, a wcześniejsze zdarzenia tuż po tym, jak zaszły.
  const przejdz = (z: Zdarzenie) => (z.mnoznik >= mGr ? pokaz.ustaw(0) : idz(z.mnoznik * 1.002));

  const zdanie = (): string => {
    const { chwila } = pokaz;
    if (chwila) return chwila.rodzaj === 'spoczynek' ? zdanieKoncowe(model, pokaz, null) : chwila.opis;
    return zdarzenia.findLast((z) => z.mnoznik <= pokaz.udzial * mGr)?.opis ?? 'Belka jest jeszcze cała, bez rys.';
  };
  const mnoznik = () => (pokaz.t < 0 ? pokaz.udzial * mGr : 0);
  return (
    <div className={css.proba} data-wiecej={wiecej || undefined}>
      <div className={css.bryla}>
        <Bryla
          model={model} pola={proba.kroki[0]!.pola} mapa="brak" skalaUgiecia={1} rysy={rysy} pelny pokaz={pokaz} podloga={podloga} bezEtykiet
          x={model.projekt.belka.dlugosc / 2} przeciety={false} przekroj={null}
          pasek={(
            <Odtwarzacz
              pokaz={pokaz} nazwa="Obciążenie" odZera zdanie={zdanie}
              chwile={[...zdarzenia.slice(0, -1).map((z) => pokaz.chwilaObciazenia(z.mnoznik / mGr)), ...chwilePekania(przebieg)]}
              podpis={() => (pokaz.t < 0 ? `obciążenie ${zJednostka(100 * pokaz.udzial * mGr, 'procent')}` : tempo(pokaz))}
            />
          )}
        />
      </div>
      <section ref={ref} className={css.wykresy} aria-label="Krzywe z próby">
        {zastrzezenie ? <p>{zastrzezenie.tresc}</p> : null}
        <div className={css.rzad}>
          <Krzywa
            tytul="Obciążenie i ugięcie" szerokosc={szerokoscWykresu(szerokosc, wiecej)} wysokosc={WYSOKOSC_WYKRESU}
            punkty={proba.kroki.map((k) => ({ x: k.ugiecieMax, y: k.mnoznik }))}
            znaki={zdarzenia.map((z): Znak => ({ x: z.ugiecie, y: z.mnoznik, nazwa: z.nazwa, onWybor: () => przejdz(z) }))}
            linia={mGr > 0.5 ? { y: 1, nazwa: 'Twoje obciążenie' } : undefined}
            naOsiX={(v, ostatnia) => (ostatnia ? `${zapis(v, v % 1 ? 1 : 0)}\u202fmm` : zapis(v, v % 1 ? 1 : 0))} naOsiY={(v) => zJednostka(100 * v, 'procent')}
            biezacy={() => ({ x: pokaz.t < 0 ? przyMnozniku(proba, mnoznik(), (k) => k.ugiecieMax) : proba.kroki.at(-1)!.ugiecieMax, y: mnoznik() })}
            sluchaj={pokaz.sluchaj}
            onPrzesun={(nr) => {
              const a = proba.kroki[Math.floor(nr)]!.mnoznik;
              const b = proba.kroki[Math.min(Math.floor(nr) + 1, proba.kroki.length - 1)]!.mnoznik;
              idz(Math.min(a + (b - a) * (nr % 1), 0.9999 * mGr));
            }}
          />
          {wiecej ? <PrzekrojWProbie model={model} pokaz={pokaz} materialy={materialy} mnoznik={mnoznik} szerokosc={szerokoscWykresu(szerokosc, true)} /> : null}
        </div>
        <div className={css.wiecej}>
          <Przycisk wariant="rozwija" aria-expanded={wiecej} onClick={() => ustawWiecej(!wiecej)}>
            {wiecej ? 'Mniej' : 'Przekrój i wytrzymałości'}<ChevronDown size={16} aria-hidden style={wiecej ? { transform: 'rotate(180deg)' } : undefined} />
          </Przycisk>
          {wiecej ? (
            <>
              <div className={css.wytrzymalosci}>
                <Segmenty nazwa="Wytrzymałości" wartosc={materialy} opcje={WYTRZYMALOSCI} onZmiana={onMaterialy} />
              </div>
              <p>Prawdziwa belka ma wytrzymałości średnie, a projektant liczy na niższe, obliczeniowe, żeby został zapas.</p>
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}

const WYTRZYMALOSCI = [{ wartosc: 'srednie', etykieta: 'Średnie' }, { wartosc: 'obliczeniowe', etykieta: 'Obliczeniowe' }] as const satisfies readonly { wartosc: Materialy; etykieta: string }[];

/** Dwa wykresy obok siebie dzieli 24 px, a na telefonie stoją jeden pod drugim. */
const szerokoscWykresu = (calosc: number, dwa: boolean): number => {
  const bezMarginesow = calosc - (calosc < 700 ? 32 : 48);
  return dwa && calosc >= 700 ? (bezMarginesow - 24) / 2 : bezMarginesow;
};

/** Jak zgina się sam przekrój, od którego zależy koniec: moment, przy którym pęka beton, płyną pręty i wyczerpuje się nośność. */
function PrzekrojWProbie({ model, pokaz, materialy, mnoznik, szerokosc }: { model: Model; pokaz: Pokaz; materialy: Materialy; mnoznik: () => number; szerokosc: number }) {
  const { proba } = pokaz;
  const { x, krzywa } = useMemo(() => {
    const miejsce = miejsceZginania(proba);
    const M = wPunkcie(proba.x, proba.kroki.at(-1)!.pola.sily.M, miejsce);
    const sekcja = model.sekcje.find((s) => miejsce <= s.doX) ?? model.sekcje.at(-1)!;
    return { x: miejsce, krzywa: krzywaMK(model, sekcja, M < 0 ? 'gora' : 'dol', materialy) };
  }, [model, proba, materialy]);
  // Za szczytem moment już tylko opada, a próba kończy się na szczycie.
  const szczyt = krzywa.punkty.findIndex((p) => p.M >= krzywa.Mu * (1 - 1e-6));
  const punkty = krzywa.punkty.slice(0, szczyt < 0 ? undefined : szczyt + 1).map((p) => ({ x: p.krzywizna * 1000, y: p.M }));
  const przy = (M: number) => punkty.find((p) => p.y >= M * (1 - 1e-9))?.x ?? punkty.at(-1)!.x;
  const znaki: Znak[] = [
    { x: przy(krzywa.Mcr), y: krzywa.Mcr, nazwa: 'Beton pęka' },
    ...(krzywa.My === null || krzywa.krzywiznaY === null ? [] : [{ x: krzywa.krzywiznaY * 1000, y: krzywa.My, nazwa: 'Pręty płyną' }]),
    { x: punkty.at(-1)!.x, y: krzywa.Mu, nazwa: krzywa.postac === 'zmiazdzenie' ? 'Beton się kruszy' : 'Pręt się zrywa' },
  ];
  /** Średnia krzywizna z próby, a moment z krzywej, więc kropka stoi zawsze na linii. */
  const biezacy = () => {
    const w = (t: 'M' | 'krzywizna') => Math.abs(przyMnozniku(proba, mnoznik(), ({ pola }) => wPunkcie(proba.x, t === 'M' ? pola.sily.M : pola.krzywizna, x)));
    if (pokaz.t >= 0) return { x: punkty.at(-1)!.x, y: 0 };
    const M = Math.min(w('M'), krzywa.Mu);
    if (krzywa.My === null || M < krzywa.My) return { x: przy(M), y: M };
    const kappa = Math.min(w('krzywizna') * 1000, punkty.at(-1)!.x);
    const b = Math.max(punkty.findIndex((p) => p.x >= kappa), 1);
    const [p, q] = [punkty[b - 1]!, punkty[b]!];
    return { x: kappa, y: p.y + ((q.y - p.y) * (kappa - p.x)) / Math.max(q.x - p.x, 1e-12) };
  };
  return (
    <Krzywa
      tytul={`Moment i krzywizna w x = ${zJednostka(x, 'polozenie')}`} szerokosc={szerokosc} wysokosc={WYSOKOSC_WYKRESU} punkty={punkty} znaki={znaki}
      naOsiX={(v, ostatnia) => `${zapis(v, v % 1 ? 1 : 0)}${ostatnia ? '\u202fmrad/m' : ''}`} naOsiY={(v) => (v === 0 ? `0\u202f${jednostka('moment')}` : liczba(v, 'wymiar'))}
      biezacy={biezacy} sluchaj={pokaz.sluchaj}
    />
  );
}

/** Przy ścinaniu i skręcaniu przekrój z największym momentem, bo w miejscu pęknięcia zginanie nic nie mówi. */
function miejsceZginania(proba: Proba): number {
  const { zniszczenie: z } = proba;
  if (z.rodzaj !== 'rysaUkosna' && z.rodzaj !== 'rysaSpiralna') return z.x;
  const { M } = proba.kroki.at(-1)!.pola.sily;
  return proba.x[M.reduce((n, v, i) => (Math.abs(v) > Math.abs(M[n]!) ? i : n), 0)]!;
}

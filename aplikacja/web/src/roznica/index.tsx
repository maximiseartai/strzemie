/** Porównaj z innym wynikiem: cudze liczby po lewej, a na belce dwa rachunki i powód, który przesuwa jeden na drugi. */
import { useMemo, useRef } from 'react';
import { Pencil } from 'lucide-react';
import { przygotujRachunek, sprawdzSily, zalozeniaPowodow, zrodlaRoznicy, type IdPowodu, type Rozpoznanie, type WielkoscWyniku, type Zalozenia } from '@strzemie/silnik';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import { liczbyZPol, odczytajTabele } from './liczby.ts';
import type { PowodZListy, Zadanie } from './licz.ts';
import Dlaczego, { Zdanie } from './Odpowiedz.tsx';
import Pytanie from './Pytanie.tsx';
import { kluczPowodu, nazwaNaWykresie } from './slowa.ts';
import { pytanieZ, useRoznica } from './stan.ts';
import Tabela from './Tabela.tsx';
import { useLicz } from './useLicz.ts';
import Wykres, { type Punkt } from './Wykres.tsx';
import css from './roznica.module.css';
import { element, wymagane } from '@strzemie/silnik/krotki';

const PRZEKROJOWE: readonly WielkoscWyniku[] = ['As', 'MRd'];

export default function Roznica() {
  const projekt = useProjekt((s) => s.projekt);
  const rachunek = useMemo(() => przygotujRachunek(projekt), [projekt]);
  const { wpisy, dodane, tabela, wlaczony } = useRoznica();
  const odczytana = useMemo(() => (rachunek && tabela && tabela.tekst.trim() !== '' ? odczytajTabele(tabela, rachunek) : null), [rachunek, tabela]);
  const zPol = useMemo(() => (rachunek ? liczbyZPol(rachunek, { wpisy, dodane }) : null), [rachunek, wpisy, dodane]);
  const liczby = tabela ? odczytana?.liczby ?? BRAK : zPol?.liczby ?? BRAK;
  const wzor = useMemo(() => (zPol ? pytanieZ(wymagane(zPol.widoczne[0], 'pierwsze pytanie')) : null), [zPol]);
  const zadanie = useMemo((): Zadanie | null => (wzor ? { projekt, liczby: [...liczby], wzor: liczby[0] ?? wzor } : null), [projekt, liczby, wzor]);
  const gotowe = useLicz(zadanie);
  const sprawdzenie = useMemo(() => (odczytana ? sprawdzSily(projekt, odczytana.sily) : null), [projekt, odczytana]);

  if (!rachunek || !zPol || !wzor) {
    return (
      <ZPaskami strona srodek="dokument" kolumna={null}>
        <Pusto przyciski={<Przycisk znak={Pencil} onClick={() => useWidok.setState({ strona: 'belka' })}>Wróć do belki</Przycisk>}>
          Porównać da się belkę, która stoi i zgina się tylko w pionie.
        </Pusto>
      </ZPaskami>
    );
  }
  const rozpoznanie = gotowe && gotowe.pytanie.projekt === projekt && liczby.length > 0 ? gotowe.wynik?.rozpoznanie ?? null : null;
  const powody = gotowe && gotowe.pytanie.projekt === projekt ? gotowe.wynik?.powody ?? [] : [];
  const wybrany = wybor(wlaczony?.klucz ?? null, rozpoznanie, powody);
  /** Tylko te założenia, których powody są włączone. Linia Strzemienia staje tam, gdzie prowadzą. */
  const dzialaja = wybrany && wlaczony?.klucz === wybrany.klucz ? wlaczony.powody : [];
  const teraz = wybrany && dzialaja.length > 0 ? zalozeniaPowodow(wybrany.zalozenia, dzialaja) : null;
  const wszystkie = wybrany !== null && wybrany.powody.every((p) => dzialaja.includes(p));
  const wielkosc = naWykresie(liczby.length > 0 ? liczby.map((l) => l.wielkosc) : [wzor.wielkosc], wybrany?.zalozenia ?? null);
  const razy = rozpoznanie && wybrany && dzialaja.some((p) => p === 'jednostka' || p === 'dziesiec') ? mnozniki(rachunek, liczby, wybrany.klucz, rozpoznanie) : null;
  // Rozpoznanie liczy się chwilę po wpisaniu liczby, więc na wykres trafia tylko to, które dotyczy tych liczb.
  const punkty = liczby.map((l, i): Punkt => {
    const wlasna = rachunek.licz(l, teraz ?? {});
    return { liczba: l, wlasna, cudza: Math.sign(wlasna) * Math.abs(l.wartosc), razy: razy?.[i] ?? 1 };
  }).filter((p, i, t) => Number.isFinite(p.wlasna) && (p.liczba.wielkosc === wielkosc || (wielkosc === 'V' && p.liczba.wielkosc === 'R'))
    // Z tabeli podpisane są tylko szczyty. Resztę widać na przerywanej linii.
    && (!tabela || t.findIndex((q) => q.liczba.miejsce.rodzaj === p.liczba.miejsce.rodzaj && q.liczba.miejsce.nr === p.liczba.miejsce.nr) === i));

  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <>
        <div>
          <Zdanie rozpoznanie={rozpoznanie} aktualne={gotowe?.pytanie === zadanie} nieudane={gotowe?.stan === 'nieudane' && gotowe.pytanie === zadanie && liczby.length > 0} />
          {tabela ? <Tabela tabela={tabela} odczytana={odczytana} sprawdzenie={sprawdzenie} />
            : <Pytanie rachunek={rachunek} widoczne={zPol.widoczne} onTabela={() => useRoznica.setState({ tabela: { tekst: '', odwrocM: null, przypadek: null }, wlaczony: null })} />}
        </div>
        <Dlaczego rachunek={rachunek} rozpoznanie={rozpoznanie} liczby={gotowe?.pytanie.liczby ?? BRAK} powody={powody} zTabeli={tabela !== null} />
      </>
    )}>
      <div className={css.srodek}>
        <WykresPowodu rachunek={rachunek} wielkosc={wielkosc} zalozenia={wybrany?.zalozenia ?? null} teraz={teraz} nazwa={wybrany?.nazwa ?? ''} tabela={odczytana?.sily ?? null} punkty={punkty} wlaczony={wszystkie} />
      </div>
    </ZPaskami>
  );
}

const BRAK: readonly never[] = [];

interface Wybrany { klucz: string; powody: readonly IdPowodu[]; zalozenia: Zalozenia; nazwa: string }

/** Powód, który widać na wykresie jako przerywana linia: włączony, a gdy żaden nie jest, najlepszy z tych, które pasują. */
function wybor(wlaczony: string | null, r: Rozpoznanie | null, powody: readonly PowodZListy[]): Wybrany | null {
  const zListy = powody.find((p) => `lista:${p.nazwa}` === wlaczony);
  if (zListy) return { klucz: `lista:${zListy.nazwa}`, powody: [zListy.powod], zalozenia: zListy.zalozenia, nazwa: zListy.nazwa };
  if (!r || r.wniosek === 'zgodne' || r.wniosek === 'zaden') return null;
  const d = r.dopasowania.find((q) => kluczPowodu(q) === wlaczony) ?? r.dopasowania[0];
  return d ? { klucz: kluczPowodu(d), powody: d.powody, zalozenia: d.zalozenia, nazwa: nazwaNaWykresie(d) } : null;
}

/** Powód, który nie rusza momentów, widać dopiero na zbrojeniu albo nośności. */
function naWykresie(wpisane: readonly WielkoscWyniku[], z: Zalozenia | null): WielkoscWyniku {
  const wykres = (w: WielkoscWyniku): WielkoscWyniku => (w === 'R' ? 'V' : w);
  const przekrojowy = z !== null && [z.otulina, z.gammaC, z.beton, z.fyd, z.prostokat, z.bezSciskanych, z.innaMetoda, z.jedenRzad].some((v) => v !== undefined);
  const zPrzekroju = wpisane.find((w) => PRZEKROJOWE.includes(w));
  if (przekrojowy) return zPrzekroju ?? wykres(wpisane.find((w) => w === 'ugiecie' || w === 'rysa') ?? 'As');
  return wykres(wymagane(wpisane[0], 'wielkość na wykresie'));
}

/** Przez ile podzielić cudzą liczbę, żeby wróciła do jednostki Strzemienia. Jedynka, gdy powodem nie jest zapis. */
function mnozniki(rachunek: NonNullable<ReturnType<typeof przygotujRachunek>>, liczby: Parameters<typeof zrodlaRoznicy>[1], klucz: string, r: Rozpoznanie): readonly number[] | null {
  const d = r.dopasowania.find((q) => kluczPowodu(q) === klucz);
  if (!d?.powody.some((p) => p === 'jednostka' || p === 'dziesiec')) return null;
  return liczby.map((l, i) => element(d.przewidziane, i) / Math.abs(rachunek.licz(l, d.zalozenia)));
}

function useTaSama(teraz: Zalozenia | null): Zalozenia | null {
  const trzymana = useRef(teraz);

  if (JSON.stringify(trzymana.current) !== JSON.stringify(teraz)) trzymana.current = teraz;

  return trzymana.current;
}

function WykresPowodu({ rachunek, wielkosc, zalozenia, teraz, nazwa, ...reszta }: {
  rachunek: NonNullable<ReturnType<typeof przygotujRachunek>>; wielkosc: WielkoscWyniku; zalozenia: Zalozenia | null; teraz: Zalozenia | null; nazwa: string;
  tabela: Parameters<typeof Wykres>[0]['tabela']; punkty: readonly Punkt[]; wlaczony: boolean;
}) {
  const co = wielkosc === 'R' ? 'V' : wielkosc;
  const strzemie = useMemo(() => rachunek.krzywa(co, {}), [rachunek, co]);
  const [stale, staleTeraz] = [useTaSama(zalozenia), useTaSama(teraz)];
  const cudza = useMemo(() => stale && rachunek.krzywa(co, stale), [rachunek, co, stale]);
  const przesunieta = useMemo(() => staleTeraz && rachunek.krzywa(co, staleTeraz), [rachunek, co, staleTeraz]);

  if (!strzemie) return null;
  return <Wykres rachunek={rachunek} wielkosc={wielkosc} strzemie={strzemie} cudza={cudza} przesunieta={przesunieta} nazwaPowodu={nazwa} {...reszta} />;
}

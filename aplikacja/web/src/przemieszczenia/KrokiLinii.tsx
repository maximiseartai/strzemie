import { memo, useMemo } from 'react';
import { bezResztek, najwiekszyModul, przekrojRittera, type ObciazenieUkladu } from '@strzemie/uklady';
import {
  drogaMetodaSil,
  drogaRownowagi,
  reakcjePodpor,
  rownaniaReakcji,
  stanOdJedynki,
  sztywnoscPorownawcza,
  symbolStopnia,
  symbolWiezi,
  tex4,
  texNazwy,
  wartoscSzescianu,
  skalaLinii,
  wartoscZObciazen,
  wzorOdPoczatkuPreta,
  type DrogaMetodaSil,
  type DrogaRownowagi,
  type LiniaUkladu,
  type LiterySztywnosci,
  type OdcinekToru,
} from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { wezelWiezi } from './KrokKontroli.tsx';
import { podatnosciTex, Szeroki } from './KrokiMacierzy.tsx';
import { dana, W4 } from './liczby.ts';
import type { MiejsceNaPrecie } from './Przesuwka.tsx';
import { useSymbole } from './stan.ts';
import { Wykresy } from './Wykresy.tsx';
import { Tabela } from './Skladniki.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

const PUNKTOW_NA_PRECIE = 4;

function wielomianTex(wspolczynniki: readonly number[]): string {
  const wyrazy = wspolczynniki.flatMap((v, k) => {
    if (v === 0) return [];

    return [`${v < 0 ? '-' : '+'} ${Math.abs(Math.abs(v) - 1) < 1e-9 && k > 0 ? '' : tex4(Math.abs(v))}${k === 0 ? '' : k === 1 ? '\\,x' : `\\,x^${k}`}`];
  });

  return wyrazy.length === 0 ? '0' : wyrazy.join(' ').replace(/^\+ /, '').replace(/^- /, '-');
}

const wzor = (o: OdcinekToru, skala: number, razy = 1): string => wielomianTex(wzorOdPoczatkuPreta(o, skala).map((v) => razy * v));

const jestZerowa = (odcinki: readonly OdcinekToru[]): boolean => odcinki.every((o) => o.a.every((v) => v === 0));

const zakres = ({ id, od, do: dokad }: OdcinekToru): string => `\\text{${id}},\\; ${tex4(od)} \\le x \\le ${tex4(dokad)}:\\quad`;

function symbolSzukanej({ wielkosc: w }: LiniaUkladu): string {
  if (w.co === 'reakcja') return `${w.ruch === 'x' ? 'H' : w.ruch === 'y' ? 'V' : 'M'}_{${texNazwy(w.wezel)}}`;

  return w.co === 'przemieszczenie' ? '\\delta_\\alpha' : `${w.sila}_{${w.x === 0 && w.sila === 'N' ? texNazwy(w.pret) : '\\alpha'}}`;
}

function krokOpisu(linia: LiniaUkladu, nazwa: string): KrokMetody {
  const zdejmowana = linia.wielkosc.co === 'reakcja' ? 'Zdejmij tę podporę i przesuń konstrukcję w jej miejscu o 1' : linia.wielkosc.co === 'sila' ? 'Przetnij pręt w tym miejscu i rozsuń albo załam go o 1' : 'Postaw w tym punkcie siłę 1';

  return {
    id: 'opisLinii',
    tytul: 'Co pokazuje linia',
    tresc: (
      <>
        <p>{nazwa} zmienia się, gdy pionowa siła 1 jedzie po konstrukcji. Rzędna w każdym miejscu mówi, ile wtedy wynosi. Plus rysuje się w dół.</p>
        <p>{zdejmowana}, a kształt, który przyjmie, będzie tą samą linią. Dlatego w układzie wyznaczalnym linia składa się z odcinków prostych, a w niewyznaczalnym jest krzywa.</p>
      </>
    ),
  };
}

function krokReakcji(linia: LiniaUkladu, droga: DrogaRownowagi, sila: MiejsceNaPrecie): KrokMetody {
  const stan = stanOdJedynki(linia, sila.pret, sila.x);
  const rownania = stan && rownaniaReakcji(stan);

  return {
    id: 'reakcjeLinii',
    tytul: 'Reakcje, gdy siła stoi w x',
    tresc: (
      <>
        <p>Siła 1 stoi w odległości x od początku pręta. Z równowagi każda reakcja jest prostą funkcją x.</p>
        {droga.reakcje.map(({ symbol, odcinki }) => (
          <div key={symbol}>{jestZerowa(odcinki) ? <Wzor tex={`${symbol} = 0`} /> : odcinki.map((o) => <Szeroki key={`${o.id} ${o.od}`} opis={`Reakcja na pręcie ${o.id}`} tex={`${zakres(o)} ${symbol}(x) = ${wzor(o, skalaLinii(odcinki))}`} />)}</div>
        ))}
        {rownania ? (
          <>
            <h4>Teraz siła stoi na {sila.pret}, x = {dana(Math.round(sila.x * 1000) / 1000)} m</h4>
            {rownania.map((r) => <Szeroki key={r.suma} opis={r.suma} tex={`${r.suma} = ${r.rozpisane} = 0${r.daje.length > 0 ? ` \\;\\Rightarrow\\; ${r.daje.map((q) => `${q.symbol} = ${tex4(q.wartosc)}`).join(',\\; ')}` : ''}`} />)}
          </>
        ) : null}
      </>
    ),
  };
}

function krokCzesci(linia: LiniaUkladu, droga: DrogaRownowagi): KrokMetody[] {
  if (!droga.przedzialy) return [];

  const symbol = symbolSzukanej(linia);

  return [{
    id: 'czescBezSily',
    tytul: 'Równowaga części bez siły',
    tresc: (
      <>
        <p>Przetnij konstrukcję w α i weź tę część, na której siły nie ma. Zostają na niej same reakcje.</p>
        {droga.przedzialy.map(({ odcinek, podpory, wyrazy }) => (
          <Szeroki
            key={`${odcinek.id} ${odcinek.od}`}
            opis={`Przedział na pręcie ${odcinek.id}`}
            tex={`${zakres(odcinek)} ${symbol} = ${wyrazy.length === 0 ? '0' : wyrazy.map((w, i) => `${w.ramie < 0 ? '-' : i === 0 ? '' : '+'} ${w.symbol}${Math.abs(Math.abs(w.ramie) - 1) < 1e-9 ? '' : ` \\cdot ${tex4(Math.abs(w.ramie))}`}`).join(' ')} = ${wzor(odcinek, skalaLinii(linia.odcinki))}${podpory.length > 0 ? `\\qquad (\\text{część z podporą ${podpory.join(' i ')}})` : ''}`}
          />
        ))}
      </>
    ),
  }];
}

function krokRittera(linia: LiniaUkladu, sila: MiejsceNaPrecie): KrokMetody[] {
  const { wielkosc } = linia;
  const stan = stanOdJedynki(linia, sila.pret, sila.x);

  if (wielkosc.co !== 'sila' || !stan) return [];

  const przekroj = przekrojRittera(stan, wielkosc.pret);
  const pret = wymagane(linia.uklad.prety.find((p) => p.id === sila.pret), 'pręt');
  const wezel = sila.x < wymagane(linia.wynik.model.prety[wymagane(linia.wynik.model.numerPreta.get(sila.pret), 'numer pręta')], 'pręt').L / 2 ? pret.od : pret.do;

  return [{
    id: 'ritterLinii',
    tytul: 'Przekrój Rittera',
    tresc: (
      <>
        <p>Siła 1 stoi w węźle {wezel}. Przesuń ją, a zobaczysz następny węzeł.</p>
        <Wzor tex={reakcjePodpor(stan).map((q) => `${q.symbol} = ${tex4(q.wartosc)}`).join(',\\quad ')} />
        {'powod' in przekroj ? <p>{przekroj.powod}</p> : (
          <>
            <p>Przecięte pręty: {przekroj.ciecie.join(', ')}. {przekroj.punkt ? 'Moment liczy się względem punktu, w którym przecinają się dwa pozostałe.' : 'Dwa pozostałe są równoległe, więc wystarcza suma rzutów na kierunek prostopadły do nich.'}</p>
            {przekroj.czesc.kroki.map((k) => <Szeroki key={k.symbol} opis={k.nazwa ?? k.symbol} tex={`${k.podstawienie} \\;\\Rightarrow\\; ${k.symbol} = ${tex4(k.wynik)}`} />)}
          </>
        )}
      </>
    ),
  }];
}

function krokiUgieciaDrogi(linia: LiniaUkladu, litery: LiterySztywnosci): KrokMetody[] {
  const { wielkosc: w } = linia;
  const jednostkowy = w.co === 'przemieszczenie' ? stanOdJedynki(linia, w.pret, w.x, w.kierunek) : null;

  if (!jednostkowy) return [];

  const EI = sztywnoscPorownawcza(linia.uklad);

  return [
    {
      id: 'jedynkaWMiejscu',
      tytul: 'Siła 1 tam, gdzie szuka się przemieszczenia',
      tresc: (
        <>
          <Wzor tex="\delta_\alpha(x) = \delta_x(\alpha)" />
          <p>Z twierdzenia Maxwella przemieszczenie w α od siły 1 w x jest takie samo jak przemieszczenie w x od siły 1 w α. Wystarcza więc jeden stan: siła 1 stoi w α, w szukanym kierunku.</p>
          <Wykresy uklad={linia.uklad} puste stany={[{ klucz: 'jedynka', nazwa: `\\bar ${linia.kratownica ? 'N' : 'M'}`, opis: 'Wykres od siły 1 w miejscu szukanego przemieszczenia', rachunek: jednostkowy, wielkosc: linia.kratownica ? 'N' : 'M' }]} />
        </>
      ),
    },
    {
      id: 'ugiecieDrogi',
      tytul: 'Ugięcie drogi w tym stanie',
      tresc: (
        <>
          <p>Linia wpływu to ugięcie prętów, po których jedzie siła. {linia.kratownica ? 'Węzły przesuwają się od wydłużeń prętów, a między węzłami droga jest prosta.' : `Wykres od siły 1 całkuje się dwa razy, bo ${litery} v″ = −M̄, a stałe wychodzą z podpór.`}</p>
          {linia.odcinki.map((o) => <Szeroki key={`${o.id} ${o.od}`} opis={`Ugięcie na pręcie ${o.id}`} tex={`${zakres(o)} ${litery}\\,\\delta_\\alpha = ${wzor(o, skalaLinii(linia.odcinki), EI)}`} />)}
        </>
      ),
    },
  ];
}

function krokiMetodySil(linia: LiniaUkladu, droga: DrogaMetodaSil, litery: LiterySztywnosci, stopien: string): KrokMetody[] {
  const { metoda, delta, deltaP, X, skale, podstawowa, jedynki, zdjete } = droga;
  const symbol = symbolSzukanej(linia);
  const { EI } = metoda;
  const nazwa = wezelWiezi({ uklad: linia.uklad });

  return [
    {
      id: 'podstawowyLinii',
      tytul: 'Układ podstawowy i współczynniki',
      wynik: `${stopien} = ${linia.stopien}`,
      tresc: (
        <>
          <Wzor tex={zdjete.map((w, i) => `X_{${i + 1}} = ${symbolWiezi(w, nazwa)}`).join(',\\qquad ')} />
          <Wzor tex={`[\\delta] = \\frac{1}{${litery}}\\,${podatnosciTex(delta, EI)}`} />
          <p>Te współczynniki nie zależą od miejsca siły, więc liczy się je raz.</p>
        </>
      ),
    },
    {
      id: 'ugiecieOdX',
      tytul: 'Ugięcie drogi od X = 1',
      tresc: (
        <>
          <Wzor tex="\delta_{iP}(x) = \delta_{Pi}(x)" />
          <p>Z twierdzenia Maxwella ugięcie w miejscu siły od X = 1 jest tym samym co przesunięcie po kierunku X od siły 1. Wystarcza więc jedna linia ugięcia zamiast osobnego wykresu dla każdego położenia.</p>
          {deltaP.map((odcinki, i) => odcinki.map((o) => <Szeroki key={`${i} ${o.id} ${o.od}`} opis={`Ugięcie od X${i + 1} na pręcie ${o.id}`} tex={`${zakres(o)} ${litery}\\,\\delta_{${i + 1}P} = ${wzor(o, skale.deltaP, EI)}`} />))}
        </>
      ),
    },
    {
      id: 'niewiadomeLinii',
      tytul: 'Linie wpływu nadliczbowych',
      tresc: (
        <>
          <Wzor tex={X.length === 1 ? 'X_1(x) = -\\frac{\\delta_{1P}(x)}{\\delta_{11}}' : '[\\delta]\\,\\{X(x)\\} = -\\{\\delta_P(x)\\}'} />
          {X.map((odcinki, i) => odcinki.map((o) => <Szeroki key={`${i} ${o.id} ${o.od}`} opis={`X${i + 1} na pręcie ${o.id}`} tex={`${zakres(o)} X_{${i + 1}} = ${wzor(o, skale.X)}`} />))}
        </>
      ),
    },
    {
      id: 'zlozenieLinii',
      tytul: 'Złożenie',
      tresc: (
        <>
          <Wzor tex={`${symbol}(x) = ${symbol}^{(0)}(x)${jedynki.map((v, i) => (bezResztek(v, najwiekszyModul(jedynki)) === 0 ? '' : ` ${v < 0 ? '-' : '+'} ${Math.abs(Math.abs(v) - 1) < 1e-6 ? '' : `${tex4(Math.abs(v))}\\,`}X_{${i + 1}}(x)`)).join('')}`} />
          <p>Indeks 0 oznacza układ podstawowy. Liczba przy X to wielkość w stanie X = 1.</p>
          {linia.odcinki.map((o, nr) => <Szeroki key={`${o.id} ${o.od}`} opis={`Wynik na pręcie ${o.id}`} tex={`${zakres(o)} ${symbol}^{(0)} = ${wzor(wymagane(podstawowa[nr], 'postać podstawowa'), skalaLinii(podstawowa))}, \\qquad ${symbol} = ${wzor(o, skalaLinii(linia.odcinki))}`} />)}
        </>
      ),
    },
  ];
}

const rzedna = (odcinki: readonly OdcinekToru[], nr: number, t: number): number => bezResztek(wartoscSzescianu(wymagane(odcinki[nr], 'odcinek wykresu').a, t), skalaLinii(odcinki));

function krokTablicy(linia: LiniaUkladu, droga: DrogaMetodaSil | null): KrokMetody {
  const razy = linia.wielkosc.co === 'przemieszczenie' ? 1000 : 1;

  const wiersze = linia.odcinki.flatMap((o, nr) => {
    const ile = droga ? PUNKTOW_NA_PRECIE : 1;

    return Array.from({ length: ile + 1 }, (_, i) => ({ o, nr, t: ((o.do - o.od) * i) / ile }));
  });

  return {
    id: 'tablicaLinii',
    tytul: linia.kratownica ? 'Rzędne w węzłach' : 'Tablica rzędnych',
    tresc: (
      <Tabela nazwa="Rzędne linii wpływu">
        <thead>
          <tr>
            <th scope="col">Pręt</th>
            <th scope="col">x, m</th>
            {droga?.X.map((_, i) => <th key={i} scope="col">X{i + 1}</th>)}
            {droga ? <th scope="col">Układ podstawowy</th> : null}
            <th scope="col">Rzędna{linia.wielkosc.co === 'przemieszczenie' ? ', mm/kN' : ''}</th>
          </tr>
        </thead>
        <tbody>
          {wiersze.map(({ o, nr, t }) => (
            <tr key={`${o.id} ${o.od} ${t}`}>
              <th scope="row">{o.id}</th>
              <td>{dana(Math.round((o.od + t) * 1000) / 1000)}</td>
              {droga?.X.map((x, i) => <td key={i}>{W4(rzedna(x, nr, t))}</td>)}
              {droga ? <td>{W4(razy * rzedna(droga.podstawowa, nr, t))}</td> : null}
              <td><b>{W4(razy * rzedna(linia.odcinki, nr, t))}</b></td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    ),
  };
}

function krokObciazenia(linia: LiniaUkladu, obciazenia: readonly ObciazenieUkladu[]): KrokMetody[] {
  const wynik = wartoscZObciazen(linia, obciazenia);

  if (!wynik) return [];

  const razy = linia.wielkosc.co === 'przemieszczenie' ? 1000 : 1;

  return [{
    id: 'obciazenieLinii',
    tytul: 'Wynik od sił z zadania',
    wynik: `${symbolSzukanej(linia)} = ${tex4(razy * wynik.suma)}`,
    tresc: (
      <>
        <Wzor tex={`${symbolSzukanej(linia)} = \\sum P\\,\\eta + \\int q\\,\\eta\\,dx`} />
        <Szeroki opis="Suma od obciążeń" tex={`= ${wynik.skladniki.map((s) => `${tex4(s.P)}\\cdot ${s.rzedna < 0 ? `(${tex4(razy * s.rzedna)})` : tex4(razy * s.rzedna)}`).join(' + ')} = ${tex4(razy * wynik.suma)}`} />
        <p>Przy obciążeniu rozłożonym mnoży się jego wypadkową przez średnią rzędną pod nim.</p>
      </>
    ),
  }];
}

export const KrokiLinii = memo(function KrokiLinii({ linia, sila, nazwa, obciazenia, litery }: { linia: LiniaUkladu; sila: MiejsceNaPrecie; nazwa: string; obciazenia: readonly ObciazenieUkladu[]; litery: LiterySztywnosci }) {
  const { stopien } = useSymbole();
  const rownowaga = useMemo(() => drogaRownowagi(linia), [linia]);
  const metodaSil = useMemo(() => drogaMetodaSil(linia), [linia]);
  const wPrzekroju = rownowaga ? [krokReakcji(linia, rownowaga, sila), ...(linia.kratownica ? krokRittera(linia, sila) : krokCzesci(linia, rownowaga))] : [];

  return <Kroki kroki={[krokOpisu(linia, nazwa), ...wPrzekroju, ...(metodaSil ? krokiMetodySil(linia, metodaSil, litery, symbolStopnia(stopien)) : []), ...krokiUgieciaDrogi(linia, litery), krokTablicy(linia, metodaSil), ...krokObciazenia(linia, obciazenia)]} />;
});

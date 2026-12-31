/** Jedno zdanie, po które ktoś tu przyszedł, i jeden następny krok. W metodzie sił także równanie, które zmienia się razem z rysunkiem. */
import { Link2, Pause, Play, Undo2 } from 'lucide-react';
import { skalaRuchu, type Policzony, type UkladZmienny } from '@strzemie/uklady';
import { NAZWA_PRZYCZYNY, odPrzyczyn, rodzajKierunku, ruchPunktu, rownania, stronaKierunku, szczeliny, tex4, texNazwy, WZAJEMNY, type Kierunek, type MetodaSil, type ZadaniePrzemieszczenia } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { useKolysanie } from '../stan/kolysanie.ts';
import { Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { ZnakPrzedzialow, ZnakWykresow } from '../ui/znaki.tsx';
import { otworzKrok } from './Krok.tsx';
import { rownanieTex } from './KrokiSil.tsx';
import { literaTex, ruchSlowami, zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { useZamykanie } from './RysunekSil.tsx';
import { otworzZadanie, ustaw, usePrzemieszczenia, wybierzMetode, type Przyczyny } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export function WyborPrzyczyny({ podstawa: { dostepne, wybrana } }: { podstawa: Podstawa }) {
  if (dostepne.length < 2) return null;
  const opcje: { wartosc: Przyczyny; etykieta: string }[] = [{ wartosc: 'razem', etykieta: 'Razem' }, ...dostepne.map((p) => ({ wartosc: p, etykieta: p === 'temperatura' ? 'Temp.' : NAZWA_PRZYCZYNY[p] }))];
  return <Segmenty nazwa="Przyczyna" wartosc={wybrana} opcje={opcje} onZmiana={(przyczyny) => ustaw({ przyczyny, ciecia: [] })} />;
}

export function OdpowiedzPunktu({ podstawa, zadanie, kierunek, nazwa }: { podstawa: Podstawa; zadanie: ZadaniePrzemieszczenia; kierunek: Kierunek; nazwa: string }) {
  const v = ruchPunktu(zadanie, podstawa.przyczyny, kierunek);
  const { liczba, strona } = ruchSlowami(v, kierunek, skalaRuchu(zadanie.wynik, odPrzyczyn(zadanie.wynik, podstawa.przyczyny).stan));
  const pret = 'pret' in zadanie.punkt && podstawa.kratownica;
  const koniec = stronaKierunku(kierunek);
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      {kierunek === WZAJEMNY ? <h1 className={css.zdanie}>W przegubie {nazwa} pręty obrócą się względem siebie o <span className={css.liczba}>{liczba}</span></h1>
        : <h1 className={css.zdanie}>{koniec ? `Pręt ${koniec} przy ${nazwa}` : `${pret ? 'Pręt' : 'Punkt'} ${nazwa}`} {strona ? (rodzajKierunku(kierunek) === 'obrot' ? 'obróci się o' : 'przesunie się o') : 'nie ruszy się,'} <span className={css.liczba}>{liczba}</span> {strona}</h1>}
      {/* Od temperatury i osiadania przemieszczenie nie zależy od EI, więc zapis nad EI nic by nie znaczył. */}
      {podstawa.przyczyny.every((p) => p === 'sily') ? <Wzor tex={`${literaTex(kierunek)}_{${texNazwy(nazwa)}} = \\frac{${tex4(v * podstawa.EI)}}{${podstawa.litery}}`} /> : null}
    </div>
  );
}

const razy = (n: number): string => (n === 1 ? 'raz' : 'razy');
const wiezi = (n: number): string => (n === 1 ? '1 więź' : `${n} więzi`);

export function OdpowiedzSil({ podstawa, wynik, metoda, mechanizm, X, indeks }: { podstawa: Podstawa; wynik: Policzony; metoda: MetodaSil | null; mechanizm: UkladZmienny | null; X: readonly number[]; indeks: string }) {
  const zdjete = usePrzemieszczenia((s) => s.zdjete);
  const gra = useKolysanie((s) => s.gra);
  const zamknij = useZamykanie();
  const n = wynik.wyznaczalnosc.stopien;
  if (n === 0) {
    return (
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
        <h1 className={css.zdanie}>Ten układ jest statycznie wyznaczalny</h1>
        <p>Wszystkie siły wynikają z równowagi, więc metoda sił nie ma tu czego szukać.</p>
        <Przyciski>
          <Przycisk znak={ZnakPrzedzialow} wariant="glowny" onClick={() => wybierzMetode('wewnetrzne')}>Pokaż reakcje i siły</Przycisk>
          <Przycisk znak={Link2} onClick={() => otworzZadanie('belka')}>Pokaż na belce z trzema podporami</Przycisk>
        </Przyciski>
      </div>
    );
  }
  if (mechanizm) {
    return (
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
        <h1 className={css.zdanie}>Układ się rusza</h1>
        <p>Ta więź była konieczna. Bez niej nic nie zatrzyma tego ruchu, więc nie może być nadliczbowa.</p>
        <Przyciski>
          <Przycisk znak={Undo2} wariant="glowny" onClick={() => ustaw((s) => ({ zdjete: s.zdjete.slice(0, -1), X: s.X.slice(0, -1) }))}>Wstaw ją z powrotem</Przycisk>
          <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj' : 'Porusz'}</Przycisk>
        </Przyciski>
      </div>
    );
  }
  const brakuje = n - zdjete.length;
  if (!metoda || zdjete.length === 0) {
    return (
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
        <h1 className={css.zdanie}>Statycznie niewyznaczalny {n} {razy(n)}</h1>
        <p>Zdejmij {wiezi(n)}: kliknij różowy znak na rysunku.</p>
      </div>
    );
  }
  const luki = szczeliny(metoda, podstawa.przyczyny, X);
  const { X: cel, ...r } = rownania(metoda, podstawa.przyczyny);
  const naStart = szczeliny(metoda, podstawa.przyczyny, X.map(() => 0));
  const skala = Math.max(...naStart.map(Math.abs), 1e-12);
  const zamkniete = luki.every((l) => Math.abs(l) < 1e-6 * skala);
  const najwieksza = luki.reduce((a, b, i) => (Math.abs(b) > Math.abs(a.v) ? { v: b, i } : a), { v: 0, i: 0 });
  const moment = (i: number) => ['wokolZ', 'obrot'].includes(wymagane(metoda.zdjete[i], 'zdjęta więź').ruch);
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>
        {zamkniete ? (brakuje > 0 ? 'Szczelina zamknięta' : metoda.zdjete.length === 1 ? <>Szczelina zamknięta, <span className={css.liczba}>X<sub>1</sub> = {zJednostka(wymagane(X[0], 'siła nadliczbowa'), moment(0) ? 'kNm' : 'kN')}</span></> : 'Szczeliny zamknięte')
          : <>{moment(najwieksza.i) ? 'Kąt' : 'Szczelina'} <span className={css.liczba}>{zJednostka(Math.abs(1000 * najwieksza.v), moment(najwieksza.i) ? 'mrad' : 'mm')}</span></>}
      </h1>
      <div className={css.zywe} data-kilka={metoda.zdjete.length > 1 || undefined}>
        {metoda.zdjete.map((_, i) => (
          <div key={i}>
            <Wzor tex={rownanieTex(metoda, { ...r, X: cel }, i, 'litery', indeks)} />
            <Wzor tex={podstawione(metoda, r, X, i, zamkniete ? 0 : wymagane(luki[i], 'łuk'))} />
          </div>
        ))}
        <p>Liczby pomnożone przez {podstawa.litery}.</p>
      </div>
      {brakuje > 0 ? <p>Zdejmij jeszcze {wiezi(brakuje)}.</p> : null}
      <Przyciski>
        {!zamkniete ? <Przycisk znak={Link2} wariant="glowny" onClick={() => zamknij(cel)}>{metoda.zdjete.length > 1 ? 'Zamknij szczeliny' : 'Zamknij szczelinę'}</Przycisk>
          : brakuje === 0 ? <Przycisk znak={ZnakWykresow} wariant="glowny" onClick={() => otworzKrok('nalozenie')}>{podstawa.kratownica ? 'Pokaż siły w prętach' : 'Pokaż wykresy końcowe'}</Przycisk> : null}
      </Przyciski>
    </div>
  );
}

/** Równanie z obecnymi X. Prawa strona to szczelina, a gdy się zamknie, zero albo zadane osiadanie. */
function podstawione(m: MetodaSil, r: Omit<ReturnType<typeof rownania>, 'X'>, X: readonly number[], i: number, luka: number): string {
  const czlony = [...X.map((x, k) => { const d = wymagane(r.delta[i]?.[k], 'współczynnik δ') * m.EI; return `${tex4(d)} \\cdot ${x < 0 ? `(${tex4(x)})` : tex4(x)}`; }), tex4(wymagane(r.wolne[i], 'wyraz wolny') * m.EI)];
  const prawa = luka + wymagane(r.prawa[i], 'prawa strona równania');
  return `${czlony.map((c, k) => (k > 0 && !c.startsWith('-') ? `+ ${c}` : c)).join(' ')} = ${Math.abs(luka) === 0 && r.prawa[i] === 0 ? '0' : tex4(prawa * m.EI)}`;
}

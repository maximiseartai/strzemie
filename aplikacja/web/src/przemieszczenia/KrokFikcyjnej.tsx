import { belkaFikcyjna, tex4, texNazwy, type BelkaFikcyjna, type CiezarWtorny } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { grot } from '../schemat/ksztalty.ts';
import type { MiejsceNaPrecie } from './Przesuwka.tsx';
import type { KrokMetody } from './Krok.tsx';
import { zPlusem } from './KrokiSil.tsx';
import type { Podstawa } from './obliczenia.ts';
import { Plotno } from './Plotno.tsx';
import { Reakcje } from './Reakcje.tsx';
import { lamana, Nazwy, Podpory, Przeguby, Schemat } from './rysunek/index.ts';
import css from './przemieszczenia.module.css';

const ULAMKI = [{ v: 1 / 2, tex: '\\frac12 \\cdot ' }, { v: 2 / 3, tex: '\\frac23 \\cdot ' }, { v: 1 / 4, tex: '\\frac14 \\cdot ' }, { v: 1, tex: '' }] as const;

const NAZWA_FIGURY: Record<CiezarWtorny['figura']['rodzaj'], string> = { trojkat: 'trójkąt', prostokat: 'prostokąt', parabola: 'parabola', szescienna: 'krzywa trzeciego stopnia' };

const [NAJKROTSZA_PX, NAJDLUZSZA_PX] = [16, 44];

const SZEROKOSC_PODPISU_PX = 24;

const nawias = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));

function ciezarTex({ figura: { wspolczynnik, wysokosc, podstawa }, razySztywnosc, razyEI, xM }: CiezarWtorny, i: number): string {
  const dzielnik = Math.abs(razySztywnosc - 1) < 1e-9 ? '' : ` : ${tex4(razySztywnosc)}`;

  return `W_{${i + 1}} = ${ULAMKI.find((q) => Math.abs(q.v - wspolczynnik) < 1e-9)?.tex ?? `${tex4(wspolczynnik)} \\cdot `}${nawias(wysokosc)} \\cdot ${tex4(podstawa)}${dzielnik} = ${tex4(razyEI)},\\qquad x_{${i + 1}} = ${tex4(xM)}\\;\\text{m}`;
}

const suma = (wyrazy: readonly string[]): string => (wyrazy.length === 0 ? '0' : zPlusem(wyrazy));

const zMinusem = (v: number, reszta = ''): string => (v < 0 ? `${tex4(-v)}${reszta}` : `-${tex4(v)}${reszta}`);

export function krokFikcyjnej({ uklad, przyczyny }: Podstawa, { pret, x }: MiejsceNaPrecie, sztywnosc: string, poprzeczna: string): KrokMetody[] {
  const belka = przyczyny.every((p) => p === 'sily') ? belkaFikcyjna(uklad, pret, x) : null;

  return belka && belka.ciezary.length > 0 ? [{
    id: 'fikcyjna', tytul: 'To samo z belki fikcyjnej', wynik: `w_\\alpha = \\frac{M^*_\\alpha}{${sztywnosc}} = \\frac{${tex4(belka.momentRazyEI)}}{${sztywnosc}}`, pytanie: { co: `M^*_\\alpha`, wartosc: belka.momentRazyEI, jednostka: 'kNm³' },
    tresc: <ZFikcyjnej belka={belka} sztywnosc={sztywnosc} poprzeczna={poprzeczna} />,
  }] : [];
}

function ZFikcyjnej({ belka, sztywnosc, poprzeczna }: { belka: BelkaFikcyjna; sztywnosc: string; poprzeczna: string }) {
  const { ciezary, reakcjeZLewej, momentUtwierdzenia, xM } = belka;
  const zLewej = ciezary.flatMap((q, i) => (q.xM < xM - 1e-9 ? [{ ...q, symbol: `W_{${i + 1}}` }] : []));
  const reakcje = reakcjeZLewej.map((q) => ({ ...q, symbol: `V^*_{${texNazwy(q.wezel)}}` }));
  const ramie = (x: number): string => ` \\cdot ${tex4(xM - x)}`;

  return (
    <>
      <p>Ugięcie wynika z M/{sztywnosc} tak samo, jak moment wynika z obciążenia. Dlatego wykres M podzielony przez {sztywnosc} kładzie się na innej, fikcyjnej belce. Jej siła poprzeczna to obrót, a moment to ugięcie.</p>
      <BelkaNaRysunku belka={belka} />
      <p>Podpory zamienia się tak, żeby zgadzały się zera: podpora na końcu zostaje, utwierdzenie staje się wolnym końcem, a wolny koniec utwierdzeniem. W środku belki podpora staje się przegubem, a przegub podporą.</p>
      <p>Pole każdej figury wykresu M to jedna siła W w jej środku ciężkości. Tu są kolejno: {ciezary.map((q) => NAZWA_FIGURY[q.figura.rodzaj]).join(', ')}.</p>
      <div className={css.uklad}>{ciezary.map((q, i) => <Wzor key={i} tex={ciezarTex(q, i)} />)}</div>
      <Reakcje rachunek={belka.rachunek} odJedynki />
      <p>Siły z lewej strony punktu α dają obrót i ugięcie.</p>
      <Wzor tex={`${sztywnosc}\\,\\varphi_\\alpha = ${poprzeczna}^*_\\alpha = ${suma([...reakcje.map((q) => q.symbol), ...zLewej.map((q) => `-${q.symbol}`)])} = ${suma([...reakcje.map((q) => tex4(q.razyEI)), ...zLewej.map((q) => zMinusem(q.razyEI))])} = ${tex4(belka.poprzecznaRazyEI)}`} />
      <Wzor tex={`${sztywnosc}\\,w_\\alpha = M^*_\\alpha = ${suma([...(momentUtwierdzenia === 0 ? [] : [tex4(momentUtwierdzenia)]), ...reakcje.map((q) => `${tex4(q.razyEI)}${ramie(q.xM)}`), ...zLewej.map((q) => zMinusem(q.razyEI, ramie(q.xM)))])} = ${tex4(belka.momentRazyEI)}`} />
      <p>Plus to obrót zgodny z zegarem i ugięcie w dół. Wychodzi to samo co z równania linii ugięcia.</p>
    </>
  );
}

function BelkaNaRysunku({ belka: { uklad, ciezary } }: { belka: BelkaFikcyjna }) {
  const najwiekszy = Math.max(...ciezary.map((q) => Math.abs(q.razyEI)));

  return (
    <Plotno uklad={uklad} margines={{ gora: 78, prawo: 50, dol: 76, lewo: 50 }} najwyzej={190} opis="Belka fikcyjna obciążona wykresem momentów" poczatkowa={620}>
      {(rzut) => (
        <>
          <Schemat uklad={uklad} rzut={rzut} /><Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} /><Nazwy uklad={uklad} rzut={rzut} />
          {ciezary.map((q, i) => {
            const [x, y] = rzut.px(q.xM, 0);
            const zwrot = Math.sign(q.razyEI);
            const wyzej = ciezary.some((r, k) => k < i && Math.sign(r.razyEI) === zwrot && Math.abs(rzut.px(r.xM, 0)[0] - x) < SZEROKOSC_PODPISU_PX) ? SZEROKOSC_PODPISU_PX * (i % 2) : 0;
            const dlugosc = wyzej + NAJKROTSZA_PX + (NAJDLUZSZA_PX - NAJKROTSZA_PX) * (Math.abs(q.razyEI) / najwiekszy);

            return (
              <g key={i} className={css.odczytanaSila} pointerEvents="none">
                <path d={lamana([[x, y - zwrot * (dlugosc + 6)], [x, y - zwrot * 12]])} strokeWidth={2} /><path d={grot(x, y - zwrot * 4, 0, zwrot, 9)} />
                <text x={x} y={y - zwrot * (dlugosc + 12) + (zwrot < 0 ? 8 : 0)} textAnchor="middle">W<tspan dy="3">{i + 1}</tspan></text>
              </g>
            );
          })}
        </>
      )}
    </Plotno>
  );
}

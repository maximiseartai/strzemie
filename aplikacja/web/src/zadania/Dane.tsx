/** Co się zmienia: belka z klikanymi liczbami, a pod nią przykłady tego, co dostaną studenci. */
import { useCallback, useMemo, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Equal, Lock, SkipForward } from 'lucide-react';
import type { Parametr, Pole, Wariant, Zadanie } from '@strzemie/zadania';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { PISMO, PISMO_TRESCI, szerokoscTekstu } from '../ui/etykiety.ts';
import { NAKLADKA, PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { useZapytanie } from '../ui/kursor.tsx';
import { bladZakresu, mozeDojsc, takSamoJak, zacznijZmieniac, zmienne, zmienParametr, zostawStala, type Zmienne } from '@strzemie/edycja/zadanie';
import { wartosc, wartoscPola, zakresParametru, zJednostka } from './opis.ts';
import { Podpis, szerokoscNapisu } from './pola.tsx';
import { Rysunek } from './Rysunek.tsx';
import { zmienZadanie } from './stan.ts';
import css from './zadania.module.css';
import { doMiejsc } from '@strzemie/silnik/zapis';

/** `policzone` to przykłady razem z zadaniem, z którego powstały. Przez chwilę po zmianie są z poprzedniego. */
export function Dane({ zadanie, policzone }: { zadanie: Zadanie; policzone: { zadanie: Zadanie; probka: readonly Wariant[] } | null }) {
  const { wzor } = zadanie;
  const z = useMemo(() => zmienne(zadanie), [zadanie]);
  const [ref, szerokosc] = useSzerokosc(800);
  const cel = useZapytanie('(pointer: coarse)') ? 44 : 32;
  const napis = useCallback((pole: Pole) => napisLiczby(pole, z, zadanie), [z, zadanie]);
  const szerokoscPodpisu = useCallback((pole: Pole | null, nazwa: string) => (nazwa ? szerokoscTekstu(nazwa, PISMO) + 8 : 0) + (pole ? szerokoscTekstu(napis(pole), PISMO_TRESCI) + 20 : 0), [napis]);
  return (
    <>
      <section ref={ref} aria-label="Liczby, które można zmieniać">
        <Rysunek
          projekt={wzor} szerokosc={szerokosc} rozmiar="duzy" cel={cel} opis={`Belka: ${wzor.nazwa}`} szerokoscPodpisu={szerokoscPodpisu}
          podpis={(pole, nazwa) => <span className={css.liczbaNaBelce}>{nazwa ? <span>{nazwa}</span> : null}{pole ? <Liczba pole={pole} z={z} zadanie={zadanie} /> : null}</span>}
        />
        <dl className={css.obokBelki}>
          {z.pola.filter((p) => p.grupa === 'przekroj' || p.grupa === 'materialy').map((p) => <div key={p.id}><dt>{p.nazwa}</dt><dd><Liczba pole={p} z={z} zadanie={zadanie} /></dd></div>)}
        </dl>
      </section>
      {Object.keys(z.wlasne).length > 0 ? <p className={css.dopisek}>Wzory napisane w pliku: {Object.entries(z.wlasne).map(([s, w]) => `${s} ${wartosc(w)}`).join(', ')}.</p> : null}
      {policzone && policzone.probka.length > 0 && Object.keys(zadanie.parametry).length > 0 ? <Przyklady {...policzone} /> : null}
    </>
  );
}

function napisLiczby(pole: Pole, { wybor, wlasne }: Zmienne, { parametry }: Zadanie): string {
  const symbol = wybor[pole.id];
  // Klasa betonu mówi sama za siebie, a liczba potrzebuje litery, którą student zobaczy na kartce.
  if (symbol) return `${typeof pole.wartosc === 'number' ? `${symbol}: ` : ''}${zakresParametru(parametry[symbol]!)}`;
  const wlasny = pole.sciezki.map((s) => wlasne[s]).find((w) => w !== undefined);
  return wlasny === undefined ? wartoscPola(pole) : wartosc(wlasny).replace('=', '');
}

/** Kliknięta liczba od razu zaczyna się zmieniać, a okienko pozwala poprawić zakres albo wycofać się. */
function Liczba({ pole, z, zadanie }: { pole: Pole; z: Zmienne; zadanie: Zadanie }) {
  const symbol = z.wybor[pole.id];
  const napis = napisLiczby(pole, z, zadanie);
  const zmieniaSie = symbol !== undefined || pole.sciezki.some((s) => z.wlasne[s] !== undefined);
  return (
    <Popover.Root onOpenChange={(otwarte) => { if (otwarte && !zmieniaSie && mozeDojsc(zadanie)) zmienZadanie((q) => zacznijZmieniac(q, pole)); }}>
      <Popover.Trigger render={<Przycisk znak={null} aria-pressed={zmieniaSie} aria-label={`${pole.nazwa}: ${napis}`}><span className={css.liczbowy}>{napis}</span></Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={6} collisionPadding={8}>
          <Popover.Popup className={`${NAKLADKA.menu} ${css.okienko}`}>
            <Popover.Title className={css.tytulOkienka}>{pole.nazwa}</Popover.Title>
            {symbol ? <Zakres key={symbol} symbol={symbol} parametr={zadanie.parametry[symbol]!} pole={pole} /> : null}
            <Przyciski>
              {symbol ? takieSame(pole, z, zadanie).map((s) => <Przycisk key={s} znak={Equal} onClick={() => zmienZadanie((q) => takSamoJak(q, pole, s))}>Tak samo jak {s}</Przycisk>) : null}
              <Popover.Close render={<Przycisk znak={Lock} onClick={() => zmienZadanie((q) => zostawStala(q, pole))}>Zostaw {wartoscPola(pole)}</Przycisk>} />
            </Przyciski>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Zmienne, z którymi ta liczba może być równa: ta sama grupa i jednostka. */
function takieSame(pole: Pole, { pola, wybor }: Zmienne, { parametry }: Zadanie): string[] {
  const inne = pola.filter((p) => p.id !== pole.id && p.grupa === pole.grupa && p.jednostka === pole.jednostka && p.dlugosc?.rodzaj === pole.dlugosc?.rodzaj).flatMap((p) => wybor[p.id] ?? []);
  return [...new Set(inne)].filter((s) => s !== wybor[pole.id] && parametry[s]);
}

function Zakres({ symbol, parametr, pole }: { symbol: string; parametr: Parametr; pole: Pole }) {
  const { od = 0, do: dokad = 0, co = 1, z, jednostka = '' } = parametr;
  // Wpisywany zakres bywa przez chwilę odwrócony. Do zadania trafia dopiero dobry.
  const [wpisane, ustaw] = useState({ od, do: dokad, co });
  const blad = z ? null : bladZakresu(wpisane);
  const zmien = (zmiana: Partial<typeof wpisane>) => {
    const nowe = { ...wpisane, ...Object.fromEntries(Object.entries(zmiana).map(([k, v]) => [k, doMiejsc(v, 3)])) };
    ustaw(nowe);
    if (!bladZakresu(nowe)) zmienZadanie(zmienParametr(symbol, nowe));
  };
  if (z) {
    const opcje = [...(pole.opcje ?? []), ...z.filter((v) => !pole.opcje?.includes(v))];
    return (
      <div className={css.wartosci} role="group" aria-label="Wartości">
        {opcje.map((v) => {
          const jest = z.includes(v);
          return (
            <label key={String(v)}>
              <input
                type="checkbox" checked={jest} disabled={jest && z.length === 1}
                onChange={() => zmienZadanie(zmienParametr(symbol, { z: opcje.filter((q) => (q === v ? !jest : z.includes(q))) }))}
              />
              {zJednostka(v, jednostka)}
            </label>
          );
        })}
      </div>
    );
  }
  const krok = pole.jednostka === 'm' ? 0.1 : pole.jednostka === 'mm' ? 10 : 1;
  return (
    <div className={css.zakres}>
      <PoleLiczbowe etykieta="Od" jednostka={jednostka} wartosc={wpisane.od} miejsca={3} krok={krok} onZmiana={(v) => zmien({ od: v })} />
      <PoleLiczbowe etykieta="Do" jednostka={jednostka} wartosc={wpisane.do} miejsca={3} krok={krok} blad={blad ?? undefined} onZmiana={(v) => zmien({ do: v })} />
      <PoleLiczbowe etykieta="Co" jednostka={jednostka} wartosc={wpisane.co} miejsca={3} krok={krok / 2} min={0} onZmiana={(v) => zmien({ co: v })} />
      {blad ? <p role="alert">{blad}</p> : null}
    </div>
  );
}

const NARAZ = 3;

function Przyklady({ zadanie, probka }: { zadanie: Zadanie; probka: readonly Wariant[] }) {
  const z = useMemo(() => zmienne(zadanie), [zadanie]);
  const [strona, ustaw] = useState(0);
  const stron = Math.max(Math.floor(probka.length / NARAZ), 1);
  const od = (strona % stron) * NARAZ;
  return (
    <section aria-label="Przykłady">
      <div className={css.naglowekCzesci}><h2>Tak wyjdzie</h2>{stron > 1 ? <Przycisk znak={SkipForward} onClick={() => ustaw(strona + 1)}>Następne</Przycisk> : null}</div>
      <ol className={css.przyklady}>
        {probka.slice(od, od + NARAZ).map((w) => <li key={w.numer}><Przyklad zadanie={zadanie} z={z} w={w} /></li>)}
      </ol>
    </section>
  );
}

/** Podpisane są tylko liczby, które się zmieniają, bo po nich widać różnicę. */
function Przyklad({ zadanie, z: { wybor, pola }, w }: { zadanie: Zadanie; z: Zmienne; w: Wariant }) {
  const [ref, szerokosc] = useSzerokosc(280);
  const szerokoscPodpisu = useCallback((pole: Pole | null) => (pole && wybor[pole.id] ? szerokoscNapisu(pole, '', wybor[pole.id]) : 0), [wybor]);
  const naBelce = new Set(pola.filter((p) => p.grupa === 'dlugosc' || p.grupa === 'obciazenie').flatMap((p) => wybor[p.id] ?? []));
  const obok = Object.entries(w.parametry).filter(([s]) => !naBelce.has(s));
  return (
    <div ref={ref}>
      <h3>Numer {w.numer}</h3>
      <Rysunek projekt={w.dane} szerokosc={szerokosc} rozmiar="maly" opis={`Belka numer ${w.numer}: ${Object.entries(w.parametry).map(([s, v]) => `${s} = ${zJednostka(v, zadanie.parametry[s]!.jednostka)}`).join(', ')}`} szerokoscPodpisu={szerokoscPodpisu} podpis={(pole) => <Podpis pole={pole} nazwa="" symbol={pole ? wybor[pole.id] : undefined} />} />
      {obok.length > 0 ? <p className={css.obokPrzykladu}>{obok.map(([s, v]) => (typeof v === 'string' ? v : `${s} = ${zJednostka(v, zadanie.parametry[s]!.jednostka)}`)).join(', ')}</p> : null}
    </div>
  );
}

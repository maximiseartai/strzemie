/** Skąd różnica: jedno zdanie na górze, a pod liczbami powody do włączenia i to, o co jeszcze zapytać. */
import { useEffect, useState } from 'react';
import { List, Plus } from 'lucide-react';
import { POWODY, type CudzaLiczba, type Dopasowanie, type Rachunek, type Rozpoznanie } from '@strzemie/silnik';
import { useWidok } from '../stan/widok.ts';
import { Dodaj, KRESKA, Przycisk } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import { poPorazce } from '../stan/porazka.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import type { PowodZListy } from './licz.ts';
import { dodajWiersz } from './Pytanie.tsx';
import { kluczPowodu, konkrety, mozliwe, nazwaPowodow, nazwaPytania, tytul, wyjasnienie, zapisWyniku, zapisZmiany, ZNAK_POWODU } from './slowa.ts';
import { klucz, useRoznica } from './stan.ts';
import css from './roznica.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  rachunek: Rachunek;
  rozpoznanie: Rozpoznanie | null;
  /** Liczby, z których powstało rozpoznanie. */
  liczby: readonly CudzaLiczba[];
  powody: readonly PowodZListy[];
  zTabeli: boolean;
}

/** Stoi zawsze w tym samym miejscu, nad liczbami. @param aktualne podczas liczenia stare zdanie zostaje, a czytnik go nie powtarza */
export function Zdanie({ rozpoznanie: r, aktualne, nieudane }: { rozpoznanie: Rozpoznanie | null; aktualne: boolean; nieudane: PowodPorazki | null }) {
  const tekst = nieudane ? 'Nie udało się porównać tych liczb' : r ? tytul(r) : 'Wpisz wynik z innego programu albo z kartki';
  return (
    <section className={css.naGorze} aria-label="Odpowiedź">
      <Ogloszenie tekst={aktualne && (r || nieudane) ? tekst : null} />
      <h1 className={css.zdanie}>{tekst}</h1>
      {nieudane ? <p>{poPorazce(nieudane, 'Zmień którąś liczbę, a program porówna je od nowa.')}</p> : null}
    </section>
  );
}

export default function Dlaczego({ rachunek, rozpoznanie: r, liczby, powody, zTabeli }: Props) {
  const wlaczony = useRoznica((s) => s.wlaczony);
  const pasujace = !r || r.wniosek === 'zaden' ? [] : mozliwe(r.dopasowania).slice(0, r.wniosek === 'kilka' ? 4 : 1);
  const [pierwszy, drugi] = pasujace;

  return (
    <section className={css.odpowiedz} aria-label="Skąd różnica">
      {r ? <p>{wyjasnienie(r, liczby)}</p> : null}
      {pasujace.length > 0 ? (
        <ul className={css.powody} aria-label="Powody, które pasują">
          {pierwszy && !drugi && pierwszy.powody.length > 1 ? <Osobno d={pierwszy} /> : pasujace.map((d) => {
            const k = kluczPowodu(d);
            return (
              <li key={k}>
                <Powod znak={ZNAK_POWODU[wymagane(d.powody[0], 'powód różnicy')]} nazwa={nazwaPowodow(d)} opis={konkrety(d)} wlaczony={wlaczony?.klucz === k} onZmiana={(tak) => useRoznica.setState({ wlaczony: tak ? { klucz: k, powody: d.powody } : null })} />
              </li>
            );
          })}
        </ul>
      ) : null}
      {pasujace.some((d) => d.powody.includes('podpory')) ? <Przycisk znak={ZNAK_POWODU.podpory} onClick={() => useWidok.setState({ strona: 'podciag' })}>Zobacz, dlaczego moment znika</Przycisk> : null}
      {r && !zTabeli ? <Zapytaj rachunek={rachunek} r={r} /> : null}
      {powody.length > 0 ? <Wszystkie powody={powody} otwarte={!r || r.wniosek === 'zaden'} /> : null}
    </section>
  );
}

/** Kilka powodów naraz: każdy ma własny przełącznik, a dopiero wszystkie razem dają cudzy wynik. Włączony mówi też, skąd się bierze. */
function Osobno({ d }: { d: Dopasowanie }) {
  const wlaczony = useRoznica((s) => s.wlaczony);
  const klucz = kluczPowodu(d);
  const dzialaja = wlaczony?.klucz === klucz ? wlaczony.powody : [];
  return d.powody.map((p, i) => {
    const tak = dzialaja.includes(p);
    const powody = tak ? dzialaja.filter((q) => q !== p) : [...dzialaja, p];
    return (
      <li key={p}>
        <Powod
          znak={ZNAK_POWODU[p]} nazwa={wymagane(d.nazwy[i], 'nazwa powodu')} opis={konkrety({ opisy: [wymagane(d.opisy[i], 'opis powodu')], powody: [p] })} dlaczego={POWODY[p].dlaczego} wlaczony={tak}
          onZmiana={() => useRoznica.setState({ wlaczony: powody.length > 0 ? { klucz, powody } : null })}
        />
      </li>
    );
  });
}

/** Powód to przełącznik. Włączony przesuwa linię Strzemienia na wykresie. */
function Powod({ znak: Znak, nazwa, opis, dlaczego, zmiana, wlaczony, onZmiana }: { znak: Znak; nazwa: string; opis: string; dlaczego?: string; zmiana?: string; wlaczony: boolean; onZmiana: (tak: boolean) => void }) {
  return (
    <button type="button" className={css.powod} aria-pressed={wlaczony} onClick={() => onZmiana(!wlaczony)}>
      <Znak strokeWidth={KRESKA} />
      <span><b>{nazwa}</b>{opis ? <span>{opis}</span> : null}{dlaczego && wlaczony ? <span>{dlaczego}</span> : null}</span>
      {zmiana ? <span className={css.zmiana}>{zmiana}</span> : null}
    </button>
  );
}

/** Następna liczba, która najlepiej rozdziela powody. Gdy powód jest jeden, to próba: co powinno wyjść w tamtym programie. */
function Zapytaj({ rachunek, r }: { rachunek: Rachunek; r: Rozpoznanie }) {
  if (r.zapytaj.length === 0) return null;
  const jeden = r.wniosek === 'raczej';
  return (
    <div className={css.zapytaj}>
      <h2>{jeden ? 'Sprawdź to jeszcze' : 'Podaj jeszcze jedną liczbę'}</h2>
      {r.zapytaj.map((z) => {
        const nazwa = nazwaPytania(z, rachunek);
        const [przewidywana = Number.NaN] = z.przyPowodach;

        return (
          <div key={klucz(z)}>
            {jeden && Number.isFinite(przewidywana) ? <p>{`${nazwa} powinna wtedy wyjść ${zapisWyniku(przewidywana, z.wielkosc)}, a bez tego ${zapisWyniku(Math.abs(rachunek.licz(z, {})), z.wielkosc)}.`.replace(/^(Moment|Nośność|Reakcja|Siła|Potrzebne)(.*?) powinna/, (_, a: string, b: string) => `${a}${b} ${a === 'Moment' ? 'powinien' : a === 'Potrzebne' ? 'powinny' : 'powinna'}`)}</p> : null}
            <Przycisk znak={Plus} onClick={() => dodajWiersz(klucz(z))}><Dodaj />{nazwa}</Przycisk>
          </div>
        );
      })}
    </div>
  );
}

function Wszystkie({ powody, otwarte }: { powody: readonly PowodZListy[]; otwarte: boolean }) {
  const wlaczony = useRoznica((s) => s.wlaczony);
  const [chce, ustaw] = useState<boolean | null>(null);
  return (
    <Zwijane.Calosc open={chce ?? otwarte} onOpenChange={ustaw}>
      <Zwijane.Naglowek render={<Przycisk znak={List} rozwija>Co zmienia każdy powód</Przycisk>} />
      <Zwijane.Tresc className={css.panel}>
        <ul className={css.powody} aria-label="Wszystkie powody">
          {powody.map((p) => (
            <li key={p.nazwa}>
              <Powod
                znak={ZNAK_POWODU[p.powod]} nazwa={p.nazwa} opis={konkrety({ opisy: [p.opis], powody: [p.powod] })} zmiana={`${zapisZmiany(p.zmiana)}${p.nad ? ` nad ${p.nad}` : ''}`}
                wlaczony={wlaczony?.klucz === `lista:${p.nazwa}`} onZmiana={(tak) => useRoznica.setState({ wlaczony: tak ? { klucz: `lista:${p.nazwa}`, powody: [p.powod] } : null })}
              />
            </li>
          ))}
        </ul>
      </Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}

/** Podczas pisania odpowiedź zmienia się po każdej cyfrze. Czytnik ekranu dostaje dopiero tę ostatnią. */
const ZATRZYMANIE_MS = 700;
function Ogloszenie({ tekst }: { tekst: string | null }) {
  const [ogloszony, oglos] = useState('');
  useEffect(() => {
    if (tekst === null) return;
    const zegar = setTimeout(() => oglos(tekst), ZATRZYMANIE_MS);
    return () => clearTimeout(zegar);
  }, [tekst]);
  return <p role="status" className="tylko-czytnik">{ogloszony}</p>;
}

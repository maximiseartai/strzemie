/** Jak poprawić belkę, która czegoś nie spełnia. Program tylko pokazuje zmiany, a belkę zmienia dopiero kliknięcie. */
import { useMemo, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Check, Lightbulb, X } from 'lucide-react';
import { wykazStali, type Dobor, type Projekt, type Propozycja } from '@strzemie/silnik';
import { wykorzystanie, zapis } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { analizaProjektu } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk } from '../ui/index.tsx';
import { usePraca } from '../uniesie/usePraca.ts';
import { zeSrednica } from '../uniesie/zdania.ts';
import { poPorazce } from '../stan/porazka.ts';
import { PrzekrojPretow, Widok } from './Rysunek.tsx';
import { roznePrzekroje, skalaPrzekroju, ulozWidok, type Przekroj } from './uklad.ts';
import css from './propozycje.module.css';
import { zastosuj } from './zastosuj.ts';

export function PrzyciskPropozycji({ wariant = 'zwykly' }: { wariant?: 'zwykly' | 'glowny' }) {
  const [otwarte, ustaw] = useState(false);
  const okno = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open={otwarte} onOpenChange={ustaw}>
      <Dialog.Trigger render={<Przycisk znak={Lightbulb} wariant={wariant}>Zaproponuj zmiany</Przycisk>} />
      <Dialog.Portal>
        <Dialog.Backdrop className={css.tlo} />
        <Dialog.Popup ref={okno} initialFocus={okno} className={css.okno}><Tresc onZamknij={() => ustaw(false)} /></Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Tresc({ onZamknij }: { onZamknij: () => void }) {
  // Okno zamyka się po zastosowaniu, a w trakcie zamykania ma pokazywać belkę, od której zaczęło.
  const [projekt] = useState(() => useProjekt.getState().projekt);
  const gotowe = usePraca('dobor', projekt);
  const [wybrana, wybierz] = useState(0);
  const dobor = gotowe?.wynik;
  const propozycja = dobor?.propozycje[wybrana];
  return (
    <>
      <header className={css.naglowek}>
        <Dialog.Title className={css.tytul}>{!gotowe ? 'Szukam zmian' : gotowe.nieudane ? 'Nie udało się poszukać zmian' : propozycja ? tytul(propozycja) : 'Program nie znalazł zmiany, która to naprawi'}</Dialog.Title>
        <Dialog.Close render={<Przycisk znak={X} ikona="Zamknij" />} />
      </header>
      {gotowe?.nieudane ? <p>{poPorazce(gotowe.nieudane, 'Otwórz to okno jeszcze raz, a program spróbuje ponownie.', 'Zmień wymiary albo obciążenia belki i otwórz to okno jeszcze raz.')}</p> : gotowe && !propozycja ? <Bezradny zdania={dobor?.przekroczone.map((s) => s.opis) ?? []} /> : null}
      {propozycja ? (
        <>
          <fieldset className={css.lista}>
            <legend className="tylko-czytnik">Propozycje</legend>
            {dobor.propozycje.map((p, i) => (
              <label key={p.zdanie} data-wybrana={i === wybrana || undefined}>
                <input type="radio" name="propozycja" checked={i === wybrana} onChange={() => wybierz(i)} />
                <span><Tekst>{zmianySlowami(p)}</Tekst></span>
                <span className={css.masa}>{zapis(p.stal.po, 0)} kg stali{roznica(p)}</span>
              </label>
            ))}
          </fieldset>
          <Porownanie przed={projekt} propozycja={propozycja} przekroczone={dobor.przekroczone} />
          <footer className={css.stopka}>
            <Przycisk
              znak={Check}
              wariant="glowny"
              onClick={() => {
                zastosuj(() => propozycja.projekt, 'Zmieniono belkę');
                onZamknij();
              }}
            >
              Zastosuj
            </Przycisk>
          </footer>
        </>
      ) : null}
    </>
  );
}

const tytul = ({ pozostale }: Propozycja): string =>
  (pozostale.length === 0 ? 'Po tej zmianie belka spełni wszystkie warunki' : 'Ta zmiana pomoże, ale nie wystarczy');

const zmianySlowami = ({ zmiany }: Propozycja): string =>
  zeSrednica(`${zmiany.map((z, i) => (i === 0 ? z.opis : z.opis.charAt(0).toLocaleLowerCase('pl') + z.opis.slice(1))).join(', ')}.`);

function roznica({ stal: { przed, po } }: Propozycja): string {
  const r = Math.round(po) - Math.round(przed);
  return r === 0 ? '' : ` (${r > 0 ? '+' : '\u2212'}${Math.abs(r)})`;
}

const Bezradny = ({ zdania }: { zdania: readonly string[] }) => <ul className={css.powody}>{zdania.map((z) => <li key={z}><Tekst>{z}</Tekst></li>)}</ul>;

/** Ta sama belka przed i po, a obok warunki, które dziś są przekroczone. */
function Porownanie({ przed, propozycja: { projekt: po, zmiany, skutki, pozostale }, przekroczone }: { przed: Projekt; propozycja: Propozycja; przekroczone: Dobor['przekroczone'] }) {
  const [ref, szerokosc] = useSzerokosc(480);
  const zmienione = useMemo(() => new Set(zmiany.flatMap((z) => z.id ?? [])), [zmiany]);
  const zostaje = new Set(pozostale.map((s) => s.id));
  const naprawiane = skutki.filter((s) => przekroczone.some((q) => q.id === s.id) || zostaje.has(s.id));
  return (
    <div className={css.porownanie}>
      <div className={css.belki}>
        <section ref={ref}><h3>Teraz</h3><Belka projekt={przed} drugi={po} szerokosc={szerokosc} zmienione={zmienione} /></section>
        <section><h3>Po zmianie</h3><Belka projekt={po} drugi={przed} szerokosc={szerokosc} zmienione={zmienione} /></section>
      </div>
      {naprawiane.length > 0 ? (
        <table className={css.skutki}>
          <thead><tr><th scope="col">Warunek</th><th scope="col">Teraz</th><th scope="col">Po zmianie</th></tr></thead>
          <tbody>
            {naprawiane.map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.nazwa}</th>
                <td data-zle={przekroczone.some((q) => q.id === s.id) || undefined}>{wykorzystanie(s.przed)}</td>
                <td data-zle={zostaje.has(s.id) || undefined}>{wykorzystanie(s.po)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {pozostale.filter((s) => !naprawiane.some((q) => q.id === s.id)).map((s) => <p key={s.id}><Tekst>{s.opis}</Tekst></p>)}
    </div>
  );
}

/** `drugi` to belka po przeciwnej stronie. Obie mają jedną skalę, więc widać, która jest wyższa. */
function Belka({ projekt, drugi, szerokosc, zmienione }: { projekt: Projekt; drugi: Projekt; szerokosc: number; zmienione: ReadonlySet<string> }) {
  const wynik = analizaProjektu(projekt);
  if (!wynik.ok) return null;
  const { model, analiza } = wynik;
  const wykaz = wykazStali(projekt, wynik);
  const wyzsza = Math.max(projekt.przekroj.h, drugi.przekroj.h);
  return (
    <>
      <Widok model={model} wykaz={wykaz} u={ulozWidok(model, wykaz, { szerokosc, samaBelka: true })} zmienione={zmienione} />
      <PrzekrojPretow model={model} wykaz={wykaz} przekroj={najwazniejszy(roznePrzekroje(model), analiza.zapas.x)} skala={skalaPrzekroju(model, Math.min(szerokosc - 112, 240), (120 * projekt.przekroj.h) / wyzsza)} zmienione={zmienione} />
    </>
  );
}

/** Przekrój z miejsca, które decyduje o belce. */
const najwazniejszy = (przekroje: readonly Przekroj[], x: number): Przekroj =>
  przekroje.reduce((a, p) => (Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a));

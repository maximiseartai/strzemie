/** Cudze liczby: jedna w wierszu, tak jak każde inne pole w programie. Pod nazwą stoi wynik Strzemienia. */
import { useId } from 'react';
import { Menu } from '@base-ui/react/menu';
import { ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { naLiczbe, type Rachunek } from '@strzemie/silnik';
import { Dodaj, KRESKA, NAKLADKA, POLE, Przycisk, Przyciski } from '../ui/index.tsx';
import { zaznaczPoKliku } from '../ui/zaznacz.ts';
import { domyslnePytania, mozliwePytania } from './liczby.ts';
import { jednostkaWyniku, nazwaPytania, WIELKOSCI, zapisWyniku } from './slowa.ts';
import { klucz, pytanieZ, useRoznica, type KluczPytania } from './stan.ts';
import css from './roznica.module.css';

export function dodajWiersz(k: KluczPytania): void {
  useRoznica.setState((s) => ({ dodane: [...s.dodane.filter((q) => q !== k), k] }));
  // Pole pojawia się w następnej klatce i od razu czeka na liczbę.
  requestAnimationFrame(() => document.getElementById(`liczba-${k}`)?.focus());
}

export default function Pytanie({ rachunek, widoczne, onTabela }: { rachunek: Rachunek; widoczne: readonly KluczPytania[]; onTabela: () => void }) {
  const stale = new Set(domyslnePytania(rachunek));
  return (
    <section className={css.pytanie} aria-label="Wynik z innego programu albo z kartki">
      {widoczne.map((k) => <Wiersz key={k} k={k} rachunek={rachunek} usuwalny={!stale.has(k)} />)}
      <Przyciski>
        <InnaLiczba rachunek={rachunek} widoczne={widoczne} />
        <Przycisk znak={ClipboardPaste} onClick={onTabela}>Wklej tabelę</Przycisk>
      </Przyciski>
    </section>
  );
}

function Wiersz({ k, rachunek, usuwalny }: { k: KluczPytania; rachunek: Rachunek; usuwalny: boolean }) {
  const tekst = useRoznica((s) => s.wpisy[k] ?? '');
  const id = useId();
  const pytanie = pytanieZ(k);
  const nazwa = nazwaPytania(pytanie, rachunek);
  const zly = tekst.trim() !== '' && !Number.isFinite(naLiczbe(tekst));
  const zmien = (nowy: string) => useRoznica.setState((s) => ({ wpisy: { ...s.wpisy, [k]: nowy }, wlaczony: null }));
  return (
    <div className={css.wiersz} data-usuwalny={usuwalny || undefined}>
      <label htmlFor={`liczba-${k}`} className={css.nazwa}>
        {nazwa}<span className="tylko-czytnik">, {jednostkaWyniku(pytanie.wielkosc)}</span>
        {tekst.trim() !== '' && !zly ? <span className={css.wlasny}>Strzemię {zapisWyniku(rachunek.licz(pytanie, {}), pytanie.wielkosc)}</span> : null}
      </label>
      <div className={POLE.ramka} {...(zly ? { 'data-blad': '' } : {})}>
        <input
          id={`liczba-${k}`} className={POLE.wejscie} type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={tekst}
          aria-invalid={zly || undefined} aria-describedby={zly ? id : undefined} onChange={(e) => zmien(e.target.value)}
          {...zaznaczPoKliku}
        />
        <span className={POLE.jednostka} aria-hidden>{jednostkaWyniku(pytanie.wielkosc)}</span>
      </div>
      {usuwalny ? (
        <Przycisk
          znak={Trash2} ikona={`Usuń: ${nazwa}`}
          onClick={() => useRoznica.setState((s) => ({ dodane: s.dodane.filter((q) => q !== k), wpisy: Object.fromEntries(Object.entries(s.wpisy).filter(([q]) => q !== k)), wlaczony: null }))}
        />
      ) : null}
      {zly ? <p id={id} className={css.zly}>To nie jest liczba.</p> : null}
    </div>
  );
}

function InnaLiczba({ rachunek, widoczne }: { rachunek: Rachunek; widoczne: readonly KluczPytania[] }) {
  const wolne = mozliwePytania(rachunek).filter((p) => !widoczne.includes(klucz(p)));
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk znak={Plus} rozwija><Dodaj />Inna liczba</Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner className={NAKLADKA.warstwa} positionMethod="fixed" sideOffset={4} align="start">
          {/* Fokus przechodzi do nowego pola, a nie z powrotem na przycisk. */}
          <Menu.Popup className={NAKLADKA.menu} finalFocus={false}>
            {WIELKOSCI.flatMap((w) => wolne.filter((p) => p.wielkosc === w)).map((p) => (
              <Menu.Item key={klucz(p)} className={NAKLADKA.pozycja} onClick={() => dodajWiersz(klucz(p))}><Plus strokeWidth={KRESKA} />{nazwaPytania(p, rachunek)}</Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

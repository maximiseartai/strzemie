/** Prawy pasek konstrukcji: co znaczą kolory, co jest na niej narysowane i jaka jest siatka pod nią. Układ taki sam jak przy belce. */
import type { ReactNode } from 'react';
import { Check, CircleOff } from 'lucide-react';
import { useWidok } from '../stan/widok.ts';
import { KRESKA } from '../ui/index.tsx';
import { ZnakScinania, ZnakSil, ZnakWykresow, type Znak } from '../ui/znaki.tsx';
import { ustaw, useRysowanie } from './stan.ts';
import { podjedzGdyTrzeba } from './widok.ts';
import type { Wielkosc } from './wynik.ts';
import { UstawieniaSiatki } from '../siatka/UstawieniaSiatki.tsx';
import css from '../scena/widok.module.css';

const KOLORY: readonly { id: Wielkosc | null; nazwa: string; Znak: Znak }[] = [
  { id: 'M', nazwa: 'Moment zginający', Znak: ZnakWykresow }, { id: 'N', nazwa: 'Ściskanie i rozciąganie', Znak: ZnakSil }, { id: null, nazwa: 'Bez kolorów', Znak: CircleOff },
];
const WYKRESY: readonly { id: Wielkosc; nazwa: string; Znak: Znak }[] = [
  { id: 'M', nazwa: 'Moment zginający', Znak: ZnakWykresow }, { id: 'V', nazwa: 'Siła poprzeczna', Znak: ZnakScinania }, { id: 'N', nazwa: 'Siła podłużna', Znak: ZnakSil },
];

const naRysunku = (): void => useWidok.setState({ widok: '3d' });

export default function WidokKonstrukcji() {
  const { kolory, wykres } = useRysowanie();
  return (
    <div className={css.widok}>
      <Czesc tytul="Kolory na konstrukcji">
        {KOLORY.map(({ id, nazwa, Znak: Z }) => <Pozycja key={nazwa} rodzaj="radio" grupa="kolory" nazwa={nazwa} Znak={Z} wybrana={kolory === id} onWybor={() => { ustaw({ kolory: id }); naRysunku(); }} />)}
      </Czesc>
      <Czesc tytul="Rysunek na konstrukcji">
        {/* Dwa wykresy naraz zlałyby się w jeden, więc włączenie jednego gasi drugi. */}
        {WYKRESY.map(({ id, nazwa, Znak: Z }) => <Pozycja key={id} rodzaj="checkbox" grupa={`wykres-${id}`} nazwa={nazwa} Znak={Z} wybrana={wykres === id} onWybor={(tak) => { ustaw({ wykres: tak ? id : null }); naRysunku(); podjedzGdyTrzeba(); }} />)}
      </Czesc>
      <UstawieniaSiatki />
    </div>
  );
}

const Czesc = ({ tytul, children }: { tytul: string; children: ReactNode }) => <fieldset className={css.czesc}><legend>{tytul}</legend>{children}</fieldset>;

function Pozycja({ rodzaj, grupa, nazwa, Znak: Z, wybrana, onWybor }: { rodzaj: 'radio' | 'checkbox'; grupa: string; nazwa: string; Znak: Znak; wybrana: boolean; onWybor: (tak: boolean) => void }) {
  return (
    <label className={css.pozycja}>
      <input type={rodzaj} name={grupa} className="tylko-czytnik" checked={wybrana} onChange={(e) => onWybor(e.target.checked)} />
      <Z strokeWidth={KRESKA} /><span>{nazwa}</span>{wybrana ? <Check size={16} /> : null}
    </label>
  );
}

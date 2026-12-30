/** Pola, które ma tylko płyta, i to, co w belce ze stropu ustala rzut. */
import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Projekt } from '@strzemie/silnik';
import { edytuj, zmienRaz } from '../dane/edycja.ts';
import { SREDNICE } from '../dane/opisy.ts';
import { Liczba, Pole } from '../dane/pola.tsx';
import { liczba } from '../format.ts';
import { useProjekt } from '../stan/projekt.ts';
import { zamknijPret } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dodaj, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { ZnakRzutu } from '../ui/znaki.tsx';
import type { PasmoPlyty } from './elementy.ts';
import css from './pola.module.css';

export function ZRzutu() {
  return (
    <>
      <p>Długość i podpory wynikają z linii na rzucie.</p>
      <Przyciski><Przycisk znak={ZnakRzutu} onClick={() => { zamknijPret(); useWidok.setState({ widok: 'rzut' }); }}>Zmień na rzucie</Przycisk></Przyciski>
    </>
  );
}

export function GruboscPlyty() {
  const h = useProjekt((s) => s.projekt.przekroj.h);
  return <Pole nazwa="Grubość" jednostka="mm" wartosc={h} miejsca={0} krok={10} min={50} max={500} uwagi="grubosc" onZmiana={(v) => edytuj('grubosc', (p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 1000, h: v } }))} />;
}

type Prety = PasmoPlyty['zbrojenie']['prety'][number];
const zmienPrety = (zmien: (lista: Prety[]) => Prety[]) => (p: Projekt): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, prety: zmien((p as PasmoPlyty).zbrojenie.prety) } });
const SREDNICE_PLYTY = SREDNICE.filter((s) => s <= 16);

/** „⌀8 co 190”, tak jak opisuje się pręty płyty na rysunku. Rozstaw przeciąga się suwakiem albo wpisuje. */
export function PretyPlyty() {
  const { prety, rozdzielcze, otulina } = useProjekt((s) => (s.projekt as unknown as PasmoPlyty).zbrojenie);
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const dodaj = (polozenie: 'dol' | 'gora') => zmienRaz(zmienPrety((lista) => {
    const nr = Math.max(0, ...lista.map((g) => Number(/(\d+)$/.exec(g.id)?.[1] ?? 0))) + 1;
    return [...lista, { id: `${polozenie}-${nr}`, polozenie, warstwa: 1, liczba: 5, srednica: 8, rozstaw: 190, odX: 0, doX: L }];
  }));
  const ustawRozdzielcze = (z: Partial<typeof rozdzielcze>) => (p: Projekt): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, rozdzielcze: { ...rozdzielcze, ...z } } as Projekt['zbrojenie'] });
  return (
    <>
      <ul className={css.prety} aria-label="Pręty płyty">
        {prety.map((g) => {
          const zmien = (z: Partial<Prety>) => zmienPrety((lista) => lista.map((q) => (q.id === g.id ? { ...q, ...z } : q)));
          return (
            <Rozstaw
              key={g.id} nazwa={g.polozenie === 'gora' ? 'Pręty górne' : 'Pręty dolne'} srednica={g.srednica} rozstaw={g.rozstaw} max={400}
              onSrednica={(srednica) => zmienRaz(zmien({ srednica }))} onRozstaw={(rozstaw) => edytuj(`rozstaw:${g.id}`, zmien({ rozstaw }))}
              {...(prety.length > 1 && { onUsun: () => zmienRaz(zmienPrety((lista) => lista.filter((q) => q.id !== g.id))) })}
            />
          );
        })}
        <Rozstaw nazwa="Pręty rozdzielcze" srednica={rozdzielcze.srednica} rozstaw={rozdzielcze.rozstaw} max={400} onSrednica={(srednica) => zmienRaz(ustawRozdzielcze({ srednica }))} onRozstaw={(rozstaw) => edytuj('rozdzielcze', ustawRozdzielcze({ rozstaw }))} />
      </ul>
      <Przyciski>
        <Przycisk znak={Plus} onClick={() => dodaj('dol')}><Dodaj />Dolne</Przycisk>
        <Przycisk znak={Plus} onClick={() => dodaj('gora')}><Dodaj />Górne</Przycisk>
      </Przyciski>
      <Pole nazwa="Otulina" jednostka="mm" wartosc={otulina} miejsca={0} krok={5} min={5} max={100} uwagi="zbrojenie.otulina" onZmiana={(v) => edytuj('otulina', (p) => ({ ...p, zbrojenie: { ...p.zbrojenie, otulina: v } }))} />
    </>
  );
}

function Rozstaw({ nazwa, srednica, rozstaw, max, onSrednica, onRozstaw, onUsun }: {
  nazwa: string; srednica: number; rozstaw: number; max: number; onSrednica: (v: number) => void; onRozstaw: (v: number) => void; onUsun?: () => void;
}) {
  const id = useId();
  const lista = SREDNICE_PLYTY.includes(srednica as never) ? SREDNICE_PLYTY : [...SREDNICE_PLYTY, srednica].toSorted((a, b) => a - b);
  return (
    <li className={css.rozstaw}>
      <span id={id}>{nazwa}</span>
      <div className={css.pola}>
        <Wybor nazwa={`${nazwa}, średnica`} wartosc={String(srednica)} opcje={lista.map((s) => ({ wartosc: String(s), etykieta: `⌀${liczba(s, 'wymiar')}` }))} onZmiana={(v) => onSrednica(Number(v))} />
        <span aria-hidden>co</span>
        <Liczba nazwa={`${nazwa} co`} jednostka="mm" wartosc={rozstaw} miejsca={0} krok={10} min={40} max={1000} onZmiana={onRozstaw} />
        {onUsun ? <Przycisk znak={Trash2} ikona={`Usuń: ${nazwa.toLowerCase()}`} onClick={onUsun} /> : null}
      </div>
      <input
        className={css.suwak} type="range" min={70} max={max} step={10} value={Math.min(rozstaw, max)} aria-label={`${nazwa}, rozstaw, mm`} aria-valuetext={`co ${rozstaw} mm`}
        onChange={(e) => onRozstaw(Number(e.target.value))} onPointerUp={() => useProjekt.setState({ gest: null })} onKeyUp={() => useProjekt.setState({ gest: null })}
      />
    </li>
  );
}

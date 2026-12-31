/** Pola, które ma tylko płyta, i to, co w belce ze stropu ustala rzut. */
import { zGranic } from '@strzemie/silnik';
import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Projekt } from '@strzemie/silnik';
import { edytuj, zmienRaz } from '../dane/edycja.ts';
import { SREDNICE } from '../dane/opisy.ts';
import { Liczba, Pole } from '../dane/pola.tsx';
import { liczba, zapis } from '../format.ts';
import { suwak } from '../gest/bez-ruchu.ts';
import { useProjekt, zakonczGest } from '../stan/projekt.ts';
import { zamknijElement } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Dodaj, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { ZnakRzutu } from '../ui/znaki.tsx';
import { metodyPasma, type PasmoPlyty } from './elementy.ts';
import { jednakoweMomenty, najwiekszeMomenty } from './momenty.ts';
import css from './pola.module.css';

export function ZRzutu() {
  return (
    <>
      <p>Długość i podpory wynikają z linii na rzucie.</p>
      <Przyciski><Przycisk znak={ZnakRzutu} onClick={() => { zamknijElement(); useWidok.setState({ widok: 'rzut' }); }}>Zmień na rzucie</Przycisk></Przyciski>
    </>
  );
}

export function GruboscPlyty() {
  const h = useProjekt((s) => s.projekt.przekroj.h);
  return <Pole nazwa="Grubość" jednostka="mm" wartosc={h} miejsca={0} krok={10} {...zGranic('grubosc')} uwagi="grubosc" onZmiana={(v) => edytuj('grubosc', (p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 1000, h: v } }))} />;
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
      <Momenty />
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
      <Pole nazwa="Otulina" jednostka="mm" wartosc={otulina} miejsca={0} krok={5} {...zGranic('otulina')} uwagi="zbrojenie.otulina" onZmiana={(v) => edytuj('otulina', (p) => ({ ...p, zbrojenie: { ...p.zbrojenie, otulina: v } }))} />
    </>
  );
}

const METODY = [
  { wartosc: 'sprezysta', etykieta: 'Sprężyście', dymek: 'Momenty belki ciągłej, dla najgorszego ustawienia obciążenia.' },
  { wartosc: 'plastyczna', etykieta: 'Po wyrównaniu', dymek: 'Wzory ql²/11 i ql²/16. Przekrój nad żebrem się obraca i oddaje część momentu przęsłu.' },
] as const;

function Momenty() {
  const projekt = useProjekt((s) => s.projekt) as unknown as Projekt & Pick<PasmoPlyty, 'metoda'>;
  const m = metodyPasma(projekt);
  if (!m || projekt.belka.podpory.length < 3) return null;
  const { metoda = 'sprezysta' } = projekt;
  return (
    <div className={css.momenty}>
      <Segmenty nazwa="Momenty w płycie" wartosc={metoda} opcje={METODY} onZmiana={(v) => zmienRaz((p) => ({ ...p, metoda: v }))} />
      {metoda === 'plastyczna' && !m.dozwolona ? <p role="alert" data-zle="">{m.powod}</p> : null}
      <table aria-label="Momenty obiema metodami">
        <thead><tr><th scope="col">kNm</th><th scope="col">Sprężyście</th><th scope="col">Po wyrównaniu</th></tr></thead>
        <tbody>{najwiekszeMomenty(jednakoweMomenty(m.miejsca)).map((w) => <tr key={w.nazwa}><th scope="row">{w.nazwa}</th><td>{zapis(w.sprezysty, 2)}</td><td>{zapis(w.wyrownany, 2)}</td></tr>)}</tbody>
      </table>
    </div>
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
        <Liczba nazwa={`${nazwa} co`} jednostka="mm" wartosc={rozstaw} miejsca={0} krok={10} {...zGranic('rozstawWPlycie')} onZmiana={onRozstaw} />
        {onUsun ? <Przycisk znak={Trash2} ikona={`Usuń: ${nazwa.toLowerCase()}`} onClick={onUsun} /> : null}
      </div>
      <input
        className={css.suwak} type="range" min={70} max={max} step={10} value={Math.min(rozstaw, max)} aria-label={`${nazwa}, rozstaw, mm`} aria-valuetext={`co ${rozstaw} mm`}
        onChange={(e) => onRozstaw(Number(e.target.value))} onPointerDown={suwak(zakonczGest, zakonczGest)} onKeyUp={zakonczGest}
      />
    </li>
  );
}

import { RotateCcw } from 'lucide-react';
import type { Broniony, Pytanie } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useUklad } from '../stan/uklad.ts';
import { Przycisk, Przyciski, Pusto, Wybor } from '../ui/index.tsx';
import { dalej, doPowtorki, kolejna, odpowiedz, udzielona, wrocDo, zadane, type DoPowtorki } from './rozmowa.ts';
import { useObrona, usePytania, wybierzElement, zmienRozmowe, type Mozliwe } from './stan.ts';
import { maCoBronic } from './wejscie.ts';
import { Zadane } from './Zadane.tsx';
import css from './obrona.module.css';

const RODZAJE = [{ rodzaj: 'rygiel', nazwa: 'Rygiel, o który pytam' }, { rodzaj: 'slup', nazwa: 'Słup, o który pytam' }, { rodzaj: 'stopa', nazwa: 'Stopa, o którą pytam' }] as const satisfies readonly { rodzaj: keyof Broniony; nazwa: string }[];

function Elementy({ mozliwe, o }: { mozliwe: Mozliwe; o: Broniony }) {
  return (
    <div className={css.elementy} role="group" aria-label="O co pytam">
      {RODZAJE.map(({ rodzaj, nazwa }) => {
        const wybrany = o[rodzaj];

        return wybrany === null ? null : <Wybor key={rodzaj} nazwa={nazwa} wartosc={wybrany} opcje={mozliwe[rodzaj].map((q) => ({ wartosc: q.id, etykieta: q.nazwa }))} onZmiana={(id) => wybierzElement(rodzaj, id)} />;
      })}
    </div>
  );
}

function Koniec({ lista, ile, onJeszczeRaz }: { lista: readonly DoPowtorki[]; ile: number; onJeszczeRaz: () => void }) {
  return (
    <section className={css.koniec} aria-label="Koniec rozmowy">
      <h1 className={css.tresc}>{lista.length === 0 ? 'Na każde pytanie masz dobrą odpowiedź' : `Do powtórki: ${lista.length} z ${ile}`}</h1>
      {lista.length === 0 ? null : <ul className={css.opcje}>{lista.map(({ p, nr }) => <li key={p.id}><button type="button" className={css.opcja} onClick={() => zmienRozmowe((r) => wrocDo(r, p, nr))}>{p.tresc.tekst}</button></li>)}</ul>}
      <Przyciski><Przycisk znak={RotateCcw} wariant="glowny" onClick={onJeszczeRaz}>Jeszcze raz, inne pytania</Przycisk></Przyciski>
    </section>
  );
}

export function Tresc({ u, pytania }: { u: Uklad; pytania: readonly Pytanie[] | null }) {
  const rozmowa = useObrona((s) => s.rozmowa);

  if (pytania?.length === 0) return <Pusto>Najpierw popraw ramę tak, żeby program ją policzył. Pytam tylko o to, co jest w obliczeniach.</Pusto>;
  const lista = pytania && zadane(rozmowa, pytania);

  if (!pytania || !lista || lista.length === 0) return <Pusto>Układam pytania o Twoją ramę.</Pusto>;
  const p = lista[rozmowa.nr];

  if (!p) return <Koniec lista={doPowtorki(rozmowa, pytania)} ile={lista.length} onJeszczeRaz={() => zmienRozmowe((r) => kolejna(r, pytania))} />;

  return (
    <Zadane
      key={`${rozmowa.rozmowy.length} ${p.id}`} u={u} p={p} miejsce={`pytanie ${rozmowa.nr + 1} z ${lista.length}`} ostatnie={rozmowa.powtorka || rozmowa.nr === lista.length - 1} udzielona={udzielona(rozmowa, p)}
      onOdpowiedz={(o) => zmienRozmowe((r) => odpowiedz(r, p, o))} onDalej={() => zmienRozmowe((r) => dalej(r, lista.length))}
    />
  );
}

function PrzedObrona({ u, sesja }: { u: Uklad; sesja: number }) {
  const { mozliwe, o, pytania } = usePytania(u, sesja);

  return <ZPaskami strona srodek="dokument" kolumna={<Elementy mozliwe={mozliwe} o={o} />}><div className={css.strona}><Tresc u={u} pytania={pytania} /></div></ZPaskami>;
}

export default function Obrona() {
  const u = useUklad((s) => s.uklad);
  const sesja = useUklad((s) => s.sesja);

  return u && maCoBronic(u) ? <PrzedObrona u={u} sesja={sesja} /> : <ZPaskami strona srodek="dokument" kolumna={null}><Pusto>Najpierw otwórz albo narysuj ramę żelbetową.</Pusto></ZPaskami>;
}

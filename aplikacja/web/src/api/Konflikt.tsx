/** Wybór wersji, gdy projekt zapisano w międzyczasie w innym oknie. Bez wyboru zapis stoi, więc okna nie da się po prostu zamknąć. */
import { Dialog } from '@base-ui/react/dialog';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Projekt } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { jestBelka, jestPowierzchnia, jestTeczka, jestUkladem, useDokument, type Tresc as Dokument } from '../stan/dokument.ts';
import { slowa } from '@strzemie/edycja/slowa';
import { Przycisk } from '../ui/index.tsx';
import type { ZapisanyProjekt } from './klient.ts';
import { kiedy } from './Projekty.tsx';
import { rozwiazKonflikt, useZapis } from './zapis.ts';
import css from './okno.module.css';

/** Część belki pokazywana w porównaniu wersji. */
export interface Cecha<T = Projekt> {
  nazwa: string;
  wartosc: (p: T) => unknown;
  opis: (p: T) => string;
}

interface Cechy {
  belki: readonly Cecha[];
  konstrukcji: readonly Cecha<Uklad>[];
  stropu: readonly Cecha<Teczka>[];
  powierzchni: readonly Cecha<Powierzchnia>[];
}

/** Dokumenty różnych rodzajów nie mają wspólnych części. Porównuje się je tylko wtedy, gdy obie wersje są tego samego rodzaju. */
function roznice(a: Dokument, b: Dokument, { belki, konstrukcji, stropu, powierzchni }: Cechy): { nazwa: string; a: string; b: string }[] {
  const porownaj = <T,>(cechy: readonly Cecha<T>[], x: T, y: T) =>
    cechy.filter((c) => JSON.stringify(c.wartosc(x)) !== JSON.stringify(c.wartosc(y))).map((c) => ({ nazwa: c.nazwa, a: c.opis(x), b: c.opis(y) }));
  if (jestPowierzchnia(a) && jestPowierzchnia(b)) return porownaj(powierzchni, a, b);
  if (jestTeczka(a) && jestTeczka(b)) return porownaj(stropu, a, b);
  if (jestUkladem(a) && jestUkladem(b)) return porownaj(konstrukcji, a, b);
  if (jestBelka(a) && jestBelka(b)) return porownaj(belki, a, b);
  return [{ nazwa: 'Rodzaj', a: slowa(a).mianownik, b: slowa(b).mianownik }];
}

export function Konflikt({ cechy }: { cechy: Cechy }) {
  const konflikt = useZapis((s) => s.konflikt);
  return (
    <Dialog.Root open={konflikt !== null}>
      <Dialog.Portal>
        <Dialog.Backdrop className={css.tlo} />
        <Dialog.Popup className={css.okno}>
          {konflikt ? <Tresc konflikt={konflikt} cechy={cechy} /> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Tresc({ konflikt, cechy }: { konflikt: ZapisanyProjekt; cechy: Cechy }) {
  const moja = useDokument((d) => d.tresc);
  const rozne = roznice(moja, konflikt.projekt, cechy);
  return (
    <>
      <div className={css.naglowek}>
        <Dialog.Title>Która wersja ma zostać?</Dialog.Title>
      </div>
      <Dialog.Description className={css.wstep}>
        Ten projekt zapisano w innym oknie ({kiedy(konflikt.zmieniono)}). Twoje zmiany nie są jeszcze zapisane.
      </Dialog.Description>
      <table className={css.porownanie}>
        <thead>
          <tr><th scope="col"><span className="tylko-czytnik">Część projektu</span></th><th scope="col">Twoja</th><th scope="col">Nowsza</th></tr>
        </thead>
        <tbody>
          {rozne.map(({ nazwa, a, b }) => (
            <tr key={nazwa}>
              <th scope="row">{nazwa}</th>
              {a === b ? <td colSpan={2}>{a}, różnice w szczegółach</td> : <><td>{a}</td><td>{b}</td></>}
            </tr>
          ))}
          {rozne.length === 0 ? <tr><td colSpan={3}>Obie wersje mają te same dane.</td></tr> : null}
        </tbody>
      </table>
      <div className={css.stopka}>
        <Przycisk znak={Check} wariant="glowny" onClick={() => void rozwiazKonflikt('moja')}>Zostaw moją</Przycisk>
        <Przycisk znak={RefreshCw} onClick={() => void rozwiazKonflikt('nowsza')}>Weź nowszą</Przycisk>
        <Przycisk znak={Copy} onClick={() => void rozwiazKonflikt('obie')}>Zapisz moją jako kopię</Przycisk>
      </div>
    </>
  );
}

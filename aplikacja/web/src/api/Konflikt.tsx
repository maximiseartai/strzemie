/** Wybór wersji, gdy projekt zapisano w międzyczasie w innym oknie. Bez wyboru zapis stoi, więc okna nie da się po prostu zamknąć. */
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Projekt } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { jestBelka, jestPowierzchnia, jestTeczka, jestUkladem, useDokument, type Tresc as Dokument } from '../stan/dokument.ts';
import { slowa } from '@strzemie/edycja/slowa';
import type { ZapisanyProjekt } from './klient.ts';
import { kiedy } from './Projekty.tsx';
import { OknoPytania, PytanieOWersje, type Roznica } from './PytanieOWersje.tsx';
import { rozwiazKonflikt, useZapis } from './zapis.ts';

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
function roznice(a: Dokument, b: Dokument, { belki, konstrukcji, stropu, powierzchni }: Cechy): Roznica[] {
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

  return <OknoPytania otwarte={konflikt !== null}>{konflikt ? <Tresc konflikt={konflikt} cechy={cechy} /> : null}</OknoPytania>;
}

function Tresc({ konflikt, cechy }: { konflikt: ZapisanyProjekt; cechy: Cechy }) {
  const moja = useDokument((d) => d.tresc);

  return (
    <PytanieOWersje
      slowa={{ wstep: `Ten projekt zapisano w innym oknie (${kiedy(konflikt.zmieniono)}). Twoje zmiany nie są jeszcze zapisane.`, czesc: 'Część projektu', druga: 'Nowsza', wezDruga: 'Weź nowszą' }}
      rozne={roznice(moja, konflikt.projekt, cechy)} onMoja={() => void rozwiazKonflikt('moja')} onDruga={() => void rozwiazKonflikt('nowsza')} onObie={() => void rozwiazKonflikt('obie')}
    />
  );
}

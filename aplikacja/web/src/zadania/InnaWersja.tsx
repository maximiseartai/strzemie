import { wielkosciZadania } from '@strzemie/zadania';
import { kiedy } from '../api/Projekty.tsx';
import { OknoPytania, PytanieOWersje, type Roznica } from '../api/PytanieOWersje.tsx';
import { zakresParametru } from './opis.ts';
import { zapisBezKolejnosciPol, type DoPorownania } from './rozdane.ts';
import { useZadania, wybierzWersje, type Ukladane } from './stan.ts';

interface CzescZadania {
  readonly nazwa: string;
  readonly tresc: (u: Ukladane) => DoPorownania;
  readonly opis: (u: Ukladane) => string;
}

const CZESCI: readonly CzescZadania[] = [
  { nazwa: 'Tytuł', tresc: ({ zadanie: z }) => [z.tytul], opis: (u) => u.zadanie.tytul },
  { nazwa: 'Belka', tresc: ({ zadanie: z }) => z.wzor, opis: (u) => u.zadanie.wzor.nazwa },
  { nazwa: 'Zmienne', tresc: ({ zadanie: z }) => [z.parametry, z.dane], opis: (u) => Object.entries(u.zadanie.parametry).map(([symbol, p]) => `${symbol}: ${zakresParametru(p)}`).join('; ') || 'nic się nie zmienia' },
  { nazwa: 'Pytania', tresc: ({ zadanie: z }) => [z.pytania, z.typoweBledy, z.dopuszczalne, z.zapis], opis: (u) => wielkosciZadania(u.zadanie).filter((w) => u.zadanie.pytania.some((p) => p.wielkosc === w.id)).map((w) => w.nazwa).join('; ') || 'brak' },
  { nazwa: 'Numery', tresc: ({ od, ile }) => [od, ile], opis: ({ od, ile }) => `${od} do ${od + ile - 1}` },
];

export const roznice = (moja: Ukladane, druga: Ukladane): Roznica[] =>
  CZESCI.flatMap(({ nazwa, tresc, opis }) => (zapisBezKolejnosciPol(tresc(moja)) === zapisBezKolejnosciPol(tresc(druga)) ? [] : [{ nazwa, a: opis(moja), b: opis(druga) }]));

export function InnaWersja({ u }: { readonly u: Ukladane }) {
  const druga = useZadania((s) => s.zInnegoOkna);

  return (
    <OknoPytania otwarte={druga !== null}>
      {druga ? (
        <PytanieOWersje
          slowa={{ wstep: `To zadanie zmieniono też w drugim oknie (${kiedy(druga.zmieniono)}).`, czesc: 'Część zadania', druga: 'Z drugiego okna', wezDruga: 'Weź z drugiego okna' }}
          rozne={roznice(u, druga)} onMoja={() => void wybierzWersje('moja')} onDruga={() => void wybierzWersje('z innego okna')} onObie={() => void wybierzWersje('obie')}
        />
      ) : null}
    </OknoPytania>
  );
}

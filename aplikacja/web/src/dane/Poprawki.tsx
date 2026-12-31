/** Belka, która nie stoi: jedno zdanie, co się rusza, i zmiany, z których każda sama wystarcza. Silnik sprawdził każdą z nich. */
import { useEffect, useRef } from 'react';
import { Lock, Pause, Play, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { rodzajPodpory, zmienUklad, type IdRodzajuPodpory, type Projekt, type UkladZmienny, type ZmianaUkladu } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { useProjekt } from '../stan/projekt.ts';
import { zaznacz } from '../stan/widok.ts';
import { Dodaj, Przycisk, Przyciski } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import { przewinPoRozwinieciu } from '../ui/przewin.ts';
import { popraw, zmienRaz } from './edycja.ts';
import css from './podpora.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** „Zmień A na …”. */
const NA_JAKA: Record<IdRodzajuPodpory, string> = {
  przegubowaNieprzesuwna: 'przegubową nieprzesuwną', przegubowaPrzesuwna: 'przegubową przesuwną', utwierdzenie: 'utwierdzenie', utwierdzeniePrzesuwneWzdluz: 'teleskop',
  utwierdzeniePrzesuwneWPoprzek: 'łyżwę', sprezysta: 'podporę sprężystą', utwierdzenieSprezyste: 'utwierdzenie sprężyste',
};

export function nazwaPoprawki(zmiany: readonly ZmianaUkladu[], belka: Projekt['belka']): { znak: Znak; nazwa: string } {
  const nowe = zmiany.flatMap((z) => (z.co === 'dodajPodpore' ? [z.x] : [])).sort((a, b) => a - b);
  if (nowe.length > 1) return { znak: Plus, nazwa: `Podpory w ${nowe.slice(0, -1).map((x) => liczba(x, 'polozenie')).join(', ')} i ${zJednostka(wymagane(nowe.at(-1), 'nowa pozycja'), 'polozenie')}` };
  const z = wymagane(zmiany[0], 'zmiana układu');

  switch (z.co) {
    case 'dodajPodpore': return { znak: Plus, nazwa: `Podpora w ${zJednostka(z.x, 'polozenie')}` };
    case 'usunPrzegub': return { znak: Trash2, nazwa: `Usuń przegub w ${zJednostka(wymagane(belka.przeguby?.find((g) => g.id === z.idPrzegubu), 'przegub').x, 'polozenie')}` };
    case 'stezZBoku': return { znak: ShieldCheck, nazwa: 'Strop trzyma belkę z boku' };
    case 'zablokuj':
    case 'utwierdz': {
      if (z.co === 'zablokuj' && z.ruch === 'bok') return { znak: Lock, nazwa: `Zablokuj ${z.idPodpory} w bok` };
      const zmienione = zmiany.flatMap((q) => ('idPodpory' in q ? [q.idPodpory] : []));
      const po = rodzajPodpory(wymagane(zmienUklad(belka, zmiany).podpory.find((p) => p.id === z.idPodpory), 'podpora'));
      return { znak: Lock, nazwa: po && zmienione.length === 1 ? `Zmień ${z.idPodpory} na ${NA_JAKA[po]}` : `Zablokuj ${zmienione.join(' i ')} ${z.co === 'zablokuj' && z.ruch === 'pion' ? 'w pionie' : 'wzdłuż'}` };
    }
    default: return z satisfies never;
  }
}

/** W otwartej grupie zdanie i poprawki stoją na jej początku, a przegub dodaje się na końcu. Nie zabieramy tylko pola, w którym ktoś właśnie pisze. */
export function PoprawkiWGrupie({ mechanizm }: { mechanizm: UkladZmienny }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement instanceof HTMLInputElement) return;
    // Nowy przegub sam przewija się na widok, więc czekamy, aż to zrobi.
    const klatka = requestAnimationFrame(() => void przewinPoRozwinieciu(() => ref.current, { block: 'nearest', plynnie: true }));
    return () => cancelAnimationFrame(klatka);
  }, []);
  return <div ref={ref} className={css.wGrupie}><Poprawki mechanizm={mechanizm} /></div>;
}

/** Pierwsza poprawka to główny krok, bo dodaje podporę tam, gdzie belka rusza się najmocniej. */
export function Poprawki({ mechanizm }: { mechanizm: UkladZmienny }) {
  const belka = useProjekt((s) => s.projekt.belka);
  const gra = useKolysanie((s) => s.gra);
  return (
    <Przyciski>
      {mechanizm.poprawki.map((zmiany, i) => {
        const { znak, nazwa } = nazwaPoprawki(zmiany, belka);
        return (
          <Przycisk
            key={nazwa} znak={znak} wariant={i === 0 ? 'glowny' : 'zwykly'}
            onClick={() => {
              zmienRaz((p) => popraw(p, zmiany));
              zaznacz(null);
            }}
          >
            {znak === Plus ? <Dodaj /> : null}{nazwa}
          </Przycisk>
        );
      })}
      <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj ruch' : 'Pokaż ruch'}</Przycisk>
    </Przyciski>
  );
}

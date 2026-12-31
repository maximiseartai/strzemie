/** Bieżąca belka obok najbliższych belek z laboratoriów. Wartości stoją w kolumnach, więc podobieństwo widać bez tłumaczenia. */
import type { ReactNode } from 'react';
import { FolderOpen } from 'lucide-react';
import { liczba, zapis } from '../format.ts';
import { Przycisk } from '../ui/index.tsx';
import { otworzBelke } from './otworz.ts';
import type { Cecha, Podobienstwo, Sposob } from './podobne.ts';
import { projektBelki } from './projekt.ts';
import type { BelkaZbadana, Cechy, DaneSprawdzenia } from './typy.ts';
import { podpis, roznicaBadania, zakres } from './zapis.ts';
import css from './sprawdzenie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Dane = DaneSprawdzenia['laboratoria'];

const CO_ZNISZCZY: Record<Sposob, string> = { zginanie: 'zniszczyłoby zginanie', scinanie: 'zniszczyłoby ścinanie', skrecanie: 'zniszczyłoby skręcanie' };

const NAZWA_CECHY: Record<Cecha, string> = {
  b: 'szerokość', h: 'wysokość', d: 'wysokość', fc: 'wytrzymałość betonu', ro: 'ilość prętów', ad: 'odległość siły od podpory', row: 'ilość strzemion',
};

/** `null` = belki nie da się policzyć, więc nie ma czego porównać. */
export function Podobne({ wynik, dane }: { wynik: Podobienstwo | null; dane: Dane }) {
  if (wynik === null) return <Zdanie>Podobne belki pojawią się, gdy twoją da się policzyć.</Zdanie>;
  if (wynik.stan === 'sa') {
    const { podobne, od, do: do_ } = wynik;
    return (
      <>
        <Zdanie>
          Twoją belkę {CO_ZNISZCZY[wynik.sposob]}. {podobne.length === 1
            ? `Na jednej podobnej belce różnica wyniosła ${roznicaBadania(od)}.`
            : `Na ${podobne.length} podobnych belkach różnica wyniosła od ${zakres(od, do_)}.`}
        </Zdanie>
        <Zestawienie sposob={wynik.sposob} twoja={wynik.cechy} belki={podobne.map((p) => p.belka)} dane={dane} odstaje={null} />
      </>
    );
  }
  if (wynik.powod === 'cecha') {
    return (
      <>
        <Zdanie>W badaniach nie ma belki podobnej do twojej. Najbliższa ma zupełnie inną {NAZWA_CECHY[wynik.cecha]}.</Zdanie>
        <Zestawienie sposob={wynik.sposob} twoja={wynik.cechy} belki={[wynik.najblizsza]} dane={dane} odstaje={wynik.cecha} />
      </>
    );
  }
  if (wynik.powod === 'ksztalt') return <Zdanie>W badaniach nie ma belki podobnej do twojej. Porównujemy z belkami prostokątnymi, a twoja ma inny przekrój.</Zdanie>;
  if (wynik.powod === 'zlozone') {
    const { liczba: ile } = wymagane(dane.grupy.find((g) => g.id === 'skrecanieZlozone'), 'grupa prętów');
    return <Zdanie>W badaniach nie ma belki podobnej do twojej. Skręcanie razem ze zginaniem zbadano tylko na {ile} małych belkach, około 150 × 305 mm.</Zdanie>;
  }
  return <Zdanie>{wynik.opis}</Zdanie>;
}

const Zdanie = ({ children }: { children: ReactNode }) => <p className={css.wniosek}>{children}</p>;

interface Kolumna { nazwa: string; cechy: readonly Cecha[]; tekst: (c: Cechy) => string }

const KOLUMNY: Record<'zD' | 'zH', Kolumna> = {
  zD: { nazwa: 'b × d, mm', cechy: ['b', 'd'], tekst: (c) => `${liczba(c.b, 'wymiar')} × ${liczba(c.d ?? Number.NaN, 'wymiar')}` },
  zH: { nazwa: 'b × h, mm', cechy: ['b', 'h'], tekst: (c) => `${liczba(c.b, 'wymiar')} × ${liczba(c.h ?? Number.NaN, 'wymiar')}` },
};
const WSPOLNE: readonly Kolumna[] = [
  { nazwa: 'Beton, MPa', cechy: ['fc'], tekst: (c) => zapis(c.fc, 0) },
  { nazwa: 'Pręty, %', cechy: ['ro'], tekst: (c) => zapis(c.ro ?? Number.NaN, 2) },
  { nazwa: 'Strzemiona, %', cechy: ['row'], tekst: (c) => (c.row === 0 ? 'brak' : zapis(c.row, 2)) },
];
const SMUKLOSC: Kolumna = { nazwa: 'a/d', cechy: ['ad'], tekst: (c) => zapis(c.ad ?? Number.NaN, 1) };

/** Przy samym skręcaniu nie ma siły poprzecznej, a źródła podają tylko całą wysokość. */
const kolumny = (sposob: Sposob): Kolumna[] => (sposob === 'skrecanie' ? [KOLUMNY.zH, ...WSPOLNE] : [KOLUMNY.zD, ...WSPOLNE, SMUKLOSC]);

function Zestawienie({ sposob, twoja, belki, dane, odstaje }: { sposob: Sposob; twoja: Cechy; belki: readonly BelkaZbadana[]; dane: Dane; odstaje: Cecha | null }) {
  const kol = kolumny(sposob);
  const komorki = (c: Cechy) => kol.map((k) => (
    <td key={k.nazwa} data-nazwa={k.nazwa} data-odstaje={(odstaje !== null && k.cechy.includes(odstaje)) || undefined}>{k.tekst(c)}</td>
  ));
  return (
    <table className={css.zestawienie}>
      <thead><tr><th scope="col">Belka</th>{kol.map((k) => <th key={k.nazwa} scope="col">{k.nazwa}</th>)}<th scope="col">Różnica</th><td /></tr></thead>
      <tbody>
        <tr className={css.twoja}><th scope="row">Twoja</th>{komorki(twoja)}<td /><td /></tr>
        {belki.map((b) => {
          const nazwa = podpis(b, dane.zbiory);
          const { belka } = b;
          return (
            <tr key={b.id}>
              <th scope="row">{nazwa}</th>{komorki(b.cechy)}
              <td data-nazwa="Różnica">{roznicaBadania(b.model / b.zmierzone - 1)}</td>
              <td>{belka ? <Przycisk znak={FolderOpen} onClick={() => void otworzBelke(wymagane(projektBelki(belka, nazwa), 'projekt belki'))}>Otwórz</Przycisk> : null}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

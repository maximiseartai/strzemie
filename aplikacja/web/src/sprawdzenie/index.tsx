/** Dowód, że program liczy dobrze: jedno zdanie i porównanie z innymi programami, a po kliknięciu książki, laboratoria i to, gdzie się mylimy. */
import { useMemo, useState } from 'react';
import { BookOpen, Bug, Copy, Cpu } from 'lucide-react';
import { odmiana } from '../dane/opisy.ts';
import { zapis } from '../format.ts';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useAnaliza } from '../stan/analiza.ts';
import { DANE } from './dane.ts';
import { Laboratoria } from './Laboratoria.tsx';
import { Podobne } from './Podobne.tsx';
import { podobneBelki } from './podobne.ts';
import { ZnaneBledy } from './ZnaneBledy.tsx';
import { ZrodloDowodu } from './Zrodlo.tsx';
import { KRESKA } from '../ui/index.tsx';
import { ZnakProby, type Znak } from '../ui/znaki.tsx';
import css from './sprawdzenie.module.css';

const { glowne, ksiazki, programy, laboratoria, pomylki, znaneBledy, projekty } = DANE;

const ile = (n: number, jeden: string, kilka: string, wiele: string) => `${zapis(n, 0)} ${odmiana(n, jeden, kilka, wiele)}`;

type Czesc = 'programy' | 'ksiazki' | 'laboratoria' | 'podobne' | 'bledy';

/** W najgorszym temacie średnia różnica jest mniejsza niż tyle, w procentach z jednym miejscem. */
const srednioPonizej = zapis(Math.ceil(Math.max(...programy.tematy.map((t) => t.srednia)) * 1000) / 10, 1);

/** Czy program dobrze liczy i kiedy pęknie prawdziwa belka to dwa różne pytania. Drugiego nie zna dokładnie nikt, więc jego procenty nie mogą stać przy pierwszym. */
const PYTANIA: readonly { pytanie: string | null; czesci: readonly Czesc[] }[] = [
  { pytanie: 'Czy dobrze liczy', czesci: ['programy', 'ksiazki'] },
  { pytanie: 'Kiedy pęknie prawdziwa belka', czesci: ['laboratoria', 'podobne'] },
  { pytanie: null, czesci: ['bledy'] },
];

export default function Sprawdzenie() {
  const [czesc, wybierz] = useState<Czesc>('programy');
  const wynik = useAnaliza();
  const podobne = useMemo(() => (wynik.ok ? podobneBelki(wynik.model, wynik.analiza, laboratoria.belki) : null), [wynik]);
  const opis: Record<Czesc, { nazwa: string; ile: string; znak: Znak; tytul: string }> = {
    programy: { nazwa: 'Inne programy', ile: ile(programy.liczba, 'belka', 'belki', 'belek'), znak: Cpu, tytul: 'Te same belki policzone w innych programach' },
    ksiazki: { nazwa: 'Książki', ile: ile(ksiazki.liczba, 'przykład', 'przykłady', 'przykładów'), znak: BookOpen, tytul: 'Te same przykłady policzone w książkach' },
    laboratoria: { nazwa: 'Laboratoria', ile: ile(laboratoria.belki.length, 'belka', 'belki', 'belek'), znak: ZnakProby, tytul: 'Kiedy pęknie prawdziwa belka' },
    podobne: { nazwa: 'Podobne do twojej', ile: podobne?.stan === 'sa' ? ile(podobne.podobne.length, 'belka', 'belki', 'belek') : 'brak', znak: Copy, tytul: 'Zbadane belki podobne do twojej' },
    bledy: { nazwa: 'Znane błędy', ile: ile(znaneBledy.filter((b) => b.naprawiony === null).length, 'otwarty', 'otwarte', 'otwartych'), znak: Bug, tytul: 'Znane błędy' },
  };
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div>
        <h1 className={css.zdanie}>{`Program liczy dobrze. Od\u00a0innych różni się średnio o\u00a0mniej niż ${srednioPonizej}%.`}</h1>
        <nav className={css.czesci} aria-label="Dowody">
          {PYTANIA.map(({ pytanie, czesci }) => (
            <div key={czesci[0]} role="group" aria-label={pytanie ?? undefined}>
              {pytanie ? <p>{pytanie}</p> : null}
              {czesci.map((id) => {
                const { nazwa, ile: wartosc, znak: ZnakCzesci } = opis[id];
                return <button key={id} type="button" aria-current={id === czesc || undefined} onClick={() => wybierz(id)}><ZnakCzesci strokeWidth={KRESKA} /><span>{nazwa}</span><span>{wartosc}</span></button>;
              })}
            </div>
          ))}
        </nav>
      </div>
    )}
    >
      <section key={czesc} className={css.dowod} aria-label={opis[czesc].nazwa}>
        <h2>{opis[czesc].tytul}</h2>
        {czesc === 'programy' ? <ZrodloDowodu dane={programy} projekty={projekty} pominiete="Pominięte miejsca" /> : null}
        {czesc === 'ksiazki' ? <ZrodloDowodu dane={ksiazki} projekty={projekty} pominiete="Pominięte wielkości" /> : null}
        {czesc === 'laboratoria' ? <Laboratoria dane={laboratoria} blad={glowne.blad} /> : null}
        {czesc === 'podobne' ? <Podobne wynik={podobne} dane={laboratoria} /> : null}
        {czesc === 'bledy' ? <ZnaneBledy pomylki={pomylki} bledy={znaneBledy} /> : null}
      </section>
    </ZPaskami>
  );
}

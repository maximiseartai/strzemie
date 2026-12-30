/** Pręty na budowę: ile stali, rysunek z wyciągniętymi prętami i wykaz. */
import { useMemo, useState } from 'react';
import { rysunekDxf, wykazStali, type Projekt, type Wykaz, type WynikAnalizy } from '@strzemie/silnik';
import { Download, Pencil, Plus, Printer } from 'lucide-react';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { poprawBlad } from '../dane/cel.ts';
import { zapis } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworzGrupe, useWidok } from '../stan/widok.ts';
import { Dodaj, Przycisk, Przyciski } from '../ui/index.tsx';
import css from './prety.module.css';
import { PrzekrojPretow, Widok } from './Rysunek.tsx';
import { Tabela } from './Tabela.tsx';
import { roznePrzekroje, skalaPrzekroju, ulozWidok } from './uklad.ts';
import Wydruk from './Wydruk.tsx';

const dodajPrety = () => {
  useWidok.setState({ strona: 'belka', widok: '3d' });
  otworzGrupe('zbrojenie');
};

export default function Prety() {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  const wykaz = useMemo(() => (wynik.ok ? wykazStali(projekt, wynik) : null), [projekt, wynik]);
  if (wynik.ok && wykaz && wykaz.pozycje.length > 0) return <Rysunek projekt={projekt} wynik={wynik} wykaz={wykaz} />;
  const bledy = wynik.ok ? [] : wynik.uwagi.filter((u) => u.poziom === 'blad');
  const [blad] = bledy;
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        <h1 className={css.zdanie} data-zle={!wynik.ok || undefined}>{wynik.ok ? 'Ta belka nie ma prętów' : 'Nie da się policzyć'}</h1>
        {bledy.map((u) => <p key={u.tresc}><Tekst>{u.tresc}</Tekst></p>)}
        <Przyciski>
          {wynik.ok || !blad ? <Przycisk znak={Plus} wariant="glowny" onClick={dodajPrety}><Dodaj />Pręty</Przycisk> : <Przycisk znak={Pencil} wariant="glowny" onClick={() => poprawBlad(blad)}>Popraw</Przycisk>}
        </Przyciski>
      </div>
    )}
    >
      {null}
    </ZPaskami>
  );
}

function Rysunek({ projekt, wynik, wykaz }: { projekt: Projekt; wynik: Extract<WynikAnalizy, { ok: true }>; wykaz: Wykaz }) {
  const [nr, onWskaz] = useState<number | null>(null);
  const [druk, ustawDruk] = useState(false);
  const [ref, szerokosc] = useSzerokosc(900);
  const przekroje = useMemo(() => roznePrzekroje(wynik.model), [wynik]);
  const wskazywanie = { nr, onWskaz };
  const jednaStal = new Set(wykaz.sumy.map((s) => s.gatunek)).size === 1;
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        <h1 className={css.zdanie}>{zapis(wykaz.masa, 0)} kg stali</h1>
        <Przyciski>
          <Przycisk znak={Printer} wariant="glowny" onClick={() => ustawDruk(true)}>Drukuj rysunek</Przycisk>
          <Przycisk znak={Download} onClick={() => pobierzPlik(rysunekDxf(projekt, wynik), 'application/dxf', nazwaPliku(projekt.nazwa, 'dxf'))}>Pobierz DXF</Przycisk>
        </Przyciski>
        <dl className={css.sumy}>
          {wykaz.sumy.map((s) => <div key={`${s.gatunek}/${s.srednica}`}><dt>⌀{s.srednica}{jednaStal ? '' : ` ${s.gatunek}`}</dt><dd>{zapis(s.masa, 1)} kg</dd></div>)}
        </dl>
        {wykaz.uwagi.map((u) => <p key={u}><Tekst>{u}</Tekst></p>)}
      </div>
    )}
    >
      <div className={css.arkusz}>
        <div ref={ref}>
          <Widok model={wynik.model} wykaz={wykaz} u={ulozWidok(wynik.model, wykaz, { szerokosc })} przekroje={przekroje} wskazywanie={wskazywanie} />
        </div>
        <div className={css.dol} data-wiele={przekroje.length > 2 || undefined}>
          <div className={css.przekroje}>
            {przekroje.map((p) => <PrzekrojPretow key={p.nazwa} model={wynik.model} wykaz={wykaz} przekroj={p} skala={skalaPrzekroju(wynik.model, Math.min(szerokosc - 112, 320), 136)} wskazywanie={wskazywanie} />)}
          </div>
          <Tabela wykaz={wykaz} wskazywanie={wskazywanie} />
        </div>
      </div>
      {druk ? <Wydruk wynik={wynik} wykaz={wykaz} przekroje={przekroje} onZamknij={() => ustawDruk(false)} /> : null}
    </ZPaskami>
  );
}

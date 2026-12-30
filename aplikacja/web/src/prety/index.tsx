/** Pręty na budowę: ile stali, rysunek z wyciągniętymi prętami i wykaz. */
import { useMemo, useState } from 'react';
import { rysunekDxf, wykazStali, type WynikAnalizy } from '@strzemie/silnik';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { zapis } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import css from './prety.module.css';
import { PrzekrojPretow, Widok } from './Rysunek.tsx';
import { Tabela } from './Tabela.tsx';
import { roznePrzekroje, skalaPrzekroju, ulozWidok } from './uklad.ts';
import Wydruk from './Wydruk.tsx';

const doBelki = () => useWidok.setState({ strona: 'belka' });

export default function Prety() {
  const wynik = useAnaliza();
  if (wynik.ok) return <Rysunek wynik={wynik} />;
  return (
    <div className={css.strona}>
      <div className={css.kolumna}>
        <h1 className={css.zdanie} data-zle>Najpierw popraw belkę</h1>
        {wynik.uwagi.filter((u) => u.poziom === 'blad').map((u) => <p key={u.tresc}><Tekst>{u.tresc}</Tekst></p>)}
        <div className={css.akcje}><Przycisk wariant="glowny" onClick={doBelki}>Wróć do belki</Przycisk></div>
      </div>
    </div>
  );
}

function Rysunek({ wynik }: { wynik: Extract<WynikAnalizy, { ok: true }> }) {
  const projekt = useProjekt((s) => s.projekt);
  const [nr, onWskaz] = useState<number | null>(null);
  const [druk, ustawDruk] = useState(false);
  const [ref, szerokosc] = useSzerokosc(900);
  const wykaz = useMemo(() => wykazStali(projekt, wynik), [projekt, wynik]);
  const przekroje = useMemo(() => roznePrzekroje(wynik.model), [wynik]);
  const wskazywanie = { nr, onWskaz };
  if (wykaz.pozycje.length === 0) {
    return (
      <div className={css.strona}>
        <div className={css.kolumna}>
          <h1 className={css.zdanie}>Ta belka nie ma prętów</h1>
          <div className={css.akcje}><Przycisk wariant="glowny" onClick={doBelki}>Wróć do belki</Przycisk></div>
        </div>
      </div>
    );
  }
  const jednaStal = new Set(wykaz.sumy.map((s) => s.gatunek)).size === 1;
  return (
    <div className={css.strona}>
      <div className={css.kolumna}>
        <h1 className={css.zdanie}>{zapis(wykaz.masa, 0)} kg stali</h1>
        <div className={css.akcje}>
          <Przycisk wariant="glowny" onClick={() => ustawDruk(true)}>Drukuj</Przycisk>
          <Przycisk onClick={() => pobierzPlik(rysunekDxf(projekt, wynik), 'application/dxf', nazwaPliku(projekt.nazwa, 'dxf'))}>Pobierz DXF</Przycisk>
        </div>
        <dl className={css.sumy}>
          {wykaz.sumy.map((s) => <div key={`${s.gatunek}/${s.srednica}`}><dt>⌀{s.srednica}{jednaStal ? '' : ` ${s.gatunek}`}</dt><dd>{zapis(s.masa, 1)} kg</dd></div>)}
        </dl>
        {wykaz.uwagi.map((u) => <p key={u}><Tekst>{u}</Tekst></p>)}
        <div className={css.powrot}><Przycisk onClick={doBelki}>Wróć do belki</Przycisk></div>
      </div>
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
    </div>
  );
}

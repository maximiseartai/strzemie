/** Podgląd kartek z rysunkiem i wykazem. Rysunek jest w skali, więc można mierzyć go linijką. */
import { useMemo, useState } from 'react';
import { rozrysujPrety, type Rozrysowanie, type SlupyPodpor, type Wykaz, type WynikAnalizy } from '@strzemie/silnik';
import { Zaznacznik } from '../dane/pola.tsx';
import { Segmenty, Wybor } from '../ui/index.tsx';
import { MM, zlozArkusze, type Arkusze, type Czesc, type Format, type Rysunek } from './arkusz.ts';
import { Kreski } from './Kreski.tsx';
import { Obwiednia } from './Obwiednia.tsx';
import { FORMATY, Kartki, OknoKartek, PodgladKartek, type TrescKartki } from './OknoKartek.tsx';
import { PrzekrojPretow, Widok } from './Rysunek.tsx';
import { TabelaNaKartce } from './Tabela.tsx';
import type { Przekroj } from './uklad.ts';
import css from './wydruk.module.css';

type Ok = Extract<WynikAnalizy, { ok: true }>;

interface Belka {
  readonly wynik: Ok;
  readonly wykaz: Wykaz;
  readonly przekroje: readonly Przekroj[];
  readonly slupy: SlupyPodpor | undefined;
}

type Props = Belka & { readonly onZamknij: () => void };

export interface UlozonaBelka {
  readonly arkusze: Arkusze;
  readonly kartki: readonly TrescKartki[];
}

interface WyborKartek {
  readonly format: Format;
  readonly skala?: number | null;
  readonly obwiednia?: boolean;
}

export function kartkiBelki({ wynik, wykaz, przekroje, slupy }: Belka, { format, skala = null, obwiednia = true }: WyborKartek): UlozonaBelka {
  const r = rozrysujPrety(wynik.model, wynik.analiza);
  const arkusze = zlozArkusze(wynik.model, wykaz, przekroje, format, { skala, zObwiednia: obwiednia && r !== null });
  const { nazwa, materialy: m, zbrojenie } = wynik.model.projekt;
  const wspolne = { nazwa, opis: `Beton ${m.beton}, pręty ${m.stalPodluzna}, strzemiona ${m.stalStrzemion}, otulina ${zbrojenie.otulina} mm`, skale: `Belka 1:${arkusze.skalaWidoku}, przekroje 1:${arkusze.skalaPrzekrojow}` };

  return { arkusze, kartki: arkusze.kartki.map((czesci) => ({ ...wspolne, tresc: czesci.map((c, k) => <CzescKartki key={k} c={c} arkusze={arkusze} wynik={wynik} r={r} wykaz={wykaz} przekroje={przekroje} slupy={slupy} />) })) };
}

export default function Wydruk({ onZamknij, ...props }: Props) {
  return <OknoKartek onZamknij={onZamknij}><Zawartosc {...props} /></OknoKartek>;
}

function Zawartosc({ wynik, wykaz, przekroje, slupy }: Belka) {
  const [format, ustawFormat] = useState<Format>('A4');
  const [skala, ustawSkale] = useState<number | null>(null);
  const [obwiednia, ustawObwiednie] = useState(true);
  const maObwiednie = useMemo(() => rozrysujPrety(wynik.model, wynik.analiza) !== null, [wynik]);
  const { arkusze, kartki } = useMemo(() => kartkiBelki({ wynik, wykaz, przekroje, slupy }, { format, skala, obwiednia }), [wynik, wykaz, przekroje, slupy, format, skala, obwiednia]);

  return (
    <PodgladKartek
      tytul="Rozrysowanie prętów" nazwa={wynik.model.projekt.nazwa} format={format}
      narzedzia={(
        <>
          {maObwiednie ? <Zaznacznik nazwa="Obwiednia" wartosc={arkusze.widok.obwiednia !== null} onZmiana={ustawObwiednie} /> : null}
          <div className={css.skala}><Wybor nazwa="Skala" wartosc={String(arkusze.skalaWidoku)} opcje={arkusze.skale.map((s) => ({ wartosc: String(s), etykieta: `1:${s}` }))} onZmiana={(s) => ustawSkale(Number(s))} /></div>
          <div className={css.formaty}><Segmenty nazwa="Kartka" wartosc={format} opcje={FORMATY} onZmiana={ustawFormat} /></div>
        </>
      )}
    >
      <Kartki kartki={kartki} format={format} />
    </PodgladKartek>
  );
}

function CzescKartki({ c, arkusze: { widok, skalaPrzekrojow }, wynik: { model, analiza }, r, wykaz, przekroje, slupy }: {
  c: Czesc; arkusze: Arkusze; wynik: Ok; r: Rozrysowanie | null; wykaz: Wykaz; przekroje: readonly Przekroj[]; slupy: SlupyPodpor | undefined;
}) {
  const rysunki = (lista: readonly Rysunek[]) => lista.map((q) => (q.rodzaj === 'przekroj'
    ? <PrzekrojPretow key={q.przekroj.nazwa} model={model} wykaz={wykaz} przekroj={q.przekroj} skala={MM / skalaPrzekrojow} />
    : <Kreski key={q.pozycja.nr} elementy={q.elementy} skala={MM / skalaPrzekrojow} opis={`Kształt pozycji ${q.pozycja.nr}`} />));

  switch (c.rodzaj) {
    case 'widok': return (
      <Widok model={model} wykaz={wykaz} u={widok} przekroje={przekroje} slupy={slupy}>
        {r && widok.obwiednia ? <Obwiednia analiza={analiza} r={r} x={widok.x} szerokosc={widok.szerokosc} pas={widok.obwiednia} wskazana={null} ciagniety={null} /> : null}
      </Widok>
    );
    case 'przekroje': return <div className={css.rzad}>{rysunki(c.rzad)}</div>;
    case 'wykaz': return <div className={css.rzad}>{rysunki(c.obok)}<TabelaNaKartce wykaz={wykaz} od={c.od} do={c.do} zSumami={c.zSumami} /></div>;
    default: return c satisfies never;
  }
}

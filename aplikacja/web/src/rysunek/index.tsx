import { useMemo, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { arkuszDxf, type RysunekZbrojenia } from '@strzemie/silnik';
import { Download, X } from 'lucide-react';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { Liczba } from '../dane/pola.tsx';
import type { Format } from '../prety/arkusz.ts';
import { Kreski } from '../prety/Kreski.tsx';
import { FORMATY, Kartki, OknoKartek, PodgladKartek, type TrescKartki } from '../prety/OknoKartek.tsx';
import { TabelaNaKartce } from '../prety/Tabela.tsx';
import wydruk from '../prety/wydruk.module.css';
import { Przycisk, Pusto, Segmenty, Wybor } from '../ui/index.tsx';
import { zlozArkusz, type Arkusz, type Klocek } from './arkusz.ts';
import { useOpcjeSlupa } from './opcje.ts';
import css from './rysunek.module.css';
import { useZrodlo, type Zrodlo } from './zrodla.ts';

const TYTUL = 'Rysunek zbrojenia';

function TrescKlocka({ klocek, rysunek }: { klocek: Klocek; rysunek: RysunekZbrojenia }) {
  switch (klocek.rodzaj) {
    case 'czesc': return <Kreski elementy={klocek.czesc.elementy} skala={klocek.skala} opis={klocek.czesc.nazwa} />;
    case 'wykaz': return (
      <div className={css.wykaz} style={{ width: klocek.szerokosc }}>
        <TabelaNaKartce wykaz={rysunek.spis} od={klocek.od} do={klocek.do} zSumami={klocek.zSumami} />
        {klocek.uwagi.length > 0 ? <ul className={css.uwagi}>{klocek.uwagi.map((u) => <li key={u}>{u}</li>)}</ul> : null}
      </div>
    );
    default: return klocek satisfies never;
  }
}

const GORA = [{ wartosc: 'koniec', etykieta: 'Kończą się' }, { wartosc: 'wyzej', etykieta: 'Idą wyżej' }] as const;

export function OpcjePretow({ zRyglem }: { zRyglem: boolean }) {
  const { wyzej, rygiel } = useOpcjeSlupa();

  return (
    <>
      <div className={css.opcja}><span aria-hidden>Pręty u góry</span><div className={wydruk.formaty}><Segmenty nazwa="Pręty u góry" wartosc={wyzej ? 'wyzej' : 'koniec'} opcje={GORA} onZmiana={(v) => useOpcjeSlupa.setState({ wyzej: v === 'wyzej' })} /></div></div>
      {zRyglem ? <div className={css.opcja}><span aria-hidden>Rygiel na słupie</span><Liczba nazwa="Wysokość rygla na słupie" jednostka="mm" wartosc={rygiel ?? 0} miejsca={0} krok={50} min={0} max={2000} onKoniec={() => undefined} onZmiana={(v) => useOpcjeSlupa.setState({ rygiel: v > 0 ? v : null })} /></div> : null}
    </>
  );
}

interface UlozonyRysunek {
  readonly arkusz: Arkusz;
  readonly kartki: readonly TrescKartki[];
}

export function kartkiRysunku(rysunek: RysunekZbrojenia, format: Format, skala: number | null = null): UlozonyRysunek {
  const arkusz = zlozArkusz(rysunek, format, skala);
  const { widok, przekroj } = arkusz.skala;
  const saPrzekroje = arkusz.kartki.flat().some(({ klocek }) => klocek.rodzaj === 'czesc' && klocek.czesc.rodzaj === 'przekroj');
  const wspolne = { nazwa: rysunek.nazwa, opis: rysunek.materialy, skale: saPrzekroje ? `Widok 1:${widok}, przekroje 1:${przekroj}` : `1:${widok}` };

  return {
    arkusz,
    kartki: arkusz.kartki.map((rzeczy) => ({ ...wspolne, tresc: <div className={css.arkusz}>{rzeczy.map(({ klocek, x, y }, k) => <div key={k} className={css.klocek} style={{ left: x, top: y }}><TrescKlocka klocek={klocek} rysunek={rysunek} /></div>)}</div> })),
  };
}

function Arkusze({ rysunek, opcje }: Extract<Zrodlo, { rysunek: RysunekZbrojenia }>) {
  const [format, ustawFormat] = useState<Format>('A4');
  const [skala, ustawSkale] = useState<number | null>(null);
  const { arkusz, kartki } = useMemo(() => kartkiRysunku(rysunek, format, skala), [rysunek, format, skala]);

  return (
    <PodgladKartek
      tytul={TYTUL} nazwa={rysunek.nazwa} format={format}
      narzedzia={(
        <>
          {opcje ? <OpcjePretow zRyglem={opcje === 'pretyIRygiel'} /> : null}
          <div className={wydruk.skala}><Wybor nazwa="Skala" wartosc={String(arkusz.skala.widok)} opcje={arkusz.skale.map((s) => ({ wartosc: String(s), etykieta: `1:${s}` }))} onZmiana={(s) => ustawSkale(Number(s))} /></div>
          <div className={wydruk.formaty}><Segmenty nazwa="Kartka" wartosc={format} opcje={FORMATY} onZmiana={ustawFormat} /></div>
          <Przycisk znak={Download} aria-label="DXF, pobierz plik" onClick={() => pobierzPlik(arkuszDxf(rysunek), 'application/dxf', nazwaPliku(`${rysunek.nazwa} zbrojenie`, 'dxf'))}>DXF</Przycisk>
        </>
      )}
    >
      <Kartki kartki={kartki} format={format} />
    </PodgladKartek>
  );
}

function Tresc() {
  const zrodlo = useZrodlo();

  return 'rysunek' in zrodlo ? <Arkusze {...zrodlo} /> : (
    <>
      <header className={wydruk.pasek}><Dialog.Title className={wydruk.tytul}>{TYTUL}</Dialog.Title><Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} /></header>
      <div className={css.brak}><Pusto>{zrodlo.powod}</Pusto></div>
    </>
  );
}

export default function OknoRysunku({ onZamknij }: { onZamknij: () => void }) {
  return <OknoKartek onZamknij={onZamknij}><Tresc /></OknoKartek>;
}

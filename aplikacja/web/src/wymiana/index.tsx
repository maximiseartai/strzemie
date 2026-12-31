import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { Uwaga } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { liczbyDoPorownania, type DoDopisania, type JezykRobota } from '@strzemie/wymiana';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import cssDanych from '../dane/dane.module.css';
import { TrescUwagi } from '../dane/pola.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import cssRoznicy from '../roznica/roznica.module.css';
import { useUklad } from '../stan/uklad.ts';
import { Przycisk, Przyciski, Pusto, Segmenty } from '../ui/index.tsx';
import { GDY_SIE_ROZNI, KROKI_SAF, krokiRobota, MENU_ROBOTA, trzyLiczby, type Dokad, type LiczbaDoPorownania } from './kroki.ts';
import { doRobota, doSaf, XLSX, type DoSaf, type WynikZapisu } from './zapis.ts';
import css from './wymiana.module.css';

const DOKAD = [{ wartosc: 'robot', etykieta: 'Robot' }, { wartosc: 'saf', etykieta: 'RFEM, SCIA i inne' }] as const satisfies readonly { wartosc: Dokad; etykieta: string }[];

const JEZYKI = [{ wartosc: 'pl', etykieta: 'Po polsku' }, { wartosc: 'en', etykieta: 'Po angielsku' }] as const satisfies readonly { wartosc: JezykRobota; etykieta: string }[];

function Uwagi({ lista }: { lista: readonly Uwaga[] }) {
  return lista.length === 0 ? null : <ul className={cssDanych.uwagi} aria-label="Czego plik nie przenosi">{lista.map((u) => <TrescUwagi key={u.tresc} u={u} />)}</ul>;
}

const NAZWA_WPISU = { temperatura: 'Temperatura', osiadanie: 'Osiadanie podpory' } as const satisfies Record<DoDopisania['co'], string>;

function DoDopisaniaWRobocie({ lista, jezyk }: { lista: readonly DoDopisania[]; jezyk: JezykRobota }) {
  if (lista.length === 0) return null;
  const { obciazenia, edycjaTekstowa } = MENU_ROBOTA[jezyk];

  return (
    <section>
      <h2>Dopisz w Robocie</h2>
      <p>Tego plik nie przenosi. Najpierw porównaj trzy liczby, potem otwórz tabelę „{obciazenia}”, zakładkę „{edycjaTekstowa}”, i dodaj te wiersze.</p>
      <table className={css.tabela}>
        <thead><tr><th scope="col">Co</th><th scope="col">Przypadek</th><th scope="col">Lista</th><th scope="col">Wartości</th><th scope="col">Jednostka</th></tr></thead>
        <tbody>{lista.map((w) => <tr key={`${w.przypadek} ${w.co} ${w.lista} ${w.wartosci}`}><th scope="row">{NAZWA_WPISU[w.co]}</th><td>{w.przypadek}</td><td>{w.lista}</td><td className={css.wpis}>{w.wartosci}</td><td>{w.jednostka}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

function Kartka({ program, kroki, liczby }: { program: string; kroki: readonly string[]; liczby: readonly LiczbaDoPorownania[] }) {
  return (
    <section>
      <h2>Sprawdź, czy {program} liczy to samo</h2>
      <ol>{kroki.map((k) => <li key={k}>{k}</li>)}</ol>
      {liczby.length > 0 ? (
        <table className={css.tabela}>
          <thead><tr><th scope="col">Liczba</th><th scope="col">Gdzie</th><th scope="col">U nas</th></tr></thead>
          <tbody>{liczby.map((q) => <tr key={q.nazwa}><th scope="row">{q.nazwa}</th><td>{q.gdzie}</td><td className={css.wartosc}>{q.wartosc}</td></tr>)}</tbody>
        </table>
      ) : null}
      <p>{GDY_SIE_ROZNI}</p>
    </section>
  );
}

function useSaf(u: Uklad, potrzebny: boolean): WynikZapisu<DoSaf> | null {
  const [gotowy, ustaw] = useState<{ dla: Uklad; wynik: WynikZapisu<DoSaf> } | null>(null);

  useEffect(() => {
    if (!potrzebny) return;
    let aktualny = true;

    void doSaf(u).then((wynik) => { if (aktualny) ustaw({ dla: u, wynik }); });

    return () => { aktualny = false; };
  }, [u, potrzebny]);

  return gotowy?.dla === u ? gotowy.wynik : null;
}

function Zabierz({ u }: { u: Uklad }) {
  const [dokad, ustawDokad] = useState<Dokad>('robot');
  const [jezyk, ustawJezyk] = useState<JezykRobota>('pl');
  const str = useMemo(() => doRobota(u, jezyk), [u, jezyk]);
  const wszystkie = useMemo(() => liczbyDoPorownania(u), [u]);

  const robot = dokad === 'robot';
  const saf = useSaf(u, !robot);
  const zapis = robot ? str : saf;

  return (
    <ZPaskami
      strona srodek="dokument"
      kolumna={(
        <section className={cssRoznicy.odpowiedz} aria-label="Dokąd zabrać">
          <h1 className={cssRoznicy.zdanie}>{zapis && !zapis.ok ? 'Tej konstrukcji nie zapiszę' : 'Zabierz konstrukcję do innego programu'}</h1>
          <div className={css.wybor}><Segmenty nazwa="Dokąd" wartosc={dokad} opcje={DOKAD} onZmiana={ustawDokad} /></div>
          {robot ? <div className={css.wybor}><Segmenty nazwa="Język Robota" wartosc={jezyk} opcje={JEZYKI} onZmiana={ustawJezyk} /></div> : null}
          <p>{robot ? 'Robot czyta plik .str tylko w swoim języku.' : 'SAF to plik Excela, który czytają RFEM, SCIA, AxisVM i SOFiSTiK. Robot go nie czyta.'}</p>
          <Przyciski>
            {robot ? <Przycisk znak={Download} wariant="glowny" disabled={!str.ok} onClick={() => { if (str.ok) pobierzPlik(str.wartosc.bajty, 'text/plain', nazwaPliku(u.nazwa, 'str')); }}>Zapisz plik .str</Przycisk>
              : <Przycisk znak={Download} wariant="glowny" disabled={!saf?.ok} onClick={() => { if (saf?.ok) pobierzPlik(saf.wartosc.bajty, XLSX, nazwaPliku(`${u.nazwa} SAF`, 'xlsx')); }}>Zapisz plik SAF</Przycisk>}
          </Przyciski>
          <Uwagi lista={zapis ? (zapis.ok ? zapis.wartosc.uwagi : zapis.uwagi) : []} />
        </section>
      )}
    >
      <div className={css.kartka}>
        {robot ? (str.ok ? <><Kartka program="Robot" kroki={krokiRobota(u, jezyk, str.wartosc)} liczby={str.wartosc.liczby ? trzyLiczby(str.wartosc.liczby, str.wartosc) : []} /><DoDopisaniaWRobocie lista={str.wartosc.recznie} jezyk={jezyk} /></> : null)
          : <Kartka program="drugi program" kroki={KROKI_SAF} liczby={wszystkie ? trzyLiczby(wszystkie, null) : []} />}
      </div>
    </ZPaskami>
  );
}

export default function Wymiana() {
  const u = useUklad((s) => s.uklad);

  return u && u.prety.length > 0 ? <Zabierz u={u} /> : <ZPaskami strona srodek="dokument" kolumna={null}><Pusto>Najpierw otwórz albo narysuj konstrukcję z prętów.</Pusto></ZPaskami>;
}

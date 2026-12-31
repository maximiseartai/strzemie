import { useMemo, type ReactNode } from 'react';
import { Link2 } from 'lucide-react';
import { najwiekszeUgiecie, odPrzyczyn, rownanieClebscha, zRownania, type RownanieClebscha } from '@strzemie/metody';
import type { Rachunek } from '@strzemie/uklady';
import { Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { Arkusz, type Policzona, type PropsMetody } from './Arkusz.tsx';
import { KrokiUgiecia } from './KrokiUgiecia.tsx';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { Plotno } from './Plotno.tsx';
import { Przesuwka, type MiejsceNaPrecie } from './Przesuwka.tsx';
import { dobierzPowiekszenie, Nazwy, Obciazenia, Odksztalcona, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, Wymiary } from './rysunek/index.ts';
import { otworzZadanie, ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

const NAJDALEJ_PX = 46;

const ZNAM = [{ wartosc: 'obciazenie', etykieta: 'Znam obciążenie' }, { wartosc: 'linia', etykieta: 'Znam linię ugięcia' }] as const;

export function CoZnam() {
  const znam = usePrzemieszczenia((s) => s.ugiecie.znam);

  return <Segmenty nazwa="Co jest dane" wartosc={znam} opcje={ZNAM} onZmiana={(wybrane) => ustaw((s) => ({ ugiecie: { ...s.ugiecie, znam: wybrane } }))} />;
}

const drogaPrzed = (wynik: Policzona, pret: string): number => wynik.model.prety.slice(0, wynik.model.numerPreta.get(pret)).reduce((suma, p) => suma + p.L, 0);

function miejsceNaBelce(wynik: Policzona, x: number): MiejsceNaPrecie {
  let zostalo = x;

  for (const p of wynik.model.prety) {
    if (zostalo <= p.L + 1e-9) return { pret: p.dane.id, x: Math.min(Math.round(zostalo * 1000) / 1000, p.L) };

    zostalo -= p.L;
  }

  return { pret: wynik.model.prety.at(-1)!.dane.id, x: wynik.model.prety.at(-1)!.L };
}

export function LiniaUgiecia({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const rachunek = useMemo(() => odPrzyczyn(wynik, podstawa.przyczyny), [wynik, podstawa.przyczyny]);
  const policzone = useMemo(() => rownanieClebscha(rachunek), [rachunek]);
  const wskazane = usePrzemieszczenia((s) => s.ugiecie.miejsce);
  const zWyborem = <>{gora}<CoZnam /></>;

  if (!policzone.ok) {
    const odmowa = (
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
        <h1 className={css.zdanie}>Jedno równanie tu nie wystarczy</h1>
        <p>{policzone.powod}</p>
        <Przyciski><Przycisk znak={Link2} wariant="glowny" onClick={() => otworzZadanie('belkaZWysiegnikiem')}>Pokaż na prostej belce</Przycisk></Przyciski>
      </div>
    );

    return <Arkusz podstawa={podstawa} uwagi={[]} gora={zWyborem} odpowiedz={odmowa} />;
  }

  const { rownanie } = policzone;
  const najdalsze = najwiekszeUgiecie(rownanie);
  const wybrane = wskazane && wynik.model.numerPreta.has(wskazane.pret) ? wskazane : null;
  const miejsce = wybrane ?? miejsceNaBelce(wynik, najdalsze.x);
  const x = wybrane ? drogaPrzed(wynik, wybrane.pret) + wybrane.x : najdalsze.x;

  return (
    <Arkusz podstawa={podstawa} uwagi={[]} gora={zWyborem} odpowiedz={<Odpowiedz rownanie={rownanie} najdalsze={najdalsze} x={x} />}>
      <RysunekUgiecia podstawa={podstawa} wynik={wynik} rachunek={rachunek} miejsce={miejsce} najwyzej={najwyzej} />
      <KrokiUgiecia rownanie={rownanie} wynik={wynik} x={x} />
    </Arkusz>
  );
}

function Odpowiedz({ rownanie, najdalsze, x }: { rownanie: RownanieClebscha; najdalsze: ReturnType<typeof najwiekszeUgiecie>; x: number }): ReactNode {
  const [ugiecie, obrot] = [(1000 * zRownania(rownanie, x, 2)) / rownanie.EI, (1000 * zRownania(rownanie, x, 1)) / rownanie.EI];

  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>Największe ugięcie <span className={css.liczba}>{W4(Math.abs(1000 * najdalsze.ugiecie))} mm</span></h1>
      <p>Belka {najdalsze.ugiecie < 0 ? 'unosi się' : 'ugina się'} tak {dana(Math.round(najdalsze.x * 1000) / 1000, 'm')} od lewego końca.</p>
      <p>W punkcie α, {dana(Math.round(x * 1000) / 1000, 'm')} od lewego końca, w = {W4(ugiecie)} mm, a φ = {W4(obrot)} mrad.</p>
    </div>
  );
}

function RysunekUgiecia({ podstawa: { uklad }, wynik, rachunek, miejsce, najwyzej }: { podstawa: Podstawa; wynik: Policzona; rachunek: Rachunek; miejsce: MiejsceNaPrecie; najwyzej: number }) {
  return (
    <Plotno uklad={uklad} margines={{ gora: 110, prawo: 60, dol: 128, lewo: 60 }} najwyzej={najwyzej} opis="Belka wygięta od obciążenia" poczatkowa={900} svg={{ className: css.glowny }}>
      {(rzut) => {
        const [x, y] = punktPreta(pretNaEkranie(uklad, wynik.model.numerPreta.get(miejsce.pret)!, rzut), miejsce.x);

        return (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien />
            <Podpory uklad={uklad} rzut={rzut} />
            <Odksztalcona wynik={rachunek.wynik} stan={rachunek.stan} rzut={rzut} powiekszenie={dobierzPowiekszenie(rachunek.wynik, rachunek.stan, rzut, NAJDALEJ_PX)} />
            <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} />
            <Przeguby uklad={uklad} rzut={rzut} />
            <Nazwy uklad={uklad} rzut={rzut} />
            <Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: 116, prawo: 70 }} zapis={dana} />
            <text className={css.nazwaWezla} pointerEvents="none" x={x} y={y + 84} textAnchor="middle">α</text>
            <Przesuwka nazwa="Punkt α" miejsce={miejsce} onZmiana={(nowe) => ustaw((s) => ({ ugiecie: { ...s.ugiecie, miejsce: nowe } }))} wynik={wynik} rzut={rzut} />
          </>
        );
      }}
    </Plotno>
  );
}

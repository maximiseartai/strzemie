import { useMemo, type ReactNode } from 'react';
import { Link2 } from 'lucide-react';
import { belkaNaLiterach, MIARY, najwiekszeUgiecie, naLiterach, naLiterachTex, odPrzyczyn, rownanieClebscha, ulamekZLiczby, wielokrotnoscTex, zRownania, type RownanieClebscha } from '@strzemie/metody';
import type { Rachunek } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { Arkusz, type Policzona, type PropsMetody } from './Arkusz.tsx';
import { KrokiLiter } from './KrokiLiter.tsx';
import { KrokiUgiecia } from './KrokiUgiecia.tsx';
import { krokFikcyjnej } from './KrokFikcyjnej.tsx';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { Plotno } from './Plotno.tsx';
import { Przesuwka, type MiejsceNaPrecie } from './Przesuwka.tsx';
import { dobierzPowiekszenie, Nazwy, Obciazenia, Odksztalcona, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, Wymiary } from './rysunek/index.ts';
import { otworzZadanie, ustaw, usePrzemieszczenia, useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJDALEJ_PX = 46;

const ZNAM = [{ wartosc: 'obciazenie', etykieta: 'Znam obciążenie' }, { wartosc: 'linia', etykieta: 'Znam linię ugięcia' }, { wartosc: 'momenty', etykieta: 'Znam wykres M' }] as const;

export function CoZnam() {
  const znam = usePrzemieszczenia((s) => s.ugiecie.znam);

  return <Wybor nazwa="Co jest dane" wartosc={znam} opcje={ZNAM} onZmiana={(wybrane) => ustaw((s) => ({ ugiecie: { ...s.ugiecie, znam: wybrane } }))} />;
}

const drogaPrzed = (wynik: Policzona, pret: string): number => wynik.model.prety.slice(0, wynik.model.numerPreta.get(pret)).reduce((suma, p) => suma + p.L, 0);

function miejsceNaBelce(wynik: Policzona, x: number): MiejsceNaPrecie {
  let zostalo = x;

  for (const p of wynik.model.prety) {
    if (zostalo <= p.L + 1e-9) return { pret: p.dane.id, x: Math.min(Math.round(zostalo * 1000) / 1000, p.L) };

    zostalo -= p.L;
  }

  return { pret: wymagane(wynik.model.prety.at(-1), 'pręt').dane.id, x: wymagane(wynik.model.prety.at(-1), 'pręt').L };
}

const ZAPISY = [{ wartosc: 'liczby', etykieta: 'Liczby' }, { wartosc: 'litery', etykieta: 'Litery' }] as const;

function WyborZapisu({ metrowWL }: { metrowWL: number }) {
  const zapis = usePrzemieszczenia((s) => s.ugiecie.zapis);

  return (
    <>
      <Segmenty nazwa="Zapis wyniku" wartosc={zapis} opcje={ZAPISY} onZmiana={(wybrany) => ustaw((s) => ({ ugiecie: { ...s.ugiecie, zapis: wybrany } }))} />
      {zapis === 'litery' ? <PoleLiczbowe etykieta="L to na rysunku" jednostka="m" krok={0.5} min={0.001} miejsca={3} wartosc={metrowWL} onZmiana={(v) => ustaw((s) => ({ ugiecie: { ...s.ugiecie, metrowWL: v } }))} /> : null}
    </>
  );
}

export function LiniaUgiecia({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const { zapis, metrowWL } = usePrzemieszczenia((s) => s.ugiecie);
  const najkrotszy = Math.min(...wynik.model.prety.map((p) => p.L));
  const wybraneL = metrowWL ?? najkrotszy;
  const zWyborem = { nadArkuszemUkladu: <>{gora.nadArkuszemUkladu}<CoZnam /><WyborZapisu metrowWL={wybraneL} /></> };

  return zapis === 'litery' ? <NaLiterach {...{ podstawa, wynik, najwyzej }} gora={zWyborem} metrowWL={wybraneL} /> : <NaLiczbach {...{ podstawa, wynik, najwyzej }} gora={zWyborem} />;
}

function Odmowa({ podstawa, gora, powod }: Pick<PropsMetody, 'podstawa' | 'gora'> & { powod: string }) {
  const odmowa = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>Jedno równanie tu nie wystarczy</h1>
      <p>{powod}</p>
      <Przyciski><Przycisk znak={Link2} wariant="glowny" onClick={() => otworzZadanie('belkaZWysiegnikiem')}>Pokaż na prostej belce</Przycisk></Przyciski>
    </div>
  );

  return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={odmowa} />;
}

function NaLiterach({ podstawa, wynik, gora, najwyzej, metrowWL }: PropsMetody & { metrowWL: number }) {
  const { przyczyny } = podstawa;
  const rachunek = useMemo(() => odPrzyczyn(wynik, przyczyny), [wynik, przyczyny]);
  const policzone = useMemo(() => belkaNaLiterach(rachunek, odPrzyczyn(wynik, przyczyny.filter((p) => p !== 'temperatura')), metrowWL), [rachunek, wynik, przyczyny, metrowWL]);
  const wskazane = usePrzemieszczenia((s) => s.ugiecie.miejsce);
  const { sztywnosc } = useSymbole();

  if (!policzone.ok) return <Odmowa podstawa={podstawa} gora={gora} powod={policzone.powod} />;

  const { belka } = policzone;
  const najdluzszy = wynik.model.prety.reduce((naj, p) => (p.L > naj.L + 1e-9 ? p : naj));
  const miejsce = wskazane && wynik.model.numerPreta.has(wskazane.pret) ? wskazane : { pret: najdluzszy.dane.id, x: Math.round(500 * najdluzszy.L) / 1000 };
  const x = ulamekZLiczby((drogaPrzed(wynik, miejsce.pret) + miejsce.x) / metrowWL);

  const odpowiedz = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}><Wzor tex={`w_\\alpha = ${naLiterachTex(naLiterach(belka, x, 2), MIARY.ugiecie, sztywnosc)}`} /></h1>
      <p><Wzor tex={`\\varphi_\\alpha = ${naLiterachTex(naLiterach(belka, x, 1), MIARY.obrot, sztywnosc)}`} /></p>
      <p>Punkt α stoi <Wzor tex={wielokrotnoscTex(x, 'L')} /> od lewego końca. Ułamki są dokładne, bez zaokrągleń.</p>
    </div>
  );

  return (
    <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={odpowiedz}>
      <RysunekUgiecia podstawa={podstawa} wynik={wynik} rachunek={rachunek} miejsce={miejsce} najwyzej={najwyzej} />
      <KrokiLiter belka={belka} wynik={wynik} x={x} />
    </Arkusz>
  );
}

function NaLiczbach({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const rachunek = useMemo(() => odPrzyczyn(wynik, podstawa.przyczyny), [wynik, podstawa.przyczyny]);
  const policzone = useMemo(() => rownanieClebscha(rachunek), [rachunek]);
  const wskazane = usePrzemieszczenia((s) => s.ugiecie.miejsce);
  const { sztywnosc } = useSymbole();
  const poprzeczna = usePrzemieszczenia((s) => s.oznaczenia.poprzeczna);

  if (!policzone.ok) return <Odmowa podstawa={podstawa} gora={gora} powod={policzone.powod} />;

  const { rownanie } = policzone;
  const najdalsze = najwiekszeUgiecie(rownanie);
  const wybrane = wskazane && wynik.model.numerPreta.has(wskazane.pret) ? wskazane : null;
  const miejsce = wybrane ?? miejsceNaBelce(wynik, najdalsze.x);
  const x = wybrane ? drogaPrzed(wynik, wybrane.pret) + wybrane.x : najdalsze.x;

  return (
    <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={<Odpowiedz rownanie={rownanie} najdalsze={najdalsze} x={x} />}>
      <RysunekUgiecia podstawa={podstawa} wynik={wynik} rachunek={rachunek} miejsce={miejsce} najwyzej={najwyzej} />
      <KrokiUgiecia rownanie={rownanie} wynik={wynik} x={x} innaDroga={krokFikcyjnej(podstawa, miejsce, sztywnosc, poprzeczna)} />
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
    <Plotno uklad={uklad} margines={{ gora: 110, prawo: 60, dol: 128, lewo: 60 }} najwyzej={najwyzej} opis="Belka wygięta od obciążenia" poczatkowa={900}>
      {(rzut) => {
        const [x, y] = punktPreta(pretNaEkranie(uklad, wymagane(wynik.model.numerPreta.get(miejsce.pret), 'numer pręta'), rzut), miejsce.x);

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

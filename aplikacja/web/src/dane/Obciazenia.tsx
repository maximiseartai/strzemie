import { memo, useState, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Plus, X } from 'lucide-react';
import { geometriaPrzekroju, osiePozaPretem, type Obciazenie, type Projekt, type RodzajObciazenia, type Warstwa, zGranic } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { kierunekObciazenia, maKierunek } from '@strzemie/edycja/kierunki';
import { CIEZAR_BEZ_PLYTY, opisaneWarstwy, zeStropu, zWarstwami, type ObciazeniePodlogi } from '@strzemie/strop';
import { useProjekt, zakonczGest } from '../stan/projekt.ts';
import { useJestPlyta, useUklad } from '../stan/uklad.ts';
import { jestZRamy } from '@strzemie/edycja/z-ramy';
import { useWidok } from '../stan/widok.ts';
import { DodajStrop, WierszStropu } from '../strop/index.tsx';
import { WarstwyPodlogi } from '../strop/Podloga.tsx';
import { Dodaj, Dymek, KRESKA, NAKLADKA, Przycisk, Przyciski } from '../ui/index.tsx';
import { LIMITY, MIN_ODCINEK_M, NAZWA_RODZAJU, bez, dodaj, dodajObciazenie, edytuj, stropObciazenia, zmienObciazenie, zmienRaz } from './edycja.ts';
import { ZNAK_OBCIAZENIA } from './ikony.tsx';
import { OPCJE_POCHODZENIA, wartoscObciazenia } from './opisy.ts';
import { Kierunek } from './Kierunek.tsx';
import { Element, JakLiczymy, Liczba, Pole, PoleWyboru, Wiecej, Zaznacznik, usePrzestrzenna, useZaznaczony } from './pola.tsx';
import { WejsciePozaru } from './Pozar.tsx';
import css from './dane.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const RODZAJE: readonly RodzajObciazenia[] = ['sila', 'liniowe', 'moment', 'skrecajacy', 'skrecajace_liniowe', 'pojazd', 'temperatura'];

export default function Obciazenia() {
  const obciazenia = useProjekt((s) => s.projekt.obciazenia);
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const zaznaczony = useZaznaczony('obciazenie');
  const przestrzenna = usePrzestrzenna();
  const plyta = useJestPlyta();
  return (
    <>
      {obciazenia.some((o) => o.id === CIEZAR_BEZ_PLYTY) ? null : <CiezarWlasny />}
      <ul className={css.lista} aria-label="Obciążenia">
        {obciazenia.map((o, i) => {
          // Siły z ramy zmienia tylko rama, więc nie ma tu czego edytować.
          if (jestZRamy(o)) return null;
          if (zeStropu(o)) return <WierszZeStropu key={o.id} o={o} />;
          const strop = plyta ? null : stropObciazenia(o);
          if (!strop) return <WierszObciazenia key={o.id} o={o} nr={i} L={L} zaznaczony={o.id === zaznaczony} naPlycie={plyta} />;
          // Strop ma jeden wiersz, w miejscu pierwszego ze swoich obciążeń.
          return obciazenia.findIndex((v) => stropObciazenia(v)?.id === strop.id) === i ? <WierszStropu key={strop.id} strop={strop} zaznaczone={zaznaczony} /> : null;
        })}
      </ul>
      {obciazenia.length < LIMITY.obciazenia ? null : <p className={css.dopisek}>To już {LIMITY.obciazenia} obciążeń, więcej nie można dodać.</p>}
      <Przyciski>
        {obciazenia.length < LIMITY.obciazenia ? <DodajObciazenie /> : null}
        {obciazenia.length < LIMITY.obciazenia - 1 && !plyta && !obciazenia.some(zeStropu) ? <DodajStrop /> : null}
        {plyta ? null : <WejsciePozaru />}
      </Przyciski>
      {przestrzenna ? <JakLiczymy miejsce="grupa:obciazenia" /> : null}
    </>
  );
}

/** To, co oddaje belce element nad nią. Zmienia się tam, a nie tutaj. */
const WierszZeStropu = ({ o }: { o: Obciazenie }) => <li className={css.zeStropu}><span>{o.nazwa}</span><span className={css.wynik}>{wartoscObciazenia(o)}</span></li>;

function CiezarWlasny() {
  const wlaczony = useProjekt((s) => s.projekt.ciezarWlasny);
  const q = useProjekt((s) => (geometriaPrzekroju(s.projekt.przekroj).A / 1e6) * s.projekt.materialy.ciezar);
  return (
    <div className={css.ciezar} data-wylaczony={wlaczony ? undefined : ''}>
      <Zaznacznik
        nazwa="Ciężar własny"
        wartosc={wlaczony}
        onZmiana={(ciezarWlasny) => zmienRaz((p) => ({ ...p, ciezarWlasny }))}
      />
      <span className={css.wynik}>{zJednostka(wlaczony ? q : 0, 'liniowe')}</span>
    </div>
  );
}

function DodajObciazenie() {
  const bez = useUklad((s) => s.pret?.bezObciazen);
  const dodajRodzaj = (rodzaj: RodzajObciazenia) =>
    dodaj('obciazenie', (p) => dodajObciazenie(p, rodzaj, useWidok.getState().xPrzypiety ?? p.belka.dlugosc / 2));
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk znak={Plus} rozwija><Dodaj />Obciążenie</Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={4} align="start">
          <Menu.Popup className={NAKLADKA.menu}>
            {RODZAJE.filter((r) => !bez?.includes(r)).map((r) => {
              const Znak = ZNAK_OBCIAZENIA[r];
              return <Menu.Item key={r} className={NAKLADKA.pozycja} onClick={() => dodajRodzaj(r)}><Znak strokeWidth={KRESKA} />{NAZWA_RODZAJU[r]}</Menu.Item>;
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const podlogaZWarstw = (o: ObciazeniePodlogi, warstwy: readonly Warstwa[]) => (p: Projekt): Projekt => ({ ...p, obciazenia: p.obciazenia.map((v) => (v.id === o.id ? zWarstwami(o, warstwy) : v)) });

const WierszObciazenia = memo(function WierszObciazenia({ o, nr, L, zaznaczony, naPlycie }: { o: Obciazenie; nr: number; L: number; zaznaczony: boolean; naPlycie: boolean }) {
  const podloga = naPlycie && o.rodzaj === 'liniowe' && o.dzialanie === 'G' && o.q1 === o.q2 && o.q1 >= 0 ? o : null;
  const nazwa = o.nazwa.trim() || NAZWA_RODZAJU[o.rodzaj];
  return (
    <Element
      zaznaczenie={{ rodzaj: 'obciazenie', id: o.id }}
      zaznaczony={zaznaczony}
      miejsce={`obciazenia.${nr}`}
      nazwa={nazwa}
      opis={`${nazwa}: ${wartoscObciazenia(o)}`}
      pola={podloga && opisaneWarstwy(podloga) ? <span className={css.wynik}>{wartoscObciazenia(o)}</span> : <WartoscWiersza o={o} nazwa={nazwa} />}
      usunNazwa="Usuń obciążenie"
    >
      {podloga ? <WarstwyPodlogi obciazenie={podloga} wpisz={(k, warstwy) => edytuj(`warstwa:${o.id}:${k}`, podlogaZWarstw(podloga, warstwy))} wybierz={(warstwy) => zmienRaz(podlogaZWarstw(podloga, warstwy))} onKoniec={zakonczGest} /> : null}
      <div className={css.poleWyboru}>
        <label className={css.etykieta} htmlFor={`nazwa-${o.id}`}>Nazwa</label>
        <input
          id={`nazwa-${o.id}`} className={css.tekst} value={o.nazwa} maxLength={80} autoComplete="off"
          onChange={(e) => edytuj(`nazwa:${o.id}`, zmienObciazenie(o, { nazwa: e.target.value }))} onBlur={zakonczGest}
        />
      </div>
      <PoleWyboru nazwa="Pochodzenie" wartosc={o.dzialanie} opcje={OPCJE_POCHODZENIA} onZmiana={(dzialanie) => zmienRaz(zmienObciazenie(o, { dzialanie }))} />
      {maKierunek(o) ? <Kierunek o={o} /> : null}
      <Szczegoly o={o} L={L} />
    </Element>
  );
});

/** Wartość, którą zmienia się najczęściej. Obciążenie zapisane kilkoma liczbami pokazujemy tekstem, pola są po rozwinięciu. */
function WartoscWiersza({ o, nazwa }: { o: Obciazenie; nazwa: string }) {
  const pole = (wartosc: number, jednostka: string, zmiana: (v: number) => Parameters<typeof edytuj>[1], krok = 1) => (
    <Liczba nazwa={`${nazwa}, wartość`} jednostka={jednostka} wartosc={wartosc} miejsca={1} krok={krok} {...zGranic('rozlozone')} onZmiana={(v) => edytuj(`wartosc:${o.id}`, zmiana(v))} />
  );
  switch (o.rodzaj) {
    case 'sila': return pole(o.P, 'kN', (P) => zmienObciazenie(o, { P }));
    case 'moment': return pole(o.M, 'kNm', (M) => zmienObciazenie(o, { M }));
    case 'skrecajacy': return pole(o.T, 'kNm', (T) => zmienObciazenie(o, { T }));
    case 'temperatura': return pole(o.roznica, '°C', (roznica) => zmienObciazenie(o, { roznica }));
    case 'liniowe': if (o.q1 === o.q2) return pole(o.q1, 'kN/m', (q) => zmienObciazenie(o, { q1: q, q2: q })); break;
    case 'skrecajace_liniowe': if (o.t1 === o.t2) return pole(o.t1, 'kNm/m', (t) => zmienObciazenie(o, { t1: t, t2: t }), 0.5); break;
    case 'pojazd': break;
    default: o satisfies never;
  }
  return <span className={css.wynik}>{wartoscObciazenia(o)}</span>;
}

/** Wartość jest już w wierszu, więc osobne wartości na końcach widać od razu tylko wtedy, gdy się różnią. */
const nierowne = (o: Obciazenie): boolean => (o.rodzaj === 'liniowe' ? o.q1 !== o.q2 : o.rodzaj === 'skrecajace_liniowe' && o.t1 !== o.t2);

function Szczegoly({ o, L }: { o: Obciazenie; L: number }): ReactNode {
  // Raz na otwarcie. Pole, w którym ktoś właśnie wpisuje inną wartość, nie może przeskoczyć w inne miejsce.
  const [rozne] = useState(nierowne(o));
  const gest = (pole: string) => `obciazenie:${o.id}:${pole}`;
  const polozenie = (nazwa: string, pole: string, wartosc: number, min: number, max: number, zmiana: (v: number) => Parameters<typeof edytuj>[1]) => (
    <Pole nazwa={nazwa} jednostka="m" wartosc={wartosc} miejsca={2} krok={0.05} krokDuzy={0.5} min={min} max={max} onZmiana={(v) => edytuj(gest(pole), zmiana(v))} />
  );
  const wartosc = (nazwa: string, pole: string, jednostka: string, v0: number, zmiana: (v: number) => Parameters<typeof edytuj>[1]) => (
    <Pole nazwa={nazwa} jednostka={jednostka} wartosc={v0} miejsca={1} krok={1} {...zGranic('rozlozone')} onZmiana={(v) => edytuj(gest(pole), zmiana(v))} />
  );
  const dolnaPolka = useProjekt(({ projekt: { przekroj } }) => 'polka' in przekroj && przekroj.polka === 'dol');
  const kierunek = kierunekObciazenia(o);
  // Strzemiona podwieszają tylko to, co ciągnie belkę w dół.
  const odDolu = (o.rodzaj === 'sila' || o.rodzaj === 'liniowe' || o.rodzaj === 'pojazd') && (kierunek === 'dol' || kierunek === 'kat') ? (
    <Zaznacznik
      nazwa={dolnaPolka ? 'Leży na dolnej półce' : 'Wisi pod belką'} wartosc={o.poziom === 'dolna_polka'}
      onZmiana={(v) => zmienRaz(zmienObciazenie(o, { poziom: v ? 'dolna_polka' : 'gora' }))}
    />
  ) : null;
  const mimosrod = (e: number, zmiana: (v: number) => Parameters<typeof edytuj>[1]) => (
    <Pole nazwa="Mimośród od osi" jednostka="mm" wartosc={e} miejsca={0} krok={10} {...zGranic('mimosrod')} onZmiana={(v) => edytuj(gest('mimosrod'), zmiana(v))} />
  );
  switch (o.rodzaj) {
    case 'sila':
      return (
        <>
          {polozenie('Położenie x', 'x', o.x, 0, L, (x) => zmienObciazenie(o, { x }))}
          <Wiecej nazwa="Mimośród i miejsce" pola={[]} zmienione={o.mimosrod !== 0 || o.poziom === 'dolna_polka'}>{mimosrod(o.mimosrod, (e) => zmienObciazenie(o, { mimosrod: e }))}{odDolu}
            {o.poziom === 'dolna_polka' ? (
              <Pole
                nazwa={<Dymek tresc="Szerokość belki, która dochodzi z boku. Im szersza, tym więcej strzemion podnosi jej siłę."><span>Szerokość żebra</span></Dymek>} jednostka="mm" wartosc={o.szerokoscZebra_mm ?? 0} miejsca={0} krok={10} {...zGranic('oparcie')}
                onZmiana={(szerokoscZebra_mm) => edytuj(gest('szerokoscZebra'), zmienObciazenie(o, { szerokoscZebra_mm }))}
              />
            ) : null}
          </Wiecej>
        </>
      );
    case 'liniowe': {
      const naKoncach = <>{wartosc('Wartość na początku', 'q1', 'kN/m', o.q1, (q1) => zmienObciazenie(o, { q1 }))}{wartosc('Wartość na końcu', 'q2', 'kN/m', o.q2, (q2) => zmienObciazenie(o, { q2 }))}</>;
      return (
        <>
          {polozenie('Początek', 'x1', o.x1, 0, o.x2 - MIN_ODCINEK_M, (x1) => zmienObciazenie(o, { x1 }))}
          {polozenie('Koniec', 'x2', o.x2, o.x1 + MIN_ODCINEK_M, L, (x2) => zmienObciazenie(o, { x2 }))}
          {rozne ? naKoncach : null}
          <Wiecej nazwa={rozne ? 'Mimośród i miejsce' : 'Końce, mimośród i miejsce'} pola={[]} zmienione={o.mimosrod !== 0 || o.poziom === 'dolna_polka'}>
            {rozne ? null : naKoncach}
            {mimosrod(o.mimosrod, (e) => zmienObciazenie(o, { mimosrod: e }))}
            {odDolu}
          </Wiecej>
        </>
      );
    }
    case 'moment':
    case 'skrecajacy':
      return polozenie('Położenie x', 'x', o.x, 0, L, (x) => zmienObciazenie(o, { x }));
    case 'skrecajace_liniowe': {
      const naKoncach = <>{wartosc('Wartość na początku', 't1', 'kNm/m', o.t1, (t1) => zmienObciazenie(o, { t1 }))}{wartosc('Wartość na końcu', 't2', 'kNm/m', o.t2, (t2) => zmienObciazenie(o, { t2 }))}</>;
      return (
        <>
          {polozenie('Początek', 'x1', o.x1, 0, o.x2 - MIN_ODCINEK_M, (x1) => zmienObciazenie(o, { x1 }))}
          {polozenie('Koniec', 'x2', o.x2, o.x1 + MIN_ODCINEK_M, L, (x2) => zmienObciazenie(o, { x2 }))}
          {rozne ? naKoncach : <Wiecej nazwa="Różne wartości na końcach" pola={[]}>{naKoncach}</Wiecej>}
        </>
      );
    }
    case 'pojazd': {
      const { poziome } = o;
      const zOsiami = (osie: typeof o.osie) => zmienObciazenie(o, { osie });
      const zOsia = (i: number, z: Partial<(typeof o.osie)[number]>) => zOsiami(o.osie.map((os, j) => (j === i ? { ...os, ...z } : os)));
      return (
        <>
          {polozenie('Pierwsza oś x', 'x', o.x, -Math.max(...o.osie.map((os) => os.dx)), L - Math.min(...o.osie.map((os) => os.dx)), (x) => zmienObciazenie(o, { x }))}
          <OsiePozaBelka o={o} L={L} />
          <Zaznacznik nazwa="Sprawdź przejazd po całej belce" wartosc={o.przejazd} onZmiana={(przejazd) => zmienRaz(zmienObciazenie(o, { przejazd }))} />
          {odDolu}
          <ul className={css.osie} aria-label="Osie pojazdu">
            {o.osie.map((os, i) => (
              // Osie nie mają własnych identyfikatorów, a ich kolejność się nie zmienia.
              <li key={i}>
                <span className={css.etykieta}>Oś {i + 1}</span>
                <Liczba nazwa={`Oś ${i + 1}, odległość od pierwszej osi`} jednostka="m" wartosc={os.dx} miejsca={2} krok={0.1} {...zGranic('naBelce')} onZmiana={(dx) => edytuj(gest(`dx${i}`), zOsia(i, { dx }))} />
                <Liczba nazwa={`Oś ${i + 1}, nacisk`} jednostka="kN" wartosc={os.P} miejsca={1} krok={1} {...zGranic('nacisk')} onZmiana={(P) => edytuj(gest(`P${i}`), zOsia(i, { P }))} />
                {o.osie.length > 1 ? (
                  <Przycisk znak={X} ikona={`Usuń oś ${i + 1}`} onClick={() => zmienRaz(zOsiami(o.osie.filter((_, j) => j !== i)))} />
                ) : null}
              </li>
            ))}
          </ul>
          {o.osie.length < 8 ? (
            <Przycisk
              znak={Plus}
              onClick={() => {
                const ostatnia = wymagane(o.osie.at(-1), 'oś pręta');
                zmienRaz(zOsiami([...o.osie, { dx: Math.min(ostatnia.dx + 1.3, 60), P: ostatnia.P }]));
              }}
            >
              <Dodaj />Oś
            </Przycisk>
          ) : null}
          <Wiecej nazwa="Siły w bok" pola={[]}>
            <Zaznacznik nazwa="Siły w bok, w obie strony" wartosc={o.poziome !== undefined} onZmiana={(tak) => zmienRaz(zPoziomymi(o, tak ? { H: SILA_POZIOMA * Math.max(...o.osie.map((os) => os.P)), ramie: 0 } : null))} />
            {poziome ? (
              <>
                <Pole nazwa="Siła na każdą oś" jednostka="kN" wartosc={poziome.H} miejsca={1} krok={1} {...zGranic('silaBezZnaku')} onZmiana={(H) => edytuj(gest('H'), zPoziomymi(o, { ...poziome, H }))} />
                <Pole nazwa={<Dymek tresc="Siła działa na główce szyny, więc skręca belkę."><span>Wysokość nad belką</span></Dymek>} jednostka="mm" wartosc={poziome.ramie} miejsca={0} krok={10} {...zGranic('wysieg')} onZmiana={(ramie) => edytuj(gest('ramie'), zPoziomymi(o, { ...poziome, ramie }))} />
              </>
            ) : null}
          </Wiecej>
        </>
      );
    }
    case 'temperatura':
      return (
        <Wiecej nazwa="Przód, tył i cały przekrój" pola={[]}>
          <Pole nazwa={<Dymek tresc="Przód to strona patrzącego na belkę z boku."><span>Przód minus tył</span></Dymek>} jednostka="°C" wartosc={o.roznicaBok ?? 0} miejsca={1} krok={1} {...zGranic('temperatura')} onZmiana={(roznicaBok) => edytuj(gest('roznicaBok'), zmienObciazenie(o, { roznicaBok }))} />
          <Pole nazwa={<Dymek tresc="Daje siłę tylko wtedy, gdy wzdłuż trzymają belkę co najmniej dwie podpory."><span>Cały przekrój</span></Dymek>} jednostka="°C" wartosc={o.rownomierna ?? 0} miejsca={1} krok={1} {...zGranic('temperatura')} onZmiana={(rownomierna) => edytuj(gest('rownomierna'), zmienObciazenie(o, { rownomierna }))} />
        </Wiecej>
      );
    default:
      return o satisfies never;
  }
}

type Pojazd = Extract<Obciazenie, { rodzaj: 'pojazd' }>;

function OsiePozaBelka({ o, L }: { o: Pojazd; L: number }) {
  const poza = o.przejazd ? [] : osiePozaPretem(o, L);

  if (poza.length === 0) return null;

  return (
    <p role="status" className={css.dopisek}>
      {poza.map(({ nr, przedPoczatkiemM, zaKoncemM }) => `Oś ${nr} stoi ${zJednostka(przedPoczatkiemM || zaKoncemM, 'polozenie')} ${przedPoczatkiemM > 0 ? 'przed początkiem' : 'za końcem'} belki, więc jej nie obciąża.`).join(' ')}
    </p>
  );
}
/** Hamowanie wózka: jedna dziesiąta nacisku koła, tyle samo co dla suwnicy podwieszonej (research/12, 2.8). Dokładną wartość podaje karta suwnicy. */
const SILA_POZIOMA = 0.1;
const zPoziomymi = (o: Pojazd, poziome: Pojazd['poziome'] | null) => (p: Projekt): Projekt => ({
  ...p, obciazenia: p.obciazenia.map((e) => (e.id === o.id ? { ...bez(o, 'poziome'), ...(poziome ? { poziome } : {}) } : e)),
});

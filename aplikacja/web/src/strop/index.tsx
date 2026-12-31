/** Obciążenie zebrane ze stropu: jeden wiersz na liście obciążeń, a po rozwinięciu warstwy, użytkowanie i rachunek. */
import { memo, useState } from 'react';
import { Calculator, Layers } from 'lucide-react';
import { alfaA, powierzchniaStropu, zgodneZeStropem, type Obciazenie, type Projekt, type Strop, zGranic } from '@strzemie/silnik';
import { LIMITY, MIN_ODCINEK_M, dodaj, edytuj, zmienRaz } from '../dane/edycja.ts';
import { Element, Pole, Uwagi, Wiecej, Zaznacznik } from '../dane/pola.tsx';
import css from '../dane/dane.module.css';
import { liczba, zJednostka } from '../format.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import { cofnijDo } from '../prety/zastosuj.ts';
import { useProjekt, zakonczGest } from '../stan/projekt.ts';
import { Dodaj, Dymek, Przycisk } from '../ui/index.tsx';
import { dodajStrop, obciazeniaZeStropu, zeStropem } from './edycja.ts';
import { ListaUwag, MniejszeUzytkowe, PolaStropu, WyborOparcia } from './Pola.tsx';
import { rachunek } from './rachunek.ts';
import { uwagiStropu, type UwagaStropu } from './uwagi.ts';
import wlasne from './strop.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const szczyt = (o: readonly Obciazenie[], czesc: 'stale' | 'zmienne'): number =>
  Math.max(0, ...o.flatMap((v) => (v.rodzaj === 'liniowe' && v.zeStropu?.czesc === czesc ? [v.q1, v.q2] : [])));

/** Strop wchodzi na miejsce nietkniętych obciążeń przykładowych. Kto patrzy na listę, zobaczyłby tylko, że zniknęły. */
function dodajZPowiadomieniem(): void {
  const { projekt: przed } = useProjekt.getState();
  dodaj('obciazenie', dodajStrop);
  const zostaly = new Set(useProjekt.getState().projekt.obciazenia.map((o) => o.id));
  const zastapione = przed.obciazenia.filter((o) => !zostaly.has(o.id)).map((o) => `„${o.nazwa}”`);
  if (zastapione.length > 0) powiadom({ tytul: `Strop zastąpił ${zastapione.join(' i ')}`, przycisk: 'Cofnij', onPrzycisk: () => cofnijDo(przed) });
}

export function DodajStrop() {
  return (
    <Dymek tresc="Liczy obciążenie belki z warstw stropu i z tego, co na nim stoi.">
      <Przycisk znak={Layers} onClick={dodajZPowiadomieniem}><Dodaj />Strop</Przycisk>
    </Dymek>
  );
}

/** `zaznaczone` to obciążenie wskazane na belce. Każde z tego stropu rozwija ten sam wiersz. */
export const WierszStropu = memo(function WierszStropu({ strop, zaznaczone }: { strop: Strop; zaznaczone: string | null }) {
  const projekt = useProjekt((s) => s.projekt);
  const obciazenia = obciazeniaZeStropu(projekt, strop.id);
  const miejsca = obciazenia.map((o) => `obciazenia.${projekt.obciazenia.indexOf(o)}`);
  const wartosc = `${liczba(szczyt(obciazenia, 'stale'), 'liniowe')} + ${zJednostka(szczyt(obciazenia, 'zmienne'), 'liniowe')}`;
  const zaznaczony = obciazenia.some((o) => o.id === zaznaczone);
  const [warstwyWidoczne, pokazWarstwy] = useState(false);
  const uwagi = uwagiStropu(strop, projekt);
  // Uwaga o warstwie stoi przy niej, a gdy warstwy są zwinięte, przy całym stropie.
  const ogolne = zaznaczony && warstwyWidoczne ? uwagi.filter((u) => u.warstwa === null) : uwagi;
  return (
    <Element
      zaznaczenie={{ rodzaj: 'obciazenie', id: wymagane(obciazenia[0], 'obciążenie').id }}
      zaznaczony={zaznaczony}
      miejsce={wymagane(miejsca[0], 'miejsce')}
      nazwa={strop.nazwa}
      opis={`${strop.nazwa}, stałe i użytkowe: ${wartosc}`}
      pola={<span className={css.wynik}>{wartosc}</span>}
      usunNazwa="Usuń strop"
      dopiski={(
        <>
          {miejsca.slice(1).map((m) => <Uwagi key={m} miejsce={m} />)}
          <ListaUwag uwagi={ogolne} />
        </>
      )}
    >
      <Edycja strop={strop} projekt={projekt} obciazenia={obciazenia} uwagi={uwagi} warstwyWidoczne={warstwyWidoczne} onWarstwy={pokazWarstwy} />
    </Element>
  );
});

interface PropsEdycji {
  strop: Strop;
  projekt: Projekt;
  obciazenia: readonly Obciazenie[];
  uwagi: readonly UwagaStropu[];
  warstwyWidoczne: boolean;
  onWarstwy: (widoczne: boolean) => void;
}

function Edycja({ strop, projekt, obciazenia, uwagi, warstwyWidoczne, onWarstwy }: PropsEdycji) {
  const z = (zmiana: Partial<Strop>) => (p: Projekt) => zeStropem(p, { ...strop, ...zmiana });
  const wybierz = (zmiana: Partial<Strop>) => zmienRaz(z(zmiana));

  return (
    <>
      <PolaStropu
        strop={strop} uwagi={uwagi} warstwyWidoczne={warstwyWidoczne} onWarstwy={onWarstwy} podpora="belki"
        wpisz={(pole, zmiana) => edytuj(`strop:${strop.id}:${pole}`, z(zmiana))} wybierz={wybierz} onKoniec={zakonczGest}
      />
      <Rachunek strop={strop} projekt={projekt} obciazenia={obciazenia} />
      <Wiecej nazwa="Oparcie, mimośród i nazwa" pola={[]}><Rzadsze strop={strop} projekt={projekt} obciazenia={obciazenia} wybierz={wybierz} /></Wiecej>
    </>
  );
}

function Rachunek({ strop, projekt, obciazenia }: { strop: Strop; projekt: Projekt; obciazenia: readonly Obciazenie[] }) {
  const zgodny = zgodneZeStropem(strop, projekt.belka, obciazenia);
  return (
    <>
      <dl className={wlasne.rachunek}>
        {rachunek(strop, projekt.belka, obciazenia).map((w) => (
          <div key={w.nazwa}><dt>{w.nazwa}</dt><dd>{w.dzialanie}</dd><dd className={css.wynik}>{w.wynik}</dd></div>
        ))}
      </dl>
      {zgodny ? null : (
        <div className={css.wartosc}>
          <span>Belka ma inne wartości</span>
          <Przycisk znak={Calculator} onClick={() => zmienRaz((p) => zeStropem(p, strop))}>Weź z rachunku</Przycisk>
        </div>
      )}
    </>
  );
}

function Rzadsze({ strop, projekt, obciazenia, wybierz }: {
  strop: Strop; projekt: Projekt; obciazenia: readonly Obciazenie[]; wybierz: (z: Partial<Strop>) => void;
}) {
  const { rozklad: r } = strop;
  const [o] = obciazenia;
  if (o?.rodzaj !== 'liniowe') return null;
  const L = projekt.belka.dlugosc;
  const A = powierzchniaStropu(strop, projekt.belka, r.rodzaj === 'pasmo' ? o : undefined);
  const wszystkie = (zmiana: Partial<Pick<typeof o, 'x1' | 'x2' | 'mimosrod' | 'poziom'>>) => (p: Projekt): Projekt =>
    zeStropem({ ...p, obciazenia: p.obciazenia.map((v) => (v.rodzaj === 'liniowe' && v.zeStropu?.strop.id === strop.id ? { ...v, ...zmiana } : v)) }, strop);
  const wpisz = (pole: string, zmiana: Parameters<typeof wszystkie>[0]) => edytuj(`strop:${strop.id}:${pole}`, wszystkie(zmiana));
  const dolnaPolka = 'polka' in projekt.przekroj && projekt.przekroj.polka === 'dol';
  const zaDuzo = projekt.obciazenia.length - obciazenia.length + 6 * projekt.belka.podpory.length > LIMITY.obciazenia;
  return (
    <>
      {zaDuzo && r.rodzaj === 'pasmo' ? null : (
        <WyborOparcia strop={strop} wybierz={wybierz} />
      )}
      {alfaA(strop.uzytkowanie, A) < 1 || strop.redukcja ? (
        <MniejszeUzytkowe strop={strop} powierzchnia={A} wybierz={wybierz} />
      ) : null}
      {r.rodzaj === 'pasmo' ? (
        <>
          <Pole nazwa="Początek" jednostka="m" wartosc={o.x1} miejsca={2} krok={0.05} krokDuzy={0.5} min={0} max={o.x2 - MIN_ODCINEK_M} onZmiana={(x1) => wpisz('x1', { x1 })} />
          <Pole nazwa="Koniec" jednostka="m" wartosc={o.x2} miejsca={2} krok={0.05} krokDuzy={0.5} min={o.x1 + MIN_ODCINEK_M} max={L} onZmiana={(x2) => wpisz('x2', { x2 })} />
        </>
      ) : null}
      <Pole nazwa="Mimośród od osi" jednostka="mm" wartosc={o.mimosrod} miejsca={0} krok={10} {...zGranic('mimosrod')} onZmiana={(mimosrod) => wpisz('mimosrod', { mimosrod })} />
      <Zaznacznik
        nazwa={dolnaPolka ? 'Leży na dolnej półce' : 'Wisi pod belką'} wartosc={o.poziom === 'dolna_polka'}
        onZmiana={(v) => zmienRaz(wszystkie({ poziom: v ? 'dolna_polka' : 'gora' }))}
      />
      <div className={css.poleWyboru}>
        <label className={css.etykieta} htmlFor={`nazwa-${strop.id}`}>Nazwa</label>
        <input
          id={`nazwa-${strop.id}`} className={css.tekst} value={strop.nazwa} maxLength={60} autoComplete="off" onBlur={zakonczGest}
          onChange={(e) => { if (e.target.value.trim() !== '') edytuj(`strop:${strop.id}:nazwa`, (p) => zeStropem(p, { ...strop, nazwa: e.target.value })); }}
        />
      </div>
    </>
  );
}

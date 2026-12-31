/** Obciążenie zebrane ze stropu: jeden wiersz na liście obciążeń, a po rozwinięciu warstwy, użytkowanie i rachunek. */
import { memo, useState, type ReactElement, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { Menu } from '@base-ui/react/menu';
import { Calculator, ChevronRight, Layers, Plus } from 'lucide-react';
import {
  alfaA, ciezarWarstwy, GOTOWE_STROPY, MATERIALY_WARSTW, OPIS_UZYTKOWANIA, powierzchniaStropu, SCIANKI, STROPY_GESTOZEBROWE, UZYTKOWANIA,
  ZAWARTOSC_STROPU, zgodneZeStropem, type GotowyStrop, type Obciazenie, type Projekt, type Strop, type Warstwa,
} from '@strzemie/silnik';
import { LIMITY, MIN_ODCINEK_M, dodaj, edytuj, zmienRaz } from '../dane/edycja.ts';
import { Element, Liczba, Pole, PoleWyboru, TrescUwagi, Uwagi, Wiecej, Zaznacznik } from '../dane/pola.tsx';
import css from '../dane/dane.module.css';
import { odmiana } from '../dane/opisy.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import { cofnijDo } from '../prety/zastosuj.ts';
import { useProjekt, zakonczGest } from '../stan/projekt.ts';
import { Dodaj, Dymek, NAKLADKA, Przycisk, Segmenty } from '../ui/index.tsx';
import { dodajStrop, obciazeniaZeStropu, zeStropem } from './edycja.ts';
import { rachunek } from './rachunek.ts';
import { uwagiStropu, type UwagaStropu } from './uwagi.ts';
import wlasne from './strop.module.css';

const naM2 = (v: number): string => `${zapis(v, 2)}\u202fkN/m²`;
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
      zaznaczenie={{ rodzaj: 'obciazenie', id: obciazenia[0]!.id }}
      zaznaczony={zaznaczony}
      miejsce={miejsca[0]!}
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

const ListaUwag = ({ uwagi }: { uwagi: readonly UwagaStropu[] }) =>
  (uwagi.length > 0 ? <ul className={css.uwagi}>{uwagi.map((u) => <TrescUwagi key={u.tresc} u={u} />)}</ul> : null);

const NAZWA_GOTOWEGO: Record<GotowyStrop, string> = { mieszkanie: 'Mieszkanie', biuro: 'Biuro', garaz: 'Garaż' };
const OPCJE_UZYTKOWANIA = UZYTKOWANIA.map((u) => ({ wartosc: u, etykieta: OPIS_UZYTKOWANIA[u].nazwa, opis: `${liczba(OPIS_UZYTKOWANIA[u].q, 'liniowe')} kN/m²` }));
const OPCJE_SCIANEK = [
  { wartosc: '0', etykieta: 'Nie ma' },
  ...SCIANKI.map((s) => ({ wartosc: String(s.q), etykieta: `${liczba(s.q, 'liniowe')}\u202fkN/m²`, opis: `ściana do ${s.doCiezaru} kN/m` })),
];
const PODPARCIA = [{ wartosc: 'pasmo', etykieta: 'Na dwóch bokach' }, { wartosc: 'krzyzowo', etykieta: 'Na czterech' }] as const;

/** Te same warstwy i użytkowanie, co w gotowym zestawie. Po pierwszej zmianie żaden zestaw nie jest już wybrany. */
const gotowy = (s: Strop): GotowyStrop | '' => GOTOWE_STROPY.find((g) => {
  const { warstwy, uzytkowanie, q, scianki } = s;
  return JSON.stringify({ warstwy, uzytkowanie, q, scianki }) === JSON.stringify(ZAWARTOSC_STROPU[g]);
}) ?? '';

function zakresNormy(u: Strop['uzytkowanie']): string {
  const { zakres: [od, dokad], zalacznikPL } = OPIS_UZYTKOWANIA[u];
  const norma = od === dokad ? `Norma podaje ${liczba(od, 'liniowe')} kN/m².` : `Norma pozwala przyjąć od ${liczba(od, 'liniowe')} do ${liczba(dokad, 'liniowe')} kN/m².`;
  return zalacznikPL === null || od === dokad ? norma : `${norma} Polski załącznik nie pozwala zejść poniżej ${liczba(zalacznikPL, 'liniowe')}.`;
}

interface PropsEdycji {
  strop: Strop;
  projekt: Projekt;
  obciazenia: readonly Obciazenie[];
  uwagi: readonly UwagaStropu[];
  warstwyWidoczne: boolean;
  onWarstwy: (widoczne: boolean) => void;
}

function Edycja({ strop, projekt, obciazenia, uwagi, warstwyWidoczne, onWarstwy }: PropsEdycji) {
  const { rozklad: r } = strop;
  const z = (zmiana: Partial<Strop>) => (p: Projekt) => zeStropem(p, { ...strop, ...zmiana });
  const wpisz = (pole: string, zmiana: Partial<Strop>) => edytuj(`strop:${strop.id}:${pole}`, z(zmiana));
  const wybierz = (zmiana: Partial<Strop>) => zmienRaz(z(zmiana));
  const opis = r.rodzaj === 'pasmo'
    ? ['Pasmo stropu', 'Połowa rozpiętości stropu z jednej strony belki i połowa z drugiej.'] as const
    : ['Płyta w poprzek', 'Rozpiętość płyty w poprzek belki. Linie pod kątem 45° z narożników dzielą płytę na trapezy i trójkąty (Concrete Centre, Economic Concrete Frame Elements to Eurocode 2, 8.3.4).'] as const;
  return (
    <>
      <Segmenty
        nazwa="Gotowy strop" wartosc={gotowy(strop)} opcje={GOTOWE_STROPY.map((g) => ({ wartosc: g, etykieta: NAZWA_GOTOWEGO[g] }))}
        onZmiana={(g) => { if (g) wybierz(ZAWARTOSC_STROPU[g]); }}
      />
      <Warstwy
        warstwy={strop.warstwy} uwagi={uwagi} otwarte={warstwyWidoczne} onOtwarte={onWarstwy}
        onWpisz={(i, warstwy) => wpisz(`warstwa${i}`, { warstwy })} onWybierz={(warstwy) => wybierz({ warstwy })}
      />
      <PoleWyboru
        nazwa="Pomieszczenie" wartosc={strop.uzytkowanie} opcje={OPCJE_UZYTKOWANIA}
        onZmiana={(uzytkowanie) => wybierz({ uzytkowanie, q: OPIS_UZYTKOWANIA[uzytkowanie].q })}
      />
      <Pole
        nazwa={<Dymek tresc={zakresNormy(strop.uzytkowanie)}><span>Użytkowe</span></Dymek>} jednostka="kN/m²" wartosc={strop.q} miejsca={2} krok={0.5} min={0} max={100}
        onZmiana={(q) => wpisz('q', { q })}
      />
      <PoleWyboru nazwa="Lekkie ścianki" wartosc={String(strop.scianki)} opcje={opcjeScianek(strop.scianki)} onZmiana={(v) => wybierz({ scianki: Number(v) })} />
      <Pole
        nazwa={<Dymek tresc={opis[1]}><span>{opis[0]}</span></Dymek>} jednostka="m" wartosc={r.szerokosc} miejsca={2} krok={0.1} krokDuzy={1} min={0.1} max={30}
        onZmiana={(szerokosc) => wpisz('szerokosc', { rozklad: { ...r, szerokosc } })}
      />
      {r.rodzaj === 'krzyzowo' ? <Zaznacznik nazwa="Taka sama płyta z drugiej strony" wartosc={r.obustronnie} onZmiana={(obustronnie) => wybierz({ rozklad: { ...r, obustronnie } })} /> : null}
      <Rachunek strop={strop} projekt={projekt} obciazenia={obciazenia} />
      <Wiecej nazwa="Oparcie, mimośród i nazwa" pola={[]}><Rzadsze strop={strop} projekt={projekt} obciazenia={obciazenia} wybierz={wybierz} /></Wiecej>
    </>
  );
}

/** Belka z pliku może mieć inną wartość niż norma, więc dopisujemy ją do listy. */
const opcjeScianek = (q: number) => (OPCJE_SCIANEK.some((o) => o.wartosc === String(q)) ? OPCJE_SCIANEK
  : [...OPCJE_SCIANEK, { wartosc: String(q), etykieta: naM2(q) }]);

const INNA: Warstwa = { nazwa: 'Inna warstwa', g: 1 };

function Warstwy({ warstwy, uwagi, otwarte, onOtwarte, onWpisz, onWybierz }: {
  warstwy: readonly Warstwa[]; uwagi: readonly UwagaStropu[]; otwarte: boolean; onOtwarte: (o: boolean) => void; onWpisz: (nr: number, w: Warstwa[]) => void; onWybierz: (w: Warstwa[]) => void;
}) {
  const zamien = (i: number, w: Warstwa) => warstwy.map((v, j) => (j === i ? w : v));
  const grubosc = warstwy.reduce((suma, w) => suma + ('grubosc' in w ? w.grubosc : 0), 0);
  const ile = `${warstwy.length} ${odmiana(warstwy.length, 'warstwa', 'warstwy', 'warstw')}`;
  return (
    <Collapsible.Root open={otwarte} onOpenChange={onOtwarte}>
      <Collapsible.Trigger className={wlasne.warstwy}>
        <span className={wlasne.nazwa}>Warstwy</span>
        <ChevronRight size={16} />
        <span className={wlasne.zwiniete}>{warstwy.every((w) => 'grubosc' in w) && grubosc > 0 ? zJednostka(grubosc, 'wymiar') : ile}</span>
        <span className={wlasne.rozwiniete}>kN/m²</span>
      </Collapsible.Trigger>
      <Collapsible.Panel className={`${css.panelGrupy} ${wlasne.panelWarstw}`}>
        <ul className={css.lista} aria-label="Warstwy stropu">
          {warstwy.map((w, i) => (
            // Warstwy nie mają własnych identyfikatorów, a ich kolejność się nie zmienia.
            <li key={i} className={css.wiersz}>
              <MenuWarstw
                przycisk={<button type="button" className={wlasne.material}>{w.nazwa}</button>}
                onUsun={() => onWybierz(warstwy.filter((_, j) => j !== i))}
                onWybierz={(nowa) => onWybierz(zamien(i, 'grubosc' in nowa && 'grubosc' in w ? { ...nowa, grubosc: w.grubosc } : nowa))}
              />
              {'grubosc' in w ? (
                <>
                  <div className={css.polowa}>
                    <Liczba nazwa={`${w.nazwa}, grubość`} jednostka="mm" wartosc={w.grubosc} miejsca={0} krok={5} krokDuzy={10} min={1} max={2000} onZmiana={(grubosc) => onWpisz(i, zamien(i, { ...w, grubosc }))} />
                  </div>
                  <span className={`${css.wynik} ${wlasne.ciezar}`}>{zapis(ciezarWarstwy(w), 2)}</span>
                </>
              ) : (
                <div className={wlasne.ciezarWpisany}>
                  <Liczba nazwa={`${w.nazwa}, ciężar`} jednostka="kN/m²" bezJednostki wartosc={w.g} miejsca={2} krok={0.1} min={0} max={50} onZmiana={(g) => onWpisz(i, zamien(i, { ...w, g }))} />
                </div>
              )}
              <ListaUwag uwagi={uwagi.filter((u) => u.warstwa === i)} />
            </li>
          ))}
        </ul>
        {warstwy.length < 20 ? <MenuWarstw przycisk={<Przycisk znak={Plus} rozwija><Dodaj />Warstwa</Przycisk>} onWybierz={(w) => onWybierz([...warstwy, w])} /> : null}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

function MenuWarstw({ przycisk, onWybierz, onUsun }: { przycisk: ReactElement; onWybierz: (w: Warstwa) => void; onUsun?: () => void }) {
  const pozycja = (tekst: ReactNode, klucz: string, onClick: () => void) => <Menu.Item key={klucz} className={NAKLADKA.pozycja} onClick={onClick}>{tekst}</Menu.Item>;
  const lista = (warstwy: readonly Warstwa[]) => warstwy.map((w) => pozycja(w.nazwa, w.nazwa, () => onWybierz({ ...w })));
  return (
    <Menu.Root>
      <Menu.Trigger render={przycisk} />
      <Menu.Portal>
        <Menu.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={4} align="start">
          <Menu.Popup className={`${NAKLADKA.menu} ${wlasne.menu}`}>
            {onUsun ? <>{pozycja('Usuń warstwę', 'usun', onUsun)}<div className={NAKLADKA.przerwa} /></> : null}
            {lista(MATERIALY_WARSTW)}
            <div className={NAKLADKA.przerwa} />
            {lista(STROPY_GESTOZEBROWE)}
            <div className={NAKLADKA.przerwa} />
            {lista([INNA])}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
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
        <PoleWyboru
          nazwa="Płyta oparta" wartosc={r.rodzaj} opcje={PODPARCIA}
          onZmiana={(rodzaj) => wybierz({ rozklad: rodzaj === 'pasmo' ? { rodzaj, szerokosc: r.szerokosc } : { rodzaj, szerokosc: r.szerokosc, obustronnie: true } })}
        />
      )}
      {alfaA(strop.uzytkowanie, A) < 1 || strop.redukcja ? (
        <Zaznacznik
          nazwa={<Dymek tresc="Na dużej powierzchni rzadko wszędzie naraz jest pełne obciążenie. Pozwala na to PN-EN 1991-1-1, 6.3.1.2(10)."><span>Mniejsze użytkowe, bo strop ma {zapis(A, 0)}{'\u202f'}m²</span></Dymek>}
          wartosc={strop.redukcja ?? false} onZmiana={(redukcja) => wybierz({ redukcja })}
        />
      ) : null}
      {r.rodzaj === 'pasmo' ? (
        <>
          <Pole nazwa="Początek" jednostka="m" wartosc={o.x1} miejsca={2} krok={0.05} krokDuzy={0.5} min={0} max={o.x2 - MIN_ODCINEK_M} onZmiana={(x1) => wpisz('x1', { x1 })} />
          <Pole nazwa="Koniec" jednostka="m" wartosc={o.x2} miejsca={2} krok={0.05} krokDuzy={0.5} min={o.x1 + MIN_ODCINEK_M} max={L} onZmiana={(x2) => wpisz('x2', { x2 })} />
        </>
      ) : null}
      <Pole nazwa="Mimośród od osi" jednostka="mm" wartosc={o.mimosrod} miejsca={0} krok={10} min={-5000} max={5000} onZmiana={(mimosrod) => wpisz('mimosrod', { mimosrod })} />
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

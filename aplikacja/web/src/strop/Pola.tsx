import { Fragment, type ReactElement } from 'react';
import { Menu } from '@base-ui/react/menu';
import { ChevronRight, Plus } from 'lucide-react';
import {
  ciezarWarstwy, GOTOWE_STROPY, MATERIALY_WARSTW, OPIS_UZYTKOWANIA, SCIANKI, STROPY_GESTOZEBROWE, UZYTKOWANIA, ZAWARTOSC_STROPU, type GotowyStrop, type Strop, type Warstwa, zGranic } from '@strzemie/silnik';
import css from '../dane/dane.module.css';
import { odmiana } from '../dane/opisy.ts';
import { Liczba, Pole, PoleWyboru, TrescUwagi, Zaznacznik } from '../dane/pola.tsx';
import { liczba, zapis, zJednostka } from '../format.ts';
import { Dodaj, Dymek, NAKLADKA, Przycisk, Segmenty } from '../ui/index.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import wlasne from './strop.module.css';
import type { UwagaStropu } from './uwagi.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWIECEJ_WARSTW = 20;

export const naM2 = (v: number): string => `${zapis(v, 2)}\u202fkN/m²`;

export function ListaUwag({ uwagi }: { uwagi: readonly UwagaStropu[] }) {
  return uwagi.length > 0 ? <ul className={css.uwagi}>{uwagi.map((u) => <TrescUwagi key={u.tresc} u={u} />)}</ul> : null;
}

const NAZWA_GOTOWEGO = { mieszkanie: 'Mieszkanie', biuro: 'Biuro', garaz: 'Garaż', dach: 'Dach' } as const satisfies Record<GotowyStrop, string>;

const OPCJE_GOTOWYCH = GOTOWE_STROPY.map((g) => ({ wartosc: g, etykieta: NAZWA_GOTOWEGO[g] }));

const OPCJE_UZYTKOWANIA = UZYTKOWANIA.map((u) => ({ wartosc: u, etykieta: OPIS_UZYTKOWANIA[u].nazwa, opis: `${liczba(OPIS_UZYTKOWANIA[u].q, 'liniowe')} kN/m²` }));

const OPCJE_SCIANEK = [
  { wartosc: '0', etykieta: 'Nie ma' },
  ...SCIANKI.map((s) => ({ wartosc: String(s.q), etykieta: `${liczba(s.q, 'liniowe')}\u202fkN/m²`, opis: `ściana do ${s.doCiezaru} kN/m` })),
];

const OPARCIA = [{ wartosc: 'pasmo', etykieta: 'Na dwóch bokach' }, { wartosc: 'krzyzowo', etykieta: 'Na czterech' }] as const;

const opcjeScianek = (q: number) => (OPCJE_SCIANEK.some((o) => o.wartosc === String(q)) ? OPCJE_SCIANEK : [...OPCJE_SCIANEK, { wartosc: String(q), etykieta: naM2(q) }]);

const zawartosc = ({ warstwy, uzytkowanie, q, scianki }: (typeof ZAWARTOSC_STROPU)[GotowyStrop]): string => JSON.stringify([warstwy, uzytkowanie, q, scianki]);

const gotowy = (s: Strop): GotowyStrop | '' => GOTOWE_STROPY.find((g) => zawartosc(s) === zawartosc(ZAWARTOSC_STROPU[g])) ?? '';

function zakresNormy(u: Strop['uzytkowanie']): string {
  const { zakres: [od, dokad], zalacznikPL } = OPIS_UZYTKOWANIA[u];
  const norma = od === dokad ? `Norma podaje ${liczba(od, 'liniowe')} kN/m².` : `Norma pozwala przyjąć od ${liczba(od, 'liniowe')} do ${liczba(dokad, 'liniowe')} kN/m².`;

  return zalacznikPL === null || od === dokad ? norma : `${norma} Polski załącznik nie pozwala zejść poniżej ${liczba(zalacznikPL, 'liniowe')}.`;
}

type Dopelniacz = 'belki' | 'rygla';

const szerokoscSlowem = (rodzaj: Strop['rozklad']['rodzaj'], podpora: Dopelniacz) => (rodzaj === 'pasmo'
  ? { nazwa: 'Pasmo stropu', opis: `Połowa rozpiętości stropu z jednej strony ${podpora} i połowa z drugiej.` }
  : { nazwa: 'Płyta w poprzek', opis: `Rozpiętość płyty w poprzek ${podpora}. Linie pod kątem 45° z narożników dzielą płytę na trapezy i trójkąty (Concrete Centre, Economic Concrete Frame Elements to Eurocode 2, 8.3.4).` });

export interface ZmianyStropu {
  wpisz: (pole: string, zmiana: Partial<Strop>) => void;
  wybierz: (zmiana: Partial<Strop>) => void;
  onKoniec: () => void;
}

interface PropsWarstwStropu extends ZmianyStropu {
  strop: Strop;
  uwagi: readonly UwagaStropu[];
  warstwyWidoczne: boolean;
  onWarstwy: (widoczne: boolean) => void;
}

export function PolaWarstwStropu({ strop, uwagi, warstwyWidoczne, onWarstwy, wpisz, wybierz, onKoniec }: PropsWarstwStropu) {
  return (
    <>
      <Segmenty nazwa="Gotowy strop" wartosc={gotowy(strop)} opcje={OPCJE_GOTOWYCH} onZmiana={(g) => { if (g) wybierz(ZAWARTOSC_STROPU[g]); }} />
      <Warstwy
        warstwy={strop.warstwy} uwagi={uwagi} otwarte={warstwyWidoczne} onOtwarte={onWarstwy} onKoniec={onKoniec}
        onWpisz={(i, warstwy) => wpisz(`warstwa${i}`, { warstwy })} onWybierz={(warstwy) => wybierz({ warstwy })}
      />
    </>
  );
}

export function PolaUzytkowania({ strop, wpisz, wybierz, onKoniec }: ZmianyStropu & { strop: Strop }) {
  return (
    <>
      <PoleWyboru nazwa="Pomieszczenie" wartosc={strop.uzytkowanie} opcje={OPCJE_UZYTKOWANIA} onZmiana={(uzytkowanie) => wybierz({ uzytkowanie, q: OPIS_UZYTKOWANIA[uzytkowanie].q })} />
      <Pole
        nazwa={<Dymek tresc={zakresNormy(strop.uzytkowanie)}><span>Użytkowe</span></Dymek>} jednostka="kN/m²" wartosc={strop.q} miejsca={2} krok={0.5} {...zGranic('naStropie')}
        onZmiana={(q) => wpisz('q', { q })} onKoniec={onKoniec}
      />
      <PoleWyboru nazwa="Lekkie ścianki" wartosc={String(strop.scianki)} opcje={opcjeScianek(strop.scianki)} onZmiana={(v) => wybierz({ scianki: Number(v) })} />
    </>
  );
}

export function PolaStropu({ podpora, ...reszta }: PropsWarstwStropu & { podpora: Dopelniacz }) {
  const { strop: { rozklad: r }, wpisz, wybierz, onKoniec } = reszta;
  const szerokosc = szerokoscSlowem(r.rodzaj, podpora);

  return (
    <>
      <PolaWarstwStropu {...reszta} />
      <PolaUzytkowania {...reszta} />
      <Pole
        nazwa={<Dymek tresc={szerokosc.opis}><span>{szerokosc.nazwa}</span></Dymek>} jednostka="m" wartosc={r.szerokosc} miejsca={2} krok={0.1} krokDuzy={1} {...zGranic('szerokoscStropu')}
        onZmiana={(v) => wpisz('szerokosc', { rozklad: { ...r, szerokosc: v } })} onKoniec={onKoniec}
      />
      {r.rodzaj === 'krzyzowo' ? <Zaznacznik nazwa="Taka sama płyta z drugiej strony" wartosc={r.obustronnie} onZmiana={(obustronnie) => wybierz({ rozklad: { ...r, obustronnie } })} /> : null}
    </>
  );
}

export function WyborOparcia({ strop: { rozklad: { rodzaj, szerokosc } }, wybierz }: { strop: Strop } & Pick<ZmianyStropu, 'wybierz'>) {
  return (
    <PoleWyboru
      nazwa="Płyta oparta" wartosc={rodzaj} opcje={OPARCIA}
      onZmiana={(nowy) => wybierz({ rozklad: nowy === 'pasmo' ? { rodzaj: nowy, szerokosc } : { rodzaj: nowy, szerokosc, obustronnie: true } })}
    />
  );
}

export function MniejszeUzytkowe({ strop, powierzchnia, wybierz }: { strop: Strop; powierzchnia: number } & Pick<ZmianyStropu, 'wybierz'>) {
  return (
    <Zaznacznik
      nazwa={<Dymek tresc="Na dużej powierzchni rzadko wszędzie naraz jest pełne obciążenie. Pozwala na to PN-EN 1991-1-1, 6.3.1.2(10)."><span>Mniejsze użytkowe, bo strop ma {zapis(powierzchnia, 0)}{'\u202f'}m²</span></Dymek>}
      wartosc={strop.redukcja ?? false} onZmiana={(redukcja) => wybierz({ redukcja })}
    />
  );
}

const INNA: Warstwa = { nazwa: 'Inna warstwa', g: 1 };

const DO_WYBORU: readonly (readonly Warstwa[])[] = [MATERIALY_WARSTW, STROPY_GESTOZEBROWE, [INNA]];

const DO_WYBORU_NA_PLYCIE: readonly (readonly Warstwa[])[] = [MATERIALY_WARSTW.filter(({ nazwa }) => nazwa !== 'Żelbet'), [INNA]];

interface PropsWarstw {
  nazwa?: string;
  razem?: string;
  naPlycie?: boolean;
  warstwy: readonly Warstwa[];
  uwagi: readonly UwagaStropu[];
  otwarte: boolean;
  onOtwarte: (o: boolean) => void;
  onWpisz: (nr: number, w: Warstwa[]) => void;
  onWybierz: (w: Warstwa[]) => void;
  onKoniec: () => void;
}

export function Warstwy({ nazwa = 'Warstwy', razem, naPlycie = false, warstwy, uwagi, otwarte, onOtwarte, onWpisz, onWybierz, onKoniec }: PropsWarstw) {
  const zamien = (i: number, w: Warstwa) => warstwy.map((v, j) => (j === i ? w : v));
  const grubosc = warstwy.reduce((suma, w) => suma + ('grubosc' in w ? w.grubosc : 0), 0);
  const listy = naPlycie ? DO_WYBORU_NA_PLYCIE : DO_WYBORU;
  const ile = `${warstwy.length} ${odmiana(warstwy.length, 'warstwa', 'warstwy', 'warstw')}`;

  return (
    <Zwijane.Calosc open={otwarte} onOpenChange={onOtwarte}>
      <Zwijane.Naglowek className={wlasne.warstwy}>
        <span className={wlasne.nazwa}>{nazwa}</span>
        <ChevronRight size={16} />
        <span className={wlasne.zwiniete}>{razem ?? (warstwy.every((w) => 'grubosc' in w) && grubosc > 0 ? zJednostka(grubosc, 'wymiar') : ile)}</span>
        <span className={wlasne.rozwiniete}>kN/m²</span>
      </Zwijane.Naglowek>
      <Zwijane.Tresc className={wlasne.panelWarstw}>
        <ul className={css.lista} aria-label={naPlycie ? nazwa : 'Warstwy stropu'}>
          {warstwy.map((w, i) => (
            <li key={i} className={css.wiersz}>
              <MenuWarstw
                listy={listy}
                przycisk={<button type="button" className={wlasne.material}>{w.nazwa}</button>}
                onUsun={() => onWybierz(warstwy.filter((_, j) => j !== i))}
                onWybierz={(nowa) => onWybierz(zamien(i, 'grubosc' in nowa && 'grubosc' in w ? { ...nowa, grubosc: w.grubosc } : nowa))}
              />
              {'grubosc' in w ? (
                <>
                  <div className={wlasne.grubosc}>
                    <Liczba nazwa={`${w.nazwa}, grubość`} jednostka="mm" wartosc={w.grubosc} miejsca={0} krok={5} krokDuzy={10} {...zGranic('warstwa')} onZmiana={(v) => onWpisz(i, zamien(i, { ...w, grubosc: v }))} onKoniec={onKoniec} />
                  </div>
                  <span className={`${css.wynik} ${wlasne.ciezar}`}>{zapis(ciezarWarstwy(w), 2)}</span>
                </>
              ) : (
                <div className={wlasne.ciezarWpisany}>
                  <Liczba nazwa={`${w.nazwa}, ciężar`} jednostka="kN/m²" bezJednostki wartosc={w.g} miejsca={2} krok={0.1} {...zGranic('naStropie')} onZmiana={(g) => onWpisz(i, zamien(i, { ...w, g }))} onKoniec={onKoniec} />
                </div>
              )}
              <ListaUwag uwagi={uwagi.filter((u) => u.warstwa === i)} />
            </li>
          ))}
        </ul>
        {razem === undefined ? null : <p className={wlasne.razem}><span>Razem</span><span className={css.wynik}>{razem}</span></p>}
        {warstwy.length < NAJWIECEJ_WARSTW ? <MenuWarstw listy={listy} przycisk={<Przycisk znak={Plus} rozwija><Dodaj />Warstwa</Przycisk>} onWybierz={(w) => onWybierz([...warstwy, w])} /> : null}
      </Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}

function MenuWarstw({ listy, przycisk, onWybierz, onUsun }: { listy: readonly (readonly Warstwa[])[]; przycisk: ReactElement; onWybierz: (w: Warstwa) => void; onUsun?: () => void }) {
  const lista = (warstwy: readonly Warstwa[]) => warstwy.map((w) => <Menu.Item key={w.nazwa} className={NAKLADKA.pozycja} onClick={() => onWybierz({ ...w })}>{w.nazwa}</Menu.Item>);

  return (
    <Menu.Root>
      <Menu.Trigger render={przycisk} />
      <Menu.Portal>
        <Menu.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={4} align="start">
          <Menu.Popup className={`${NAKLADKA.menu} ${wlasne.menu}`}>
            {onUsun ? <><Menu.Item className={NAKLADKA.pozycja} onClick={onUsun}>Usuń warstwę</Menu.Item><div className={NAKLADKA.przerwa} /></> : null}
            {listy.map((warstwy, i) => <Fragment key={wymagane(warstwy[0], 'warstwa').nazwa}>{i > 0 ? <div className={NAKLADKA.przerwa} /> : null}{lista(warstwy)}</Fragment>)}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

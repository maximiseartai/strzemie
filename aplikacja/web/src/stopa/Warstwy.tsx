import { GRUNTY, KONSOLIDACJA, maTablice, nazwaStanu, odczytajZTablic, RODZAJE_GRUNTU, WILGOTNOSC, zTablic, type ProfilGruntu, type RodzajGruntu, type WarstwaGruntu } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';

import { zmienUklad } from '../stan/uklad.ts';
import { Dodaj, Przycisk } from '../ui/index.tsx';
import { PoleUkladu, PoleWyboruUkladu, ZaznacznikUkladu } from '../uklad/Pola.tsx';

import { Probka } from './Desen.tsx';
import { dodajWarstwe, nowaWarstwa, ustawStrop, ustawWode, usunWarstwe, zakresStropu, zasiegWarstwy, zmienWarstwe } from './profil.ts';
import css from './profil.module.css';
import { ustaw, useStopa } from './stan.ts';

const OPCJE = RODZAJE_GRUNTU.map((rodzaj) => ({ wartosc: rodzaj, etykieta: `${GRUNTY[rodzaj].nazwa}, ${GRUNTY[rodzaj].skrot}` }));

type Nieobowiazkowa = 'M0' | 'M' | 'cu' | 'ciezarPodWoda' | 'wodaUstabilizowana';

interface OpisPola {
  readonly klucz: Nieobowiazkowa;
  readonly pytanie: string;
  readonly nazwa: string;
  readonly jednostka: string;
  readonly od: number;
  readonly krok: number;
  readonly domyslnie: (warstwa: WarstwaGruntu) => number;
}

const NIEOBOWIAZKOWE: readonly OpisPola[] = [
  { klucz: 'M0', pytanie: 'Znam moduł M₀', nazwa: 'Moduł pierwotny M₀', jednostka: 'MPa', od: 0.1, krok: 1, domyslnie: ({ rodzaj, strop }) => nowaWarstwa(rodzaj, strop).M0! },
  { klucz: 'M', pytanie: 'Znam moduł wtórny', nazwa: 'Moduł wtórny M', jednostka: 'MPa', od: 0.1, krok: 1, domyslnie: ({ rodzaj, strop, M0 }) => nowaWarstwa(rodzaj, strop).M ?? M0! },
  { klucz: 'ciezarPodWoda', pytanie: 'Znam ciężar pod wodą', nazwa: 'Ciężar pod wodą γ′', jednostka: 'kN/m³', od: 1, krok: 0.1, domyslnie: ({ ciezar }) => Math.round((ciezar - 9.81) * 10) / 10 },
  { klucz: 'cu', pytanie: 'Sprawdź bez odpływu', nazwa: 'Wytrzymałość bez odpływu', jednostka: 'kPa', od: 1, krok: 5, domyslnie: () => 60 },
  { klucz: 'wodaUstabilizowana', pytanie: 'Woda pod ciśnieniem', nazwa: 'Ustabilizowana na', jednostka: 'm', od: -10, krok: 0.1, domyslnie: ({ strop }) => Math.round(strop * 5) / 10 },
];

const NAJWIEKSZE: Partial<Record<Nieobowiazkowa, number>> = { cu: 1000, M0: 1000, M: 1000 };

const BEZ_CISNIENIA = NIEOBOWIAZKOWE.filter(({ klucz }) => klucz !== 'wodaUstabilizowana');

const jakoOpcje = <T extends string>(nazwy: Readonly<Record<T, string>>) => (Object.keys(nazwy) as T[]).map((wartosc) => ({ wartosc, etykieta: nazwy[wartosc] }));

const GRUPY = jakoOpcje(KONSOLIDACJA);

const WILGOTNOSCI = jakoOpcje(WILGOTNOSC);

function naRodzaj(warstwa: WarstwaGruntu, rodzaj: RodzajGruntu): WarstwaGruntu {
  const nowa = nowaWarstwa(rodzaj, warstwa.strop);
  const tenSamStan = GRUNTY[rodzaj].spoisty === GRUNTY[warstwa.rodzaj].spoisty && maTablice(rodzaj) && warstwa.stan !== undefined;
  const { wodaUstabilizowana } = warstwa;

  return { ...(tenSamStan ? odczytajZTablic({ ...nowa, stan: warstwa.stan }) : nowa), ...(wodaUstabilizowana === undefined ? null : { wodaUstabilizowana }) };
}

function CechaWiodaca({ warstwa, nr }: { warstwa: WarstwaGruntu; nr: number }) {
  const { rodzaj, stan } = warstwa;

  if (!maTablice(rodzaj)) return null;

  const { spoisty } = GRUNTY[rodzaj];
  const zmien = (zmiana: Partial<WarstwaGruntu>) => (u: Uklad): Uklad => zmienWarstwe(u, nr, (w) => odczytajZTablic({ ...w, ...zmiana }));

  if (stan === undefined) return <ZaznacznikUkladu nazwa={spoisty ? 'Znam IL' : 'Znam ID'} wartosc={false} onZmiana={() => zmienUklad((u) => zmienWarstwe(u, nr, (w) => ({ ...nowaWarstwa(rodzaj, w.strop), ...(w.wodaUstabilizowana === undefined ? null : { wodaUstabilizowana: w.wodaUstabilizowana }) })))} />;

  return (
    <>
      <PoleUkladu nazwa={spoisty ? 'Plastyczność IL' : 'Zagęszczenie ID'} jednostka="" krok={0.05} miejsca={2} min={spoisty ? -0.5 : 0} max={1} wartosc={stan} zmien={(u, v) => zmien({ stan: v })(u)} />
      {spoisty
        ? <PoleWyboruUkladu nazwa="Pochodzenie" wartosc={warstwa.konsolidacja ?? 'C'} opcje={GRUPY} onZmiana={(konsolidacja) => zmienUklad(zmien({ konsolidacja }))} />
        : <PoleWyboruUkladu nazwa="Wilgotność" wartosc={warstwa.wilgotnosc ?? 'wilgotny'} opcje={WILGOTNOSCI} onZmiana={(wilgotnosc) => zmienUklad(zmien({ wilgotnosc }))} />}
      <p className={css.skad}>{zTablic(warstwa) === null ? 'Parametry wpisane ręcznie.' : `${nazwaStanu(warstwa)!.replace(/^./, (z) => z.toLocaleUpperCase('pl'))}. Parametry z PN-81.`}</p>
    </>
  );
}

function przelacz(warstwa: WarstwaGruntu, { klucz, domyslnie }: OpisPola, tak: boolean): WarstwaGruntu {
  const { [klucz]: _, ...bez } = warstwa;

  return tak ? { ...bez, [klucz]: domyslnie(warstwa) } : bez;
}

function PolaWarstwy({ profil, nr }: { profil: ProfilGruntu; nr: number }) {
  const warstwa = profil.warstwy[nr]!;
  const [od, dokad] = zakresStropu(profil, nr);
  const liczba = (klucz: 'ciezar' | 'fi' | 'c' | Nieobowiazkowa) => (u: Uklad, wartosc: number): Uklad => zmienWarstwe(u, nr, (w) => ({ ...w, [klucz]: wartosc }));

  return (
    <>
      <PoleWyboruUkladu nazwa="Rodzaj gruntu" wartosc={warstwa.rodzaj} opcje={OPCJE} onZmiana={(rodzaj) => zmienUklad((u) => zmienWarstwe(u, nr, (w) => naRodzaj(w, rodzaj)))} />
      <CechaWiodaca warstwa={warstwa} nr={nr} />
      {nr === 0 ? null : <PoleUkladu nazwa="Od terenu" jednostka="m" krok={0.1} miejsca={2} min={od} max={dokad} wartosc={warstwa.strop} zmien={(u, strop) => ustawStrop(u, nr, strop)} />}
      <PoleUkladu nazwa="Ciężar γ" jednostka="kN/m³" krok={0.5} miejsca={1} min={5} max={30} wartosc={warstwa.ciezar} zmien={liczba('ciezar')} />
      <PoleUkladu nazwa="Kąt tarcia φ′" jednostka="°" krok={1} miejsca={1} min={1} max={50} wartosc={warstwa.fi} zmien={liczba('fi')} />
      <PoleUkladu nazwa="Spójność c′" jednostka="kPa" krok={1} miejsca={1} min={0} max={500} wartosc={warstwa.c} zmien={liczba('c')} />
      {(nr === 0 ? BEZ_CISNIENIA : NIEOBOWIAZKOWE).map((pole) => (
        <div key={pole.klucz} className={css.nieobowiazkowe}>
          <ZaznacznikUkladu nazwa={pole.pytanie} wartosc={warstwa[pole.klucz] !== undefined} onZmiana={(tak) => zmienUklad((u) => zmienWarstwe(u, nr, (w) => przelacz(w, pole, tak)))} />
          {warstwa[pole.klucz] === undefined ? null : <PoleUkladu nazwa={pole.nazwa} jednostka={pole.jednostka} krok={pole.krok} miejsca={2} min={pole.od} max={NAJWIEKSZE[pole.klucz] ?? 50} wartosc={warstwa[pole.klucz]!} zmien={liczba(pole.klucz)} />}
        </div>
      ))}
    </>
  );
}

function Warstwa({ profil, nr, otwarta }: { profil: ProfilGruntu; nr: number; otwarta: boolean }) {
  const { nazwa } = GRUNTY[profil.warstwy[nr]!.rodzaj];

  return (
    <section className={css.warstwa} aria-label={`${nazwa}, ${zasiegWarstwy(profil, nr)}`}>
      <div className={css.naglowek}>
        <button type="button" className={css.przelacznik} aria-expanded={otwarta} onClick={() => ustaw({ warstwa: otwarta ? null : nr })}>
          <Probka rodzaj={profil.warstwy[nr]!.rodzaj} />
          <span>{nazwa}</span>
          <span className={css.zasieg}>{zasiegWarstwy(profil, nr)}</span>
          <ChevronDown size={16} aria-hidden />
        </button>
        {otwarta && profil.warstwy.length > 1 ? <Przycisk znak={Trash2} ikona={`Usuń: ${nazwa}`} onClick={() => { ustaw({ warstwa: null }); zmienUklad((u) => usunWarstwe(u, nr)); }} /> : null}
      </div>
      {otwarta ? <PolaWarstwy profil={profil} nr={nr} /> : null}
    </section>
  );
}

export function Warstwy({ profil }: { profil: ProfilGruntu }) {
  const otwarta = useStopa((s) => s.warstwa);
  const { woda, warstwy } = profil;

  return (
    <>
      {warstwy.map((warstwa, nr) => <Warstwa key={`${nr}-${warstwa.rodzaj}`} profil={profil} nr={nr} otwarta={otwarta === nr} />)}
      <Przycisk znak={Plus} onClick={() => { ustaw({ warstwa: warstwy.length }); zmienUklad(dodajWarstwe); }}><Dodaj />Warstwa niżej</Przycisk>
      <ZaznacznikUkladu nazwa="Woda gruntowa" wartosc={woda !== undefined} onZmiana={(tak) => zmienUklad((u) => ustawWode(u, tak ? 1.5 : undefined))} />
      {woda === undefined ? null : <PoleUkladu nazwa="Od terenu do wody" jednostka="m" krok={0.1} miejsca={2} min={0} max={50} wartosc={woda} zmien={ustawWode} />}
    </>
  );
}

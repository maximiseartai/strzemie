import { useState, type ReactNode } from 'react';
import { Layers, Users } from 'lucide-react';
import { profileSerii, SERIE, zbierzStrop, type Strop } from '@strzemie/silnik';
import { elementStalowy, profilBelki, rozpietoscBelki, stropBelki, ustawProfilBelki, ustawRozpietoscBelki, ustawRozstawBelek, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import { najblizszyWSerii, seriaProfilu } from '@strzemie/edycja/profil-stalowy';
import { ulozStrop } from '@strzemie/edycja/warstwy-rygla';
import { SERIE_BELEK, type GatunekStali, type SeriaBelek } from '@strzemie/stal';
import { GRANICE_BELKI_STALOWEJ, type Uklad } from '@strzemie/uklady';
import { zapis, zJednostka } from '../format.ts';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { ListaUwag, PolaUzytkowania, PolaWarstwStropu, type ZmianyStropu } from '../strop/Pola.tsx';
import { uwagiStropu } from '../strop/uwagi.ts';
import { PoleUkladu, PoleWyboruUkladu, Wiersz } from '../uklad/Pola.tsx';
import type { Znak } from '../ui/znaki.tsx';
import { KLAWISZ, otworzGrupe } from './klawisze.ts';
import { useStal, type Grupa } from './stan.ts';

const GATUNKI = { S235: 'S235', S275: 'S275', S355: 'S355', S420: 'S420', S460: 'S460' } as const satisfies Record<GatunekStali, GatunekStali>;

const OPCJE_GATUNKOW = Object.values(GATUNKI).map((g) => ({ wartosc: g, etykieta: g }));

const OPCJE_SERII = SERIE_BELEK.map((id) => ({ wartosc: id, etykieta: SERIE[id].przedrostek, opis: SERIE[id].nazwa }));

const zakres = (co: 'rozpietosc' | 'rozstaw') => ({ min: GRANICE_BELKI_STALOWEJ[co][0], max: GRANICE_BELKI_STALOWEJ[co][1] });

const naM2 = (v: number): string => `${zapis(v, 2)}\u202fkN/m²`;

type GrupaDanychStali = Exclude<Grupa, 'warunki'>;

export function WierszStali({ grupa, znak, nazwa, streszczenie, uwag = 0, children }: { grupa: GrupaDanychStali; znak: Znak; nazwa: string; streszczenie: string; uwag?: number; children: ReactNode }) {
  const otwarty = useStal((s) => s.otwarte === grupa);

  return <Wiersz znak={znak} nazwa={nazwa} streszczenie={streszczenie} uwag={uwag} klawisz={KLAWISZ[grupa]} otwarty={otwarty} onZmiana={(tak) => otworzGrupe(tak ? grupa : null)}>{children}</Wiersz>;
}

export const PoleGatunku = ({ gatunek, onZmiana }: { gatunek: GatunekStali; onZmiana: (gatunek: GatunekStali) => void }) => <PoleWyboruUkladu nazwa="Gatunek" wartosc={gatunek} opcje={OPCJE_GATUNKOW} onZmiana={onZmiana} />;

export function DaneBelki({ u }: { u: Uklad }) {
  const { gatunek } = elementStalowy(u);
  const strop = stropBelki(u);
  const [L, profil] = [rozpietoscBelki(u), profilBelki(u)];
  const seria = SERIE_BELEK.find((s) => s === seriaProfilu(profil))!;

  return (
    <div>
      <WierszStali grupa="rozpietosc" znak={ZNAK_GRUPY.belka} nazwa="Rozpiętość" streszczenie={strop ? `${zJednostka(L, 'polozenie')} co ${zJednostka(strop.rozklad.szerokosc, 'polozenie')}` : zJednostka(L, 'polozenie')}>
        <PoleUkladu nazwa="Rozpiętość" jednostka="m" wartosc={L} miejsca={2} {...zakres('rozpietosc')} zmien={ustawRozpietoscBelki} />
        {strop ? <PoleUkladu nazwa="Rozstaw belek" jednostka="m" wartosc={strop.rozklad.szerokosc} miejsca={2} {...zakres('rozstaw')} zmien={(q, a) => ustawRozstawBelek(q, strop, a)} /> : null}
      </WierszStali>
      {strop ? <WierszeStropu strop={strop} L={L} /> : null}
      <WierszStali grupa="profil" znak={ZNAK_GRUPY.przekroj} nazwa="Profil" streszczenie={profil}>
        <PoleWyboruUkladu nazwa="Rodzaj" wartosc={seria} opcje={OPCJE_SERII} onZmiana={(nowa: SeriaBelek) => zmienUklad((q) => ustawProfilBelki(q, najblizszyWSerii(profil, nowa)))} />
        <PoleWyboruUkladu nazwa="Profil" wartosc={profil} opcje={profileSerii(seria).map(({ nazwa }) => ({ wartosc: nazwa, etykieta: nazwa }))} onZmiana={(nazwa) => zmienUklad((q) => ustawProfilBelki(q, nazwa))} />
      </WierszStali>
      <WierszStali grupa="stal" znak={ZNAK_GRUPY.materialy} nazwa="Stal" streszczenie={gatunek}>
        <PoleGatunku gatunek={gatunek} onZmiana={(g) => zmienUklad((q) => zmienElementStalowy(q, { gatunek: g }))} />
      </WierszStali>
    </div>
  );
}

function WierszeStropu({ strop, L }: { strop: Strop; L: number }) {
  const [warstwyWidoczne, pokazWarstwy] = useState(true);
  const uwagi = uwagiStropu(strop, null);
  const { g, q } = zbierzStrop(strop, { dlugosc: L, podpory: [] });
  const zmien = (zmiana: Partial<Strop>) => (stary: Uklad) => ulozStrop(stary, { ...strop, ...zmiana });
  const zmiany: ZmianyStropu = { wpisz: (pole, zmiana) => zmienUklad(zmien(zmiana), `strop:${pole}`), wybierz: (zmiana) => zmienUklad(zmien(zmiana)), onKoniec: zakonczGestUkladu };

  return (
    <>
      <WierszStali grupa="strop" znak={Layers} nazwa="Strop" streszczenie={naM2(g)} uwag={uwagi.length}>
        <PolaWarstwStropu strop={strop} uwagi={uwagi} warstwyWidoczne={warstwyWidoczne} onWarstwy={pokazWarstwy} {...zmiany} />
        <ListaUwag uwagi={warstwyWidoczne ? uwagi.filter((v) => v.warstwa === null) : uwagi} />
      </WierszStali>
      <WierszStali grupa="uzytkowe" znak={Users} nazwa="Użytkowe" streszczenie={naM2(q)}>
        <PolaUzytkowania strop={strop} {...zmiany} />
      </WierszStali>
    </>
  );
}

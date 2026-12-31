import { useState } from 'react';
import { Calculator, Layers, Trash2, UnfoldHorizontal } from 'lucide-react';
import { alfaA, powierzchniaStropu, type Strop } from '@strzemie/silnik';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import css from '../dane/dane.module.css';
import { Wiecej } from '../dane/pola.tsx';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { ListaUwag, MniejszeUzytkowe, PolaStropu, WyborOparcia } from '../strop/Pola.tsx';
import { rachunek } from '../strop/rachunek.ts';
import wlasne from '../strop/strop.module.css';
import { uwagiStropu, type Niosacy } from '../strop/uwagi.ts';
import { Dodaj, Dymek, Przycisk, Przyciski } from '../ui/index.tsx';
import { polozObciazenie } from './gesty.ts';
import { usunZaznaczone } from './klawisze.ts';
import { materialPreta } from '@strzemie/edycja/material';
import { maCiezar, pret, zmienObciazenie } from '@strzemie/edycja/uklad';
import { PoleUkladu } from './Pola.tsx';
import { belkaNaCiagu } from '@strzemie/edycja/stropy-ramy';
import { ciagiPodStropem, czescStropuSlowem, dodajStropRamie, obciazeniaStropuRamy, pozostaleRygleNaPoziomie, ryglePodStropem, stropZgodny, ulozStrop } from '@strzemie/edycja/warstwy-rygla';

const zWielkiej = (tekst: string): string => `${tekst.charAt(0).toUpperCase()}${tekst.slice(1)}`;

export function DodajStropRamie({ u, rygle }: { u: Uklad; rygle: readonly string[] }) {
  return (
    <Dymek tresc="Liczy obciążenie rygla z warstw stropu i z tego, co na nim stoi.">
      <Przycisk znak={Layers} onClick={() => polozObciazenie(dodajStropRamie(u, rygle))}><Dodaj />Strop</Przycisk>
    </Dymek>
  );
}

function niosacyRygiel(u: Uklad, id: string): Niosacy | null {
  const p = pret(u, id);
  const przekroj = u.przekroje.find((q) => q.id === p.przekroj);
  const material = materialPreta(u, p);

  return przekroj?.rodzaj === 'ksztalt' && material?.rodzaj === 'beton' ? { przekroj: przekroj.ksztalt, ciezarWlasny: maCiezar(u), materialy: { ciezar: material.ciezar } } : null;
}

interface PropsStropu {
  u: Uklad;
  strop: Strop;
  wskazane: ObciazenieUkladu;
  gdzie: string;
}

function NaTymRyglu({ wskazane: o, gdzie }: Pick<PropsStropu, 'wskazane' | 'gdzie'>) {
  const czesc = czescStropuSlowem(o);

  if (o.rodzaj !== 'liniowe' || o.q1 !== o.q2 || czesc === null) return null;

  return <PoleUkladu nazwa={`${zWielkiej(czesc)}, ${gdzie}`} jednostka="kN/m" krok={1} wartosc={o.q1} zmien={(q, v) => zmienObciazenie(q, o.id, (s) => (s.rodzaj === 'liniowe' ? { ...s, q1: v, q2: v } : s))} />;
}

export function StropRygla({ u, strop, wskazane, gdzie }: PropsStropu) {
  const [warstwyWidoczne, pokazWarstwy] = useState(false);
  const rygle = ryglePodStropem(u, strop.id);
  const obok = pozostaleRygleNaPoziomie(u, rygle);
  const [ciag] = ciagiPodStropem(u, strop.id);
  const belka = belkaNaCiagu(u, ciag!);
  const uwagi = uwagiStropu(strop, niosacyRygiel(u, rygle[0]!));
  const powierzchnia = powierzchniaStropu(strop, belka);
  const zmien = (zmiana: Partial<Strop>) => (q: Uklad) => ulozStrop(q, { ...strop, ...zmiana });
  const wybierz = (zmiana: Partial<Strop>) => zmienUklad(zmien(zmiana));

  return (
    <>
      <PolaStropu
        strop={strop} uwagi={uwagi} podpora="rygla" warstwyWidoczne={warstwyWidoczne} onWarstwy={pokazWarstwy}
        wpisz={(pole, zmiana) => zmienUklad(zmien(zmiana), `strop:${strop.id}:${pole}`)} wybierz={wybierz} onKoniec={zakonczGestUkladu}
      />
      <dl className={wlasne.rachunek}>
        {rachunek(strop, belka, obciazeniaStropuRamy(u, strop.id)).map((w) => <div key={w.nazwa}><dt>{w.nazwa}</dt><dd>{w.dzialanie}</dd><dd className={css.wynik}>{w.wynik}</dd></div>)}
      </dl>
      <NaTymRyglu wskazane={wskazane} gdzie={gdzie} />
      <ListaUwag uwagi={warstwyWidoczne ? uwagi.filter((v) => v.warstwa === null) : uwagi} />
      {stropZgodny(u, strop) ? null : <div className={css.wartosc}><span>Rygiel ma inne wartości</span><Przycisk znak={Calculator} onClick={() => wybierz({})}>Weź z rachunku</Przycisk></div>}
      <Wiecej nazwa="Oparcie płyty" pola={[]}>
        <WyborOparcia strop={strop} wybierz={wybierz} />
        {alfaA(strop.uzytkowanie, powierzchnia) < 1 || strop.redukcja ? <MniejszeUzytkowe strop={strop} powierzchnia={powierzchnia} wybierz={wybierz} /> : null}
      </Wiecej>
      <p>Leży na {rygle.length === 1 ? 'ryglu' : 'ryglach'} {rygle.join(', ')}.</p>
      <Przyciski>
        {obok.length > 0 ? <Przycisk znak={UnfoldHorizontal} onClick={() => zmienUklad((q) => ulozStrop(q, strop, [...ciagiPodStropem(q, strop.id), ...obok.map((id) => [id])]))}>Na cały poziom</Przycisk> : null}
        <Przycisk znak={Trash2} onClick={usunZaznaczone}>Usuń strop</Przycisk>
      </Przyciski>
    </>
  );
}

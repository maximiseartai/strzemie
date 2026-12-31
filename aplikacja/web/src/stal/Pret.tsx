import { useEffect } from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { elementStaliPreta, NAJWIECEJ_STEZEN, rownoRozstawione, ustawStalPreta, wynikPretaStalowego, zeStala, type ZmianaStali } from '@strzemie/edycja/belka-stalowa';
import { jestProfilem } from '@strzemie/edycja/profil-stalowy';
import { dlugoscCiagu, nazwaPoRoli, pret, rola, ustawProfil, type Rola } from '@strzemie/edycja/uklad';
import type { ElementBelkaStalowa, KtoTrzymaPasUkladu, Pret, Uklad, WynikBelkiStalowej } from '@strzemie/uklady';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { useDroga } from '../droga/stan.ts';
import { zJednostka } from '../format.ts';
import { Granica } from '../powloka/Granica.tsx';
import { PanelElementu } from '../powloka/Ostrzezenia.tsx';
import { ZPaskami, type ZakladkaPaska } from '../powloka/Paski.tsx';
import { pretStalowyNaEkranie, useUklad, zamknijElement, zmienUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { PoleUkladu } from '../uklad/Pola.tsx';
import { nazwaKsztaltuPreta } from '../uklad/nazwy-przekrojow.ts';
import { PolaProfilu } from '../uklad/WyborProfilu.tsx';
import { Przycisk, Pusto, Segmenty } from '../ui/index.tsx';
import { PoleGatunku, WierszStali } from './Dane.tsx';
import { DrogaStali } from './Droga.tsx';
import { ZdanieZWarunkami } from './Kolumna.tsx';
import { PolaNormy } from './Norma.tsx';
import { Obliczenia } from './Obliczenia.tsx';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';
import cssPowloki from '../powloka/uklad.module.css';
import css from './stal.module.css';

const SZCZEGOLY: readonly ZakladkaPaska[] = [{ id: 'norma', nazwa: 'Norma', Znak: BookOpen, Tresc: NormaPreta }];

interface PretNaEkranie {
  readonly u: Uklad;
  readonly p: Pret;
  readonly element: ElementBelkaStalowa;
}

function otwartyPret(u: Uklad | null, id: string | null): PretNaEkranie | null {
  const element = u && id !== null ? elementStaliPreta(u, id) : null;

  return u && id !== null && element ? { u, p: pret(u, id), element } : null;
}

const zmienStal = ({ prety }: ElementBelkaStalowa) => (u: Uklad, zmiana: ZmianaStali): Uklad => ustawStalPreta(u, prety, zmiana);

export function EkranPreta({ u, id }: { u: Uklad; id: string }) {
  const zmienil = useWidok((s) => s.widok !== 'obliczenia');
  const panel = useWidok((s) => s.panel);
  const droga = useDroga((s) => s.otwarta !== null);
  const otwarty = otwartyPret(u, id);

  useEffect(() => { if (zmienil) useWidok.setState({ widok: 'obliczenia' }); }, [zmienil]);
  useEffect(() => { if (panel !== null && panel !== 'norma') useWidok.setState({ panel: 'norma' }); }, [panel]);

  if (!otwarty) return null;
  const { element } = otwarty;
  const w = wynikPretaStalowego(u, element.id);

  return (
    <ZPaskami srodek="dokument" szczegoly={SZCZEGOLY} odpowiedz={<Odpowiedz {...otwarty} w={w} />} dane={droga && w.ok ? <DrogaStali u={zeStala(u, element).u} b={w} /> : <Dane {...otwarty} />}>
      <Granica><div className={cssPowloki.widok}>{w.ok ? <Obliczenia key={element.id} b={w} /> : <Pusto>{w.uwagi.map((q) => q.tresc).join(' ')}</Pusto>}</div></Granica>
    </ZPaskami>
  );
}

function Odpowiedz({ u, p, element, w }: PretNaEkranie & { w: WynikBelkiStalowej }) {
  const nazwa = nazwaPoRoli(u, p);

  return (
    <PanelElementu>
      <div className={cssOdpowiedzi.powrot}><Przycisk znak={ArrowLeft} wariant="cichy" onClick={zamknijElement}>{u.nazwa}</Przycisk></div>
      {w.ok ? <ZdanieZWarunkami b={w} nazwa={nazwa} /> : <h1 className={cssOdpowiedzi.zdanie} data-zle>Nie da się policzyć</h1>}
      {p.praca ? null : <KtoTrzyma element={element} rola={rola(u, p)} />}
    </PanelElementu>
  );
}

const KTO_TRZYMA = [{ wartosc: 'nikt', etykieta: 'Tylko końce' }, { wartosc: 'belki', etykieta: 'Miejscami' }, { wartosc: 'plyta', etykieta: 'Wszędzie' }] as const;

const CO_TRZYMA = { slup: 'słup', rygiel: 'górny pas', pret: 'pręt' } as const satisfies Record<Rola, string>;

const CO_Z_TEGO = { nikt: 'Między końcami pręt może uciec w bok.', plyta: 'Płyta albo obudowa trzyma go na całej długości, więc nie ucieknie w bok.' } as const;

const POCZATEK = 1;

const trzymany = (trzyma: KtoTrzymaPasUkladu['trzyma'], ile = POCZATEK): KtoTrzymaPasUkladu => (trzyma === 'belki' ? { trzyma, czescDlugosci: rownoRozstawione(ile) } : { trzyma });

function KtoTrzyma({ element, rola: jaka }: { element: ElementBelkaStalowa; rola: Rola }) {
  const { gornyPas: pas } = element;
  const zmien = zmienStal(element);
  const pytanie = `Kto trzyma ${CO_TRZYMA[jaka]} z boku?`;

  return (
    <div className={css.pytanie}>
      <h2>{pytanie}</h2>
      <Segmenty nazwa={pytanie.slice(0, -1)} wartosc={pas.trzyma} opcje={KTO_TRZYMA} onZmiana={(kto) => zmienUklad((q) => zmien(q, { gornyPas: trzymany(kto) }))} />
      <div className={css.trzyma}>
        {pas.trzyma === 'belki' ? <PoleUkladu nazwa="W ilu miejscach" jednostka="" krok={1} miejsca={0} min={1} max={NAJWIECEJ_STEZEN} wartosc={pas.czescDlugosci.length} zmien={(q, ile) => zmien(q, { gornyPas: trzymany('belki', ile) })} /> : <p>{CO_Z_TEGO[pas.trzyma]}</p>}
      </div>
    </div>
  );
}

function Dane({ u, p, element }: PretNaEkranie) {
  const przekroj = u.przekroje.find((s) => s.id === p.przekroj);
  const zmien = zmienStal(element);

  return (
    <section className={cssPaska.pasek} aria-label="Dane pręta">
      <WierszStali grupa="profil" znak={ZNAK_GRUPY.przekroj} nazwa="Profil" streszczenie={przekroj ? nazwaKsztaltuPreta(przekroj) : ''}>
        {jestProfilem(przekroj) ? <PolaProfilu profil={przekroj.nazwa} onProfil={(nazwa) => zmienUklad((q) => ustawProfil(q, new Set(element.prety), nazwa))} /> : <p>Ten przekrój zmienia się na rysunku konstrukcji.</p>}
      </WierszStali>
      <WierszStali grupa="stal" znak={ZNAK_GRUPY.materialy} nazwa="Stal" streszczenie={element.gatunek}>
        <PoleGatunku gatunek={element.gatunek} onZmiana={(gatunek) => zmienUklad((q) => zmien(q, { gatunek }))} />
      </WierszStali>
      <p className={cssPaska.podZdaniem}>Długość {zJednostka(dlugoscCiagu(u, element.prety), 'polozenie')}. Siły są z obliczeń całej konstrukcji.</p>
    </section>
  );
}

function NormaPreta() {
  const otwarty = otwartyPret(useUklad((s) => s.uklad), useUklad(pretStalowyNaEkranie));

  return otwarty && <PolaNormy element={otwarty.element} zmien={zmienStal(otwarty.element)} zginanie={otwarty.p.praca ? null : { coLezy: 'Obciążenie leży na', dwieDrogi: null }} />;
}

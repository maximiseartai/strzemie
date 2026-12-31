/**
 * Wszystko, co rusza się samo: przejście ze szkła w beton i pękanie. Czas trzyma pokaz, a nie stan Reacta, więc klatka zmienia tylko
 * liczby na karcie graficznej. Gdy nic się nie dzieje, scena nie rysuje klatek.
 */
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group } from 'three';
import type { Model } from '@strzemie/silnik';
import type { Pokaz } from '../stan/pokaz.ts';
import { useKolysanie, wychylenie } from '../stan/kolysanie.ts';
import { useProjekt } from '../stan/projekt.ts';
import { krzywa } from '../kamera/krzywa.ts';
import { mniejRuchu } from './Kamera.tsx';
import type { Most } from './most.ts';
import { utworzPola } from './pola.ts';
import { utworzRozpad, type MaterialyRozpadu } from './rozpad.ts';
import type { Rysa } from './rysy.ts';
import type { Zasoby } from './shadery.ts';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  most: Most;
  zasoby: Zasoby;
  materialyRozpadu: MaterialyRozpadu;
  model: Model;
  dane: Float32Array<ArrayBuffer>;
  skala: number;
  skalaSkretu: number;
  pelny: boolean;
  pokaz: Pokaz | null;
  /** Belka nie stoi i kołysze się tak, jak pozwalają podpory. */
  mechanizm: boolean;
  rysy: readonly Rysa[];
  podloga: number;
  /** Belka przed pęknięciem. Znika w tej samej klatce, w której pojawiają się kawałki. */
  cala: RefObject<Group | null>;
  zbrojenie: RefObject<Group | null>;
}

/** Tyle samo co otwieranie paneli, `--czas-okno`, s. */
const PRZEJSCIE = 0.24;
/** Jak szybko obraz dochodzi do zadanego wychylenia, s. */
const DOCHODZENIE = 0.08;
/** Pierwsza klatka po bezczynności miałaby przyrost liczony w sekundach, więc dostaje zwykły, s. */
const PIERWSZA_KLATKA = 1 / 60;
/** Na wolnym komputerze film gubi klatki, ale trwa tyle samo. Dłuższa przerwa to już schowana karta, s. */
const NAJDLUZSZA_KLATKA = 0.25;

export function Ruch({ most, zasoby, materialyRozpadu, model, dane, skala, skalaSkretu, pelny, pokaz, mechanizm, rysy, podloga, cala, zbrojenie }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const plotno = useThree((s) => s.gl.domElement);
  const latwo = useMemo(() => krzywa(getComputedStyle(plotno).getPropertyValue('--ease-in-out')), [plotno]);
  const { uniformy: u, pola: tekstura, materialy } = zasoby;

  const rozpad = useMemo(() => pokaz && utworzRozpad(zasoby, materialyRozpadu, model, pokaz.przebieg, pokaz.siatki, wymagane(pokaz.proba.kroki.at(-1), 'krok próby').pola, rysy), [zasoby, materialyRozpadu, model, pokaz, rysy]);
  useEffect(() => () => rozpad?.zwolnij(), [rozpad]);
  useEffect(() => pokaz?.sluchaj(invalidate), [pokaz, invalidate]);
  const kroki = useMemo(() => pokaz && krokiProby(model, pokaz), [model, pokaz]);

  /** Skala i krycie, które widać teraz, i te, od których zaczęło się przejście. */
  const p = useRef({ od: { skala, skret: skalaSkretu, pelny: pelny ? 1 : 0 }, teraz: { skala, skret: skalaSkretu, pelny: pelny ? 1 : 0 }, postep: 1 }).current;
  useLayoutEffect(() => {
    // Rusza z tego, co jest na ekranie, więc da się je zawrócić w połowie.
    p.od = { ...p.teraz };
    p.postep = mniejRuchu() ? 1 : 0;
  }, [p, pelny, skalaSkretu]);

  const kolysanie = useRef({ czas: 0, u: 0 }).current;
  const kolysze = useKolysanie((s) => s.gra);
  // W trakcie przeciągania belka stoi wychylona, bo inaczej uciekałaby spod palca.
  const wReku = useProjekt((s) => s.gest !== null);
  const gra = mechanizm && kolysze && !wReku;
  useLayoutEffect(() => {
    kolysanie.czas = 0;
    kolysanie.u = mechanizm && !kolysze ? 1 : 0;
  }, [kolysanie, mechanizm]);

  const wpisz = (nowe: Float32Array) => {
    if (most.obraz.dane === nowe && tekstura.image.data === nowe) return;
    most.obraz.dane = nowe;
    tekstura.image.data = nowe;
    tekstura.needsUpdate = true;
  };
  const ustaw = () => {
    const e = p.postep === 1 ? 1 : latwo(p.postep);
    const mieszaj = (a: number, b: number) => a + (b - a) * e;
    p.teraz = { skala: mieszaj(p.od.skala, skala), skret: mieszaj(p.od.skret, skalaSkretu), pelny: mieszaj(p.od.pelny, pelny ? 1 : 0) };
    u.uSkala.value = most.obraz.skala = p.teraz.skala * (mechanizm ? kolysanie.u : 1);
    u.uSkret.value = most.obraz.skret = p.teraz.skret;
    u.uPelny.value = p.teraz.pelny;
    // Szkło nie zasłania tego, co za nim. Beton musi, na przykład środnika pod półką, a prętów pod nim nie widać wcale.
    const beton = p.teraz.pelny === 1;
    materialy.betonPrzod.depthWrite = beton;
    if (zbrojenie.current) zbrojenie.current.visible = !beton;

    const wKawalkach = pokaz !== null && rozpad !== null && pokaz.t >= 0;
    u.uRozpad.value = wKawalkach ? 1 : 0;
    most.obraz.rozpad = wKawalkach ? rozpad : null;
    if (cala.current) cala.current.visible = !wKawalkach;
    if (rozpad) rozpad.grupa.visible = wKawalkach;
    if (pokaz && kroki) wpisz(kroki(wKawalkach ? 1 : pokaz.udzial));
    else wpisz(dane);
    if (wKawalkach) rozpad.ustaw(pokaz.t);
    else {
      u.uIleBryl.value = 1;
      wymagane(u.uBryly.value[0], 'wartość dla shadera').set(0, model.projekt.belka.dlugosc, Math.max(...model.geometria.pasma.map((q) => q.b)) / 2000, podloga);
    }
  };
  // Etykiety i trafianie myszą czytają obraz jeszcze przed następną klatką.
  useLayoutEffect(ustaw);

  const plynie = useRef(false);
  useFrame((_, dt) => {
    const krok = Math.min(dt, plynie.current ? NAJDLUZSZA_KLATKA : PIERWSZA_KLATKA);
    if (p.postep < 1) p.postep = Math.min(p.postep + krok / PRZEJSCIE, 1);
    pokaz?.krok(krok);
    let dochodzi = false;
    if (mechanizm) {
      if (gra) kolysanie.czas += 1000 * krok;
      const cel = gra ? wychylenie(kolysanie.czas) : 1;
      // Zatrzymany ruch dochodzi do pełnego wychylenia, a nie urywa się w połowie.
      kolysanie.u = mniejRuchu() ? cel : cel + (kolysanie.u - cel) * Math.exp(-krok / DOCHODZENIE);
      dochodzi = Math.abs(cel - kolysanie.u) > 1e-3;
    }
    ustaw();
    plynie.current = p.postep < 1 || pokaz?.gra === true || gra || dochodzi;
    if (plynie.current) invalidate();
  }, -2);
  return rozpad ? <primitive object={rozpad.grupa} /> : null;
}

/** Belka pod dowolną częścią niszczącego obciążenia. Między krokami próby pola zmieniają się liniowo, więc belka nie ugina się skokami. */
function krokiProby(model: Model, { proba }: Pokaz): (udzial: number) => Float32Array {
  const policzone = new Map<number, Float32Array<ArrayBuffer>>();
  const krok = (k: number) => {
    let t = policzone.get(k);
    if (!t) policzone.set(k, (t = utworzPola(model, wymagane(proba.kroki[k], 'krok próby').pola, null)));
    return t;
  };
  // Dwie tablice na zmianę: po innej tablicy karta graficzna poznaje, że trzeba ją wczytać.
  const posrednie = [new Float32Array(krok(0).length), new Float32Array(krok(0).length)];
  let ostatni = -1;
  return (udzial) => {
    const m = udzial * proba.mnoznikGraniczny;
    const b = proba.kroki.findIndex((q) => q.mnoznik >= m - 1e-9);
    if (b === 0) return krok(0);
    if (b < 0 || udzial >= 1) return krok(proba.kroki.length - 1);
    const [t1, t2] = [krok(b - 1), krok(b)];
    const [m1, m2] = [wymagane(proba.kroki[b - 1], 'krok próby').mnoznik, wymagane(proba.kroki[b], 'krok próby').mnoznik];
    const v = (m - m1) / Math.max(m2 - m1, 1e-12);
    if (m === ostatni) return wymagane(posrednie[0], 'punkt pośredni');
    ostatni = m;
    posrednie.reverse();
    const t = wymagane(posrednie[0], 'punkt pośredni');
    for (let i = 0; i < t.length; i++) t[i] = wymagane(t1[i], 'wartość') + (wymagane(t2[i], 'wartość') - wymagane(t1[i], 'wartość')) * v;
    return t;
  };
}

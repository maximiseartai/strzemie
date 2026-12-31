import { useState } from 'react';
import { RotateCcw, SwatchBook } from 'lucide-react';
import { cechyMaterialu, type Pret, type Uklad } from '@strzemie/uklady';
import { zmienUklad } from '../stan/uklad.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { jestWlasny, materialPreta, nazwaMaterialu, POLA_MATERIALU, zmienMaterial, zwyklyMaterial, zZwyklegoMaterialu } from '@strzemie/edycja/material';
import { PoleUkladu } from './Pola.tsx';
import cssDanych from '../dane/dane.module.css';
import css from './pasek.module.css';

const PO_ZMIANIE_BETONU = 'Inna liczba zrobi z betonu własny materiał. Program poda wtedy siły i ugięcia, a nośności nie sprawdzi.';

export function MaterialPretow({ u, prety, ids }: { u: Uklad; prety: readonly [Pret, ...Pret[]]; ids: ReadonlySet<string> }) {
  const [otwarte, ustawOtwarte] = useState(false);
  const m = materialPreta(u, prety[0]);

  if (!m) return null;
  const rozne = prety.some((p) => p.material !== prety[0].material);
  const nazwa = rozne ? 'różne' : nazwaMaterialu(m);
  const cechy = cechyMaterialu(m);

  return (
    <>
      <div className={cssDanych.poleWyboru}>
        <span className={cssDanych.etykieta} aria-hidden>Materiał</span>
        <Przycisk znak={SwatchBook} rozwija aria-expanded={otwarte} aria-label={`Materiał: ${nazwa}`} onClick={() => ustawOtwarte(!otwarte)}>{nazwa}</Przycisk>
      </div>
      {otwarte ? (
        <>
          {POLA_MATERIALU.map(({ nazwa: pole, jednostka, min, max, wartosc, zmien }) => (
            <PoleUkladu key={pole} nazwa={pole} jednostka={jednostka} krok={1} min={min} max={max} wartosc={wartosc(cechy)} zmien={(s, v) => zmienMaterial(s, ids, (c) => zmien(c, v))} />
          ))}
          {m.rodzaj === 'beton' ? <p className={css.dopisek}>{PO_ZMIANIE_BETONU}</p> : null}
          {jestWlasny(m) ? <Przyciski><Przycisk znak={RotateCcw} onClick={() => zmienUklad((s) => zZwyklegoMaterialu(s, ids))}>Wróć do {m.rodzaj === 'wlasny' && zwyklyMaterial(u, prety[0]).rodzaj === 'beton' ? 'betonu' : 'stali'}</Przycisk></Przyciski> : null}
        </>
      ) : null}
    </>
  );
}

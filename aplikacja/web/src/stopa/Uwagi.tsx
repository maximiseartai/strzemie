import type { Uwaga } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

import cssDanych from '../dane/dane.module.css';
import cssPaska from '../uklad/pasek.module.css';

import { policzona } from './model.ts';

export function Ostrzezenia({ uwagi }: { uwagi: readonly Uwaga[] }) {
  return uwagi.flatMap(({ poziom, tresc }) => (poziom === 'ostrzezenie' ? [<p key={tresc} className={cssPaska.podZdaniem} data-uwaga="">{tresc}</p>] : []));
}

export function UwagiGrupy({ u, pole }: { u: Uklad; pole: 'stopa' | 'grunt' }) {
  const policzone = policzona(u);

  return policzone.ok ? policzone.wynik.uwagi.flatMap((uwaga) => (uwaga.poziom === 'informacja' && uwaga.pole.startsWith(`${pole}.`) ? [<p key={uwaga.tresc} className={cssDanych.dopisek}>{uwaga.tresc}</p>] : [])) : null;
}

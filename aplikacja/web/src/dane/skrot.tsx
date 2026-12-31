/** Długa uwaga o podporze albo przegubie: na ekranie pierwsze zdanie, reszta po kliknięciu. Drukowana notka ma zawsze całość. */
import { useState } from 'react';
import type { Uwaga } from '@strzemie/silnik';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

/** Pierwsze zdanie i reszta. Kropka w liczbie i w numerze punktu normy zdania nie kończy, bo po niej nie ma wielkiej litery. */
export function podzielZdania(tresc: string): [pierwsze: string, reszta: string] {
  const m = /^(.+?[.?!])\s+(?=\p{Lu})(.+)$/su.exec(tresc);
  return m ? [wymagane(m[1], 'wartość'), wymagane(m[2], 'wartość')] : [tresc, ''];
}

/** Błędu nie skracamy, bo mówi, co zrobić, a bez tego belki nie da się policzyć. */
export const doSkrocenia = ({ pole, poziom }: Pick<Uwaga, 'pole' | 'poziom'>): boolean => poziom !== 'blad' && /^belka\.(podpory|przeguby)/.test(pole);

export function Skrot({ tresc }: { tresc: string }) {
  const [cala, ustaw] = useState(false);
  const [pierwsze, reszta] = podzielZdania(tresc);
  if (!reszta) return <Tekst>{tresc}</Tekst>;

  return <><Tekst>{cala ? tresc : pierwsze}</Tekst> <Odnosnik aria-expanded={cala} onClick={() => ustaw(!cala)}>{cala ? 'Mniej' : 'Więcej o tym'}</Odnosnik></>;
}

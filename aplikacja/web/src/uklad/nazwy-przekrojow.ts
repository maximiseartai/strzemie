import type { PrzekrojUkladu } from '@strzemie/uklady';
import { liczba, zJednostka } from '../format.ts';

export const nazwaKsztaltuPreta = (s: PrzekrojUkladu): string => (s.rodzaj === 'kolo' ? `średnica ${zJednostka(s.srednica, 'wymiar')}` : s.rodzaj !== 'ksztalt' ? (s.nazwa ?? 'Własny')
  : s.ksztalt.ksztalt === 'prostokat' ? `${liczba(s.ksztalt.b, 'wymiar')} × ${zJednostka(s.ksztalt.h, 'wymiar')}` : `${s.ksztalt.ksztalt}, ${zJednostka(s.ksztalt.h, 'wymiar')}`);

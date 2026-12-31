import type { DaneStopy, DoborStopy } from '@strzemie/silnik';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import Szukacz from './dobor.worker.ts?worker&inline';

export interface UmowaDoboruStopy {
  readonly pytanie: DaneStopy;
  readonly odpowiedz: DoborStopy;
}

const szukanie = kolejkaWatku<UmowaDoboruStopy>(() => new Szukacz());

const NIEUDANE: DoborStopy = { ok: false, powod: 'Nie udało się znaleźć stopy. Zmień wymiary ręcznie.' };

export const dobierz = (dane: DaneStopy): Promise<DoborStopy> => new Promise((gotowe) => szukanie.zapytaj(Symbol('dobór stopy'), dane, ({ wynik }) => gotowe(wynik ?? NIEUDANE)));

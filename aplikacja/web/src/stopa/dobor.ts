import type { DaneStopy, DoborStopy } from '@strzemie/silnik';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import { poPorazce } from '../stan/porazka.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import Szukacz from './dobor.worker.ts?worker&inline';

export interface UmowaDoboruStopy {
  readonly pytanie: DaneStopy;
  readonly odpowiedz: DoborStopy;
}

const szukanie = kolejkaWatku<UmowaDoboruStopy>(() => new Szukacz());

const nieudany = (powod: PowodPorazki): DoborStopy => ({ ok: false, powod: `Nie udało się znaleźć stopy. ${poPorazce(powod, 'Zmień wymiary ręcznie.')}` });

export const dobierz = (dane: DaneStopy): Promise<DoborStopy> => new Promise((gotowe) => szukanie.zapytaj(Symbol('dobór stopy'), dane, (o) => gotowe(o.stan === 'nieudane' ? nieudany(o.powod) : o.wynik)));

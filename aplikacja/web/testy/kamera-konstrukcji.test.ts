import { policzSily, stropHali } from '@strzemie/strop';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { PUSTA_KARTKA, trojkatyPudla, type Czesc } from '../src/kamera/rownolegla.ts';
import { ogladanaPowierzchnia } from '../src/powierzchnia/kadr.ts';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { ogladanySlup, opis } from '../src/slup/kadr.ts';
import { slupStartowy } from '@strzemie/edycja/slup';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { belkaStalowaNaStart, ustawKtoTrzyma, ustawRozpietoscBelki } from '@strzemie/edycja/belka-stalowa';
import { ogladanaBelka } from '../src/stal/kadr.ts';
import { obrazBelki } from '../src/stal/obraz.ts';
import { wynikBelki } from '../src/stal/wynik.ts';
import { ogladanaStopa } from '../src/stopa/kadr.ts';
import { startowaStopa } from '../src/stopa/model.ts';
import { nowaSkala, obraz } from '../src/stopa/przestrzen.ts';
import { bryly } from '../src/teczka/geometria.ts';
import { ogladanyStrop } from '../src/teczka/widok.ts';
import { sprawdzWlasnosci } from './kamera-wlasnosci.ts';

const katownik: Powierzchnia = {
  ...scianaZOknem(), obrys: [[0, 0], [9, 0], [9, 2], [2, 2], [2, 7], [0, 7]].map(([x, y], i) => ({ id: `n${i}`, x: x!, y: y! })),
  otwory: [{ id: 'kolo', ksztalt: 'kolo', x: 6, y: 1, r: 0.6 }], podpory: [], obciazenia: [],
};

const slup = (telefon: boolean) => {
  const w = wynikSlupa(slupStartowy(), 'slup');

  if (!w.ok) throw new Error('Słup z testu ma się policzyć.');

  return ogladanySlup(opis(w, w.s.wynik.zestawy[0]!, 0, 1, true, true), telefon);
};

const stopa = (telefon: boolean) => {
  const o = obraz(startowaStopa(), null);

  return ogladanaStopa(o, nowaSkala(o), telefon);
};

const belkaStalowa = (u = belkaStalowaNaStart()) => () => {
  const w = wynikBelki(u);

  if (!w.ok) throw new Error('Belka stalowa z testu ma się policzyć.');

  return ogladanaBelka(obrazBelki(u, w, true));
};

const narysowanyStrop = (rozsuniecie: number): Czesc[] => {
  const sily = policzSily(stropHali());

  if (!sily.ok) throw new Error('Strop z testu ma się policzyć.');

  return bryly(stropHali(), sily, rozsuniecie).elementy.flatMap((e) => trojkatyPudla(e.od, e.do));
};

const przesuniete = scianaZOknem();

sprawdzWlasnosci({
  'pusta kartka': { utworz: () => PUSTA_KARTKA },
  ściana: { utworz: (telefon) => ogladanaPowierzchnia(scianaZOknem(), telefon), zmieniona: (telefon) => ogladanaPowierzchnia({ ...przesuniete, obrys: przesuniete.obrys.map((n) => ({ ...n, x: 1.6 * n.x })) }, telefon) },
  płyta: { utworz: (telefon) => ogladanaPowierzchnia(plytaKwadratowa(), telefon) },
  'ściana w kształcie L z okrągłym oknem': { utworz: (telefon) => ogladanaPowierzchnia(katownik, telefon), zmieniona: (telefon) => ogladanaPowierzchnia({ ...katownik, otwory: [] }, telefon) },
  'strop rozsunięty': { utworz: (telefon) => ogladanyStrop(stropHali(), false, telefon, 1)!.rzecz, narysowane: narysowanyStrop(1), zmieniona: (telefon) => ogladanyStrop(stropHali(), false, telefon, 0)!.rzecz },
  'strop złożony': { utworz: (telefon) => ogladanyStrop(stropHali(), false, telefon, 0)!.rzecz, narysowane: narysowanyStrop(0) },
  'rzut stropu': { utworz: (telefon) => ogladanyStrop(stropHali(), true, telefon, 0)!.rzecz },
  stopa: { utworz: stopa }, słup: { utworz: slup },
  'belka stalowa': { utworz: belkaStalowa(), zmieniona: belkaStalowa(ustawKtoTrzyma(ustawRozpietoscBelki(belkaStalowaNaStart(), 9), 'plyta')) },
});

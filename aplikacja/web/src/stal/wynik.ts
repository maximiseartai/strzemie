import { elementStalowy } from '@strzemie/edycja/belka-stalowa';
import { dobierzProfil, SERIE_BELEK, type Dobor } from '@strzemie/stal';
import { bezCiezaruBelki, policzBelkeStalowa, type BelkaStalowaUkladu, type Uklad, type WynikBelkiStalowej } from '@strzemie/uklady';

const policzone = new WeakMap<Uklad, WynikBelkiStalowej>();

export function wynikBelki(u: Uklad): WynikBelkiStalowej {
  const jest = policzone.get(u);

  if (jest) return jest;
  const nowy = policzBelkeStalowa(u, elementStalowy(u).id);
  policzone.set(u, nowy);

  return nowy;
}

const dobrane = new WeakMap<BelkaStalowaUkladu, Dobor>();

export function najlzejszyProfil(b: BelkaStalowaUkladu): Dobor {
  const jest = dobrane.get(b);

  if (jest) return jest;
  const { rozpietoscM, gatunek, ktoTrzyma, obciazenieNa, metoda, ugiecieGraniczne } = b.belka;
  const nowy = dobierzProfil({ rozpietoscM, gatunek, ktoTrzyma, obciazenieNa, metoda, ugiecieGraniczne, skladniki: bezCiezaruBelki(b.obciazenie), parametry: b.parametry }, SERIE_BELEK);
  dobrane.set(b, nowy);

  return nowy;
}

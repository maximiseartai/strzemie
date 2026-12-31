import { ileUniesie } from '../src/dopuszczalne.ts';
import {
  analizuj,
  dobierzZbrojenie,
  geometriaPrzekroju,
  nowyProjekt,
  obwiedniaSgn,
  probaModelu,
  projektStartowy,
  PRZYKLADY,
  przypadkiPodstawowe,
  zbudujModel,
  type Projekt,
} from '../src/index.ts';
import { analizaPozarowa, POZAR_PO_WLACZENIU } from '../src/pozar/index.ts';
import { obrysPrzekroju, policzPole } from '../src/pozar/pole.ts';
import { nosnosciWzdluz } from '../src/sgn/index.ts';
import { wykazStali } from '../src/wykaz/pozycje.ts';
import { rysunekDxf } from '../src/wykaz/rysunek.ts';
import { ruchZniszczenia } from '../src/zniszczenie/index.ts';
import { BELKI_NA_KAZDE_ZNISZCZENIE } from './belki-pekajace.ts';
import { BELKI_Z_POLACZENIAMI } from './belki-z-polaczeniami.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { liniowe } from './pomoc.ts';
import type { Pomiar, PracaDoZmierzenia } from './szybkosc.ts';

function silyBelki(projekt: Projekt) {
  const model = zbudujModel(projekt);

  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) {
    throw new Error(przypadki.blad.opis);
  }

  return { model, przypadki: przypadki.wartosc, sgn: obwiedniaSgn(model, przypadki.wartosc) };
}

function naZimno(projekt: Projekt) {
  const sily = silyBelki(projekt);

  return { ...sily, nosnosci: nosnosciWzdluz(sily.model, sily.sgn).nosnosci };
}

const BELEK_W_GRUPIE = 3;

function ruchPoPeknieciu(belki: Readonly<Record<string, () => Projekt>>, grupa: number): PracaDoZmierzenia {
  const wszystkie = Object.values(belki);

  const pekniete = Array.from({ length: BELEK_W_GRUPIE }, (_, i) => {
    const projekt = wszystkie[(grupa * BELEK_W_GRUPIE + i) % wszystkie.length]!;

    const model = zbudujModel(projekt());

    const wynik = probaModelu(model, { materialy: 'srednie' });

    if (!wynik.ok) {
      throw new Error(wynik.powod);
    }

    return { model, proba: wynik.proba };
  });

  return {
    praca: (nr) => {
      const { model, proba } = pekniete[nr % pekniete.length]!;

      return ruchZniszczenia(model, proba);
    },
  };
}

const BELKI_KTORYCH_NIE_ZAWALA_ZADNE_OBCIAZENIE = { zginana: () => losowyUklad(36) };

export const POMIARY: readonly Pomiar[] = [
  {
    nazwa: 'dobór zbrojenia belki startowej z za słabym zbrojeniem',
    granicaMs: 300,
    przygotuj: () => {
      const projekt = nowyProjekt();
      projekt.zbrojenie.prety[0] = { ...projekt.zbrojenie.prety[0]!, liczba: 2, srednica: 16 };
      projekt.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 6, ramiona: 2, rozstaw: 400 }];

      return { praca: () => dobierzZbrojenie(projekt) };
    },
  },
  ...(['nosnosc', 'nosnoscIUzytkowalnosc'] as const).map(
    (warunki): Pomiar => ({
      nazwa: `ile uniesie belka, ${warunki}`,
      granicaMs: 60,
      przypadki: 2,
      przygotuj: () => {
        const projekty = [nowyProjekt(), projektStartowy()];

        return {
          praca: (nr) => ileUniesie(projekty[nr % 2]!, { obciazenie: { rodzaj: 'liniowe' }, pochodzenie: { rodzaj: 'uzytkowe' }, warunki }),
        };
      },
    }),
  ),
  {
    nazwa: 'pole temperatury w teowniku',
    granicaMs: 60,
    przygotuj: () => {
      const obrys = obrysPrzekroju(geometriaPrzekroju({ ksztalt: 'teowy', bw: 400, h: 900, bf: 1200, hf: 200, polka: 'gora' }));

      return { praca: () => policzPole(obrys, { strony: 'trzy', wilgotnosc: 1.5, oslona: 0 }) };
    },
  },
  {
    nazwa: 'nośność w pożarze po zmianie obciążenia',
    granicaMs: 5,
    przygotuj: () => {
      const projekt = nowyProjekt();

      let zimna = naZimno(projekt);

      return {
        przed: (nr) => {
          projekt.obciazenia = [liniowe('g', 'G', 12 + (nr % 30) / 10, 0, 6), liniowe('q', 'A', 10, 0, 6)];
          zimna = naZimno(projekt);
        },
        praca: () => analizaPozarowa(zimna.model, zimna, { ...POZAR_PO_WLACZENIU, wymagana: 60 }),
      };
    },
  },
  {
    nazwa: 'belka pod suwnicę',
    granicaMs: 20,
    przygotuj: () => {
      const { projekt } = PRZYKLADY.find(({ id }) => id === 'B6')!;

      return { praca: () => analizuj(projekt) };
    },
  },
  {
    nazwa: 'nośności wzdłuż domyślnej belki 6 m',
    granicaMs: 2,
    przygotuj: () => {
      const { model, sgn } = silyBelki(nowyProjekt());

      return { praca: () => nosnosciWzdluz(model, sgn) };
    },
  },
  { nazwa: 'wykaz stali belki startowej', granicaMs: 10, przygotuj: () => ({ praca: () => wykazStali(nowyProjekt()) }) },
  { nazwa: 'rysunek DXF belki startowej', granicaMs: 10, przygotuj: () => ({ praca: () => rysunekDxf(nowyProjekt()) }) },
  {
    nazwa: 'ruch belki po pęknięciu',
    granicaMs: 50,
    przypadki: BELEK_W_GRUPIE,
    grupy: Math.ceil(Object.keys(BELKI_NA_KAZDE_ZNISZCZENIE).length / BELEK_W_GRUPIE),
    przygotuj: (grupa) => ruchPoPeknieciu(BELKI_NA_KAZDE_ZNISZCZENIE, grupa),
  },
  {
    nazwa: 'ruch belki, której nie zawala żadne obciążenie',
    granicaMs: 80,
    przygotuj: () => ruchPoPeknieciu(BELKI_KTORYCH_NIE_ZAWALA_ZADNE_OBCIAZENIE, 0),
  },
  {
    nazwa: 'ruch belki z połączeniami po pęknięciu',
    granicaMs: 50,
    przypadki: BELEK_W_GRUPIE,
    grupy: Math.ceil(Object.keys(BELKI_Z_POLACZENIAMI).length / BELEK_W_GRUPIE),
    przygotuj: (grupa) => ruchPoPeknieciu(BELKI_Z_POLACZENIAMI, grupa),
  },
];

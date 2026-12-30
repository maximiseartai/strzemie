/**
 * Belki, które rysuje się na mechanice budowli: Gerbera, wspornik z doczepioną belką, połowa belki symetrycznej i rygiel między słupami.
 * Wymiary, obciążenia i pręty są własne, dobrane tak, żeby każda spełniała normę.
 */
import {
  nowyProjekt, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, sztywnoscSlupa, zbudujModel, type GrupaPretow, type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Podpora, type Projekt, type Przyklad,
} from '@strzemie/silnik';

const wzor = nowyProjekt();

const podpora = (id: string, x: number, rodzaj: IdRodzajuPodpory, z: Partial<Podpora> = {}): Podpora => ({ ...wzor.belka.podpory[0]!, id, x, wiezy: RODZAJE_PODPOR[rodzaj].wiezy, ...z });
const przegub = (id: string, x: number, rodzaj: IdRodzajuPrzegubu = 'przegub') => ({ id, x, zwalnia: RODZAJE_PRZEGUBOW[rodzaj].zwalnia });
/** Grupa prętów: gdzie, ile, jakie, od, do. */
type Prety = [polozenie: GrupaPretow['polozenie'], liczba: number, srednica: GrupaPretow['srednica'], odX: number, doX: number];

function belka(nazwa: string, L: number, b: Omit<Projekt['belka'], 'dlugosc'>, obciazenie: { g: number; q: number }, prety: readonly Prety[], rozstaw: number, h = 500): Projekt {
  return {
    ...wzor, nazwa, belka: { dlugosc: L, przyrostGraniczny: null, ...b }, przekroj: { ksztalt: 'prostokat', b: 300, h },
    zbrojenie: {
      ...wzor.zbrojenie,
      prety: prety.map(([polozenie, liczba, srednica, odX, doX], i) => ({ id: `${polozenie}-${i + 1}`, polozenie, warstwa: 1, liczba, srednica, odX, doX })),
      strzemiona: [{ id: 's-1', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw }],
    },
    obciazenia: [
      { id: 'G', nazwa: 'Warstwy stropu', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: obciazenie.g, q2: obciazenie.g, mimosrod: 0 },
      { id: 'Q', nazwa: 'Użytkowe', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: L, q1: obciazenie.q, q2: obciazenie.q, mimosrod: 0 },
    ],
  };
}

/** Słup 300 na 300 mm, 3 m, utwierdzony na dole, z niezarysowanego betonu. */
const slup = { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: { sztywnosc: Math.round(sztywnoscSlupa({ wzdluz: 300, wPoprzek: 300, wysokosc: 3, drugiKoniec: 'utwierdzony', ile: 1 }, zbudujModel(wzor).beton28.Ecm).cala / 100) * 100 } } as const;

export const PRZYKLADY_ZE_STUDIOW: readonly Przyklad[] = [
  {
    id: 'S1', opis: '', uwagi: [],
    pokazuje: 'Cztery podpory i dwa przeguby, a reakcje dalej wychodzą z samej równowagi. W przegubach moment jest zerowy, więc środkowa część leży na wspornikach.',
    projekt: belka('Belka Gerbera', 18, {
      podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna'), podpora('C', 12, 'przegubowaPrzesuwna'), podpora('D', 18, 'przegubowaPrzesuwna')],
      przeguby: [przegub('1', 7.2), przegub('2', 10.8)],
    }, { g: 10, q: 12 }, [['dol', 4, 16, 0, 18], ['gora', 4, 16, 0, 18]], 150),
  },
  {
    id: 'S2', opis: '', uwagi: [],
    pokazuje: 'Prawa część leży na końcu wspornika i oddaje mu połowę swojego obciążenia. Belka jest statycznie wyznaczalna, choć ma utwierdzenie i podporę.',
    projekt: belka('Wspornik z doczepioną belką', 7, {
      podpory: [podpora('A', 0, 'utwierdzenie', { szerokosc: 400, zakotwienie: 800 }), podpora('B', 7, 'przegubowaPrzesuwna')], przeguby: [przegub('1', 2)],
    }, { g: 8, q: 8 }, [['dol', 4, 16, 0, 7], ['gora', 4, 20, 0, 7]], 150),
  },
  {
    id: 'S3', opis: '', uwagi: [],
    pokazuje: 'Łyżwa stoi w osi symetrii i zastępuje drugą połowę belki. Moment, ugięcie i rysy są takie same jak w całej belce o długości 6 m.',
    projekt: belka('Połowa belki z łyżwą', 3, {
      podpory: [podpora('A', 0, 'przegubowaPrzesuwna'), podpora('B', 3, 'utwierdzeniePrzesuwneWPoprzek')],
    }, { g: 12, q: 10 }, [['dol', 4, 20, 0, 3], ['gora', 2, 12, 0, 3]], 150),
  },
  {
    id: 'S4', opis: '', uwagi: [],
    pokazuje: 'Słupy hamują obrót końców belki, ale go nie zatrzymują. Im sztywniejszy słup, tym większy moment nad podporą i mniejszy w przęśle.',
    projekt: belka('Rygiel między słupami', 6, {
      podpory: [podpora('A', 0, 'utwierdzenieSprezyste', { wiezy: slup, szerokosc: 300, zakotwienie: 700 }), podpora('B', 6, 'utwierdzenieSprezyste', { wiezy: { ...slup, wzdluz: 'wolny' }, szerokosc: 300, zakotwienie: 700 })],
    }, { g: 14, q: 12 }, [['dol', 4, 20, 0, 6], ['gora', 4, 20, 0, 6]], 150),
  },
];

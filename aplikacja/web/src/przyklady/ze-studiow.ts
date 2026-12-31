/**
 * Belki, które rysuje się na mechanice budowli: Gerbera, wspornik z doczepioną belką, połowa belki symetrycznej i rygiel między słupami.
 * Wymiary, obciążenia i pręty są własne, dobrane tak, żeby każda spełniała normę. Do tego żebro z projektu stropu na konstrukcjach betonowych.
 */
import {
  nowyProjekt, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, sztywnoscSlupa, zbudujModel, type GrupaPretow, type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Podpora, type Projekt, type Przyklad,
} from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';

const wzor = nowyProjekt();

const podpora = (id: string, x: number, rodzaj: IdRodzajuPodpory, z: Partial<Podpora> = {}): Podpora => ({ ...wymagane(wzor.belka.podpory[0], 'podpora'), id, x, wiezy: RODZAJE_PODPOR[rodzaj].wiezy, ...z });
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

/**
 * Żebro stropu hali: 6,625 + 7,0 + 6,625 m, obciążenia, przekrój i pręty z przykładu projektu na Politechnice Wrocławskiej,
 * http://minch.pl/projekt/Hala%20zelbetowa.pdf. Zmienione są dwie rzeczy, bo tego program nie zna albo liczy ostrożniej:
 * zamiast prętów odgiętych są proste, a strzemiona przy podciągach stoją co 250, a nie co 300 mm.
 */
function zebroStropu(): Projekt {
  const [L, B, C] = [20.25, 6.625, 13.625];
  const lustro = <T,>(co: (odX: number, doX: number) => T, od: number, doo: number): T[] => [co(od, doo), co(L - doo, L - od)];
  const strefa = (rozstaw: number) => (odX: number, doX: number) => ({ odX, doX, rozstaw });
  const podciag = { szerokosc: 350, zespolona: true };
  const zwykla = belka('Strop hali, żebro', L, {
    podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', B, 'przegubowaPrzesuwna', podciag), podpora('C', C, 'przegubowaPrzesuwna', podciag), podpora('D', L, 'przegubowaPrzesuwna')],
  }, { g: 10.76, q: 15.89 }, [
    ['dol', 2, 20, 0, L], ...lustro((od, doo): Prety => ['dol', 1, 20, od, doo], 0, 5.3), ['gora', 2, 20, 0, L], ...lustro((od, doo): Prety => ['gora', 1, 20, od, doo], 4.9, 8.4),
  ], 250);
  const { prety } = zwykla.zbrojenie;
  return {
    ...zwykla,
    przekroj: { ksztalt: 'teowy', bw: 250, h: 500, bf: 1770, hf: 100, polka: 'gora' },
    materialy: { ...zwykla.materialy, beton: 'C25/30' },
    zbrojenie: {
      ...zwykla.zbrojenie,
      // Pręty rozdzielcze płyty, φ6 co 350 mm, biegną wzdłuż żebra w obu warstwach i pracują razem z nim nad podciągiem.
      prety: [...prety, ...[1, 2].map((warstwa) => ({ id: `plyta-${warstwa}`, polozenie: 'gora' as const, warstwa, liczba: 5, srednica: 6, odX: 0, doX: L, zasieg: 'polka' as const }))],
      strzemiona: [strefa(250)(0, 1.25), strefa(300)(1.25, 4.5), strefa(250)(4.5, 8.75), strefa(300)(8.75, 11.5), strefa(250)(11.5, 15.75), strefa(300)(15.75, 19), strefa(250)(19, L)]
        .map((s, i) => ({ id: `s-${i + 1}`, srednica: 8, ramiona: 2, ...s })),
      // Zbrojenie główne płyty nad żebrem, w poprzek niego.
      polki: { srednica: 6, rozstaw: 140, zamkniete: false },
    },
    // Ciężar żebra jest już w obciążeniu stałym, tak jak w źródle.
    ciezarWlasny: false,
    obciazenia: zwykla.obciazenia.map((o) => (o.id === 'Q' ? { ...o, nazwa: 'Magazyn', dzialanie: 'E' } : { ...o, nazwa: 'Płyta i żebro' })),
  };
}

/** Słup 300 na 300 mm, 3 m, utwierdzony na dole, z niezarysowanego betonu. */
const slup = { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: { sztywnosc: Math.round(sztywnoscSlupa({ wzdluz: 300, wPoprzek: 300, wysokosc: 3, drugiKoniec: 'utwierdzony', ile: 1 }, zbudujModel(wzor).beton28.Ecm).cala / 100) * 100 } } as const;

export const PRZYKLADY_ZE_STUDIOW: readonly Przyklad[] = [
  {
    id: 'S5', opis: '', uwagi: [],
    pokazuje: 'Żebro z projektu stropu na studiach. Nad podciągiem moment liczy się w licu, więc jest o 25 kNm mniejszy niż w osi, a co trzeci pręt kończy się tam, gdzie reszta już wystarcza.',
    projekt: zebroStropu(),
  },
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

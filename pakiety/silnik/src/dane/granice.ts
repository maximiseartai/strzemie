import { z } from 'zod';
import { zapisKrotko } from '../zapis.ts';

export type Zakres = readonly [od: number, dokad: number];

interface Granica {
  readonly zakres: Zakres;
  readonly nazwa: string;
  readonly jednostka: string;
}

const g = (nazwa: string, zakres: Zakres, jednostka = ''): Granica => ({ nazwa, zakres, jednostka });

export const GRANICE = {
  gammaC: g('Współczynnik betonu γC', [1, 3]), gammaS: g('Współczynnik stali γS', [1, 3]), alfaCC: g('Współczynnik αcc', [0.5, 1]), alfaCT: g('Współczynnik αct', [0.5, 1]), cotTheta: g('Nachylenie krzyżulców cot θ', [1, 2.5]),
  gammaGsup: g('Współczynnik γG,sup', [1, 3]), gammaGinf: g('Współczynnik γG,inf', [0.5, 1.5]), gammaQ: g('Współczynnik γQ', [1, 3]), ksi: g('Redukcja ξ', [0.5, 1]),
  rysa: g('Graniczna szerokość rysy', [0.05, 1], 'mm'), ugiecie: g('Mianownik ugięcia L/n', [50, 2000]), mnoznik: g('Mnożnik kombinacji', [-100, 100]), wspolczynnikGruntu: g('Współczynnik do gruntu', [0.5, 3]), sredniWspolczynnik: g('Średni współczynnik', [1, 2]),

  dlugoscBelki: g('Długość belki', [0.2, 60], 'm'), naBelce: g('Położenie na belce', [0, 60], 'm'), pojazd: g('Położenie pojazdu', [-100, 2000], 'm'), wUkladzie: g('Współrzędna', [-10_000, 10_000], 'm'), naPrecie: g('Położenie na pręcie', [0, 10_000], 'm'),
  rozstawKopii: g('Rozstaw kopii', [0, 1000], 'm'), ileKopii: g('Liczba kopii', [1, 50]), dlugoscWyboczeniowa: g('Długość wyboczeniowa', [0.1, 100], 'm'), kat: g('Kąt', [-360, 360], '°'),

  wymiar: g('Wymiar przekroju', [1, 20_000], 'mm'), wysieg: g('Wysięg', [0, 10_000], 'mm'), grubosc: g('Grubość', [10, 5000], 'mm'), oparcie: g('Szerokość oparcia', [0, 5000], 'mm'), zakotwienie: g('Zakotwienie', [0, 5000], 'mm'), strzalka: g('Strzałka odwrotna', [0, 500], 'mm'),
  mimosrod: g('Mimośród', [-10_000, 10_000], 'mm'), osiadanie: g('Osiadanie', [-500, 500], 'mm'), ruchPodpory: g('Ruch podpory', [-1000, 1000], 'mm albo mrad'),

  srednica: g('Średnica pręta', [3, 60], 'mm'), rozstaw: g('Rozstaw prętów', [5, 2000], 'mm'), otulina: g('Otulina', [2, 200], 'mm'), odchylka: g('Odchyłka otuliny', [0, 50], 'mm'), glebiej: g('Odsunięcie w głąb', [0, 1000], 'mm'), zginaniePlyty: g('Pręty na zginanie płyty', [0, 100], 'cm²/m'),
  kotwa: g('Siła kotwy', [0, 100_000], 'kN'), zagiecie: g('Długość zagięcia', [50, 1000], 'mm'),

  zBadan: g('Wytrzymałość z badań', [1, 300], 'MPa'), kruszywo: g('Kruszywo', [1, 63], 'mm'), ciezar: g('Ciężar żelbetu', [1, 40], 'kN/m³'), ciezarWlasny: g('Ciężar', [0, 300], 'kN/m³'), wiek: g('Wiek betonu', [1, 36_500], 'dni'), pelzanie: g('Współczynnik pełzania', [0, 20]),
  modul: g('Moduł sprężystości', [1, 1e7], 'MPa'), rozszerzalnosc: g('Rozszerzalność cieplna', [0, 1e-3], '1/°C'), cechaPrzekroju: g('Cecha przekroju', [1e-9, 1e15]), sztywnosc: g('Sztywność', [1e-6, 1e15]), ciezarPreta: g('Ciężar pręta', [0, 10_000], 'kN/m'), miara: g('Miara zadania', [1e-6, 1e12]),

  sila: g('Siła', [-1e6, 1e6], 'kN'), nacisk: g('Nacisk', [0.001, 1e6], 'kN'), silaBezZnaku: g('Siła', [0, 1e6], 'kN'), rozlozone: g('Obciążenie', [-1e6, 1e6], 'kN/m'), moment: g('Moment', [-1e7, 1e7], 'kNm'), temperatura: g('Zmiana temperatury', [-500, 500], '°C'),
  naStropie: g('Obciążenie stropu', [0, 1000], 'kN/m²'), warstwa: g('Grubość warstwy', [0.1, 5000], 'mm'), ciezarWarstwy: g('Ciężar warstwy', [0.01, 200], 'kN/m³'), szerokoscStropu: g('Szerokość stropu', [0.05, 100], 'm'),

  bokStopy: g('Bok stopy', [0.1, 1000], 'm'), scianaNaLawie: g('Wymiar słupa albo ściany', [10, 1e6], 'mm'), stopienStopy: g('Wysokość stopnia', [0.05, 10], 'm'), przesuniecieSlupa: g('Przesunięcie słupa', [-25, 25], 'm'), glebokosc: g('Głębokość', [0.05, 50], 'm'), odTerenu: g('Głębokość od terenu', [0, 100], 'm'), zwierciadlo: g('Zwierciadło wody', [-100, 100], 'm'),
  ciezarGruntu: g('Ciężar gruntu', [1, 40], 'kN/m³'), zasypka: g('Ciężar zasypki', [0, 40], 'kN/m³'), naziom: g('Obciążenie obok stopy', [0, 1000], 'kPa'), oporGruntu: g('Opór gruntu', [1, 1e5], 'kPa'), katTarcia: g('Kąt tarcia gruntu', [1, 50], '°'), tarciePodStopa: g('Kąt tarcia pod stopą', [0, 50], '°'), spojnosc: g('Spójność', [0, 1e4], 'kPa'),
  bezOdplywu: g('Wytrzymałość bez odpływu', [1, 1e5], 'kPa'), modulGruntu: g('Moduł gruntu', [0.01, 1e5], 'MPa'), najwiekszeOsiadanie: g('Największe osiadanie', [1, 1000], 'mm'), ramie: g('Ramię sił z/d', [0.5, 1]),

  wilgotnosc: g('Wilgotność otoczenia', [20, 100], '%'), wilgotnoscBetonu: g('Wilgotność betonu', [0, 3], '%'), oslona: g('Osłona', [0, 100], 'mm'), warstwaPretow: g('Warstwa prętów', [1, 4]), ramiona: g('Liczba ramion', [2, 6]), pretowStopy: g('Liczba prętów', [2, 200]), poisson: g('Współczynnik Poissona', [0, 0.45]), sztywnoscRygli: g('Sztywność rygli', [0.05, 1]),
  bokPowierzchni: g('Bok płyty albo ściany', [0.3, 100], 'm'), bokSlupa: g('Bok słupa', [100, 3000], 'mm'), nosnoscNaZginanie: g('Nośność na zginanie', [0.1, 1e7], 'kNm'), rozstawWPlycie: g('Rozstaw prętów w płycie', [40, 1000], 'mm'),
  obrot: g('Obrót przekroju', [-90, 90], '°'), katObciazenia: g('Kąt obciążenia', [-180, 180], '°'), pochylenie: g('Pochylenie', [-90, 90], '°'), wysokoscSlupa: g('Wysokość słupa', [0.1, 100], 'm'),
  nadMorzem: g('Wysokość nad morzem', [-10, 2500], 'm'), rozstawRam: g('Rozstaw ram', [0.1, 100], 'm'), dlugoscBudynku: g('Długość budynku', [0.1, 1000], 'm'), attyka: g('Attyka', [0, 10], 'm'), sniegNaGruncie: g('Śnieg na gruncie', [0.01, 20], 'kN/m²'), cisnienieWiatru: g('Ciśnienie wiatru', [0.01, 10], 'kN/m²'),

  przenikanie: g('Przenikanie ciepła', [0.01, 20], 'W/m²K'), wBudynku: g('Temperatura w budynku', [-50, 100], '°C'), poziom: g('Odległość', [0, 1000], 'm'), promien: g('Promień', [0.01, 1000], 'm'),
} as const satisfies Record<string, Granica>;

export type RodzajGranicy = keyof typeof GRANICE;

export function zdanieGranicy(co: RodzajGranicy): string {
  const { nazwa, zakres: [od, dokad], jednostka } = GRANICE[co];

  return `${nazwa}: od ${zapisKrotko(od, 6)} do ${zapisKrotko(dokad, 6)}${jednostka === '' ? '' : `\u202f${jednostka}`}.`;
}

const zbudowane = new Map<RodzajGranicy, z.ZodNumber>();

function zbudujSchemat(co: RodzajGranicy): z.ZodNumber {
  const { zakres: [od, dokad] } = GRANICE[co];
  const zdanieDopieroPrzyBledzie = { error: () => zdanieGranicy(co) };

  return z.number().check(z.gte(od, zdanieDopieroPrzyBledzie), z.lte(dokad, zdanieDopieroPrzyBledzie));
}

export function wGranicach(co: RodzajGranicy): z.ZodNumber {
  const schemat = zbudowane.get(co) ?? zbudujSchemat(co);
  zbudowane.set(co, schemat);

  return schemat;
}

interface GranicePola {
  readonly min: number;
  readonly max: number;
}

export const zGranic = (co: RodzajGranicy): GranicePola => ({ min: GRANICE[co].zakres[0], max: GRANICE[co].zakres[1] });

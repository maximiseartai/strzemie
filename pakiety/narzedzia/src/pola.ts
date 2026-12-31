type Pole = readonly [nazwa: string, jednostka?: string];

const BEZ = '';

const NAZWY = {
  nazwa: ['nazwa'], id: ['nazwa w ścieżkach'], rodzaj: ['rodzaj'], ksztalt: ['kształt'], uwaga: ['uwaga'],
  belka: ['belka'], przekroj: ['kształt przekroju'], materialy: ['materiały'], srodowisko: ['środowisko'], zbrojenie: ['zbrojenie'], parametry: ['współczynniki'], opcje: ['ustawienia obliczeń'], ustawienia: ['ustawienia'],
  podpory: ['podpory'], przeguby: ['przeguby'], podpora: ['podpora'], przegub: ['przegub'], prety: ['pręty'], pret: ['pręt'], strzemiona: ['strzemiona'], obciazenia: ['obciążenia'], obciazenie: ['obciążenie'], element: ['element'], stopa: ['stopa'], polaczenia: ['połączenia'], polaczenie: ['połączenie'], otwor: ['otwór'], zestaw: ['zestaw sił'], zestawy: ['zestawy sił'], wezel: ['węzeł'],

  'przekroj.h': ['wysokość przekroju', 'mm'], 'przekroj.b': ['szerokość przekroju', 'mm'], 'otwor.h': ['wysokość otworu', 'm'], 'otwor.b': ['szerokość otworu', 'm'], 'otwory.h': ['wysokość otworu', 'm'], 'otwory.b': ['szerokość otworu', 'm'],
  bw: ['szerokość środnika', 'mm'], bf: ['szerokość półki', 'mm'], hf: ['grubość półki', 'mm'], bg: ['szerokość u góry', 'mm'], hg: ['grubość półki górnej', 'mm'], bd: ['szerokość u dołu', 'mm'], hd: ['grubość półki dolnej', 'mm'],
  skosG: ['wysokość skosu górnego', 'mm'], skosD: ['wysokość skosu dolnego', 'mm'], tw: ['grubość ścianki', 'mm'], tg: ['grubość płyty górnej', 'mm'], td: ['grubość płyty dolnej', 'mm'], wspornik: ['wysięg płyty poza ściankę', 'mm'],
  polka: ['gdzie leży półka'], strona: ['strona półki'], usztywniony: ['strop trzyma belkę z boku'],

  dlugosc: ['długość', 'm'], 'polaczenia.z': ['skąd'], 'polaczenie.z': ['skąd'], x1: ['początek', 'm'], x2: ['koniec', 'm'], odX: ['początek', 'm'], doX: ['koniec', 'm'], dx: ['odległość od pierwszej osi', 'm'], od: ['od'], do: ['do'], koniec: ['koniec'], obszar: ['część płyty'],
  stezonaZBoku: ['strop trzyma belkę z boku na całej długości'], strzalkaOdwrotna: ['strzałka odwrotna', 'mm'], przyrostGraniczny: ['graniczny przyrost ugięcia L/n', BEZ], 'belka.obrot': ['obrót przekroju', '°'],
  'wiezy.obrot': ['obrót'], 'wBok.obrot': ['obrót w bok'], 'zwalnia.obrot': ['puszcza obrót'], 'wiezy.pion': ['pion'], 'zwalnia.pion': ['puszcza pion'], 'wyboczenie.pion': ['wyboczenie w wysokości przekroju'], 'wiezy.wzdluz': ['wzdłuż'], 'zwalnia.wzdluz': ['puszcza wzdłuż'], przesuw: ['przesuw w bok'], wiezy: ['co trzyma podpora'], wBok: ['co trzyma podpora w bok'], zwalnia: ['co puszcza przegub'],
  'pion.sztywnosc': ['sztywność', 'kN/m'], 'wzdluz.sztywnosc': ['sztywność', 'kN/m'], 'przesuw.sztywnosc': ['sztywność', 'kN/m'], 'obrot.sztywnosc': ['sztywność', 'kNm/rad'],
  blokujeSkrecanie: ['nie daje się skręcić'], osiadanie: ['osiadanie', 'mm'], zespolona: ['jeden beton z podporą'], zakotwienie: ['zakotwienie za licem', 'mm'], kotwa: ['siła kotwy', 'kN'],
  'podpory.szerokosc': ['szerokość podpory', 'mm'], 'podpora.szerokosc': ['szerokość podpory', 'mm'], 'rozklad.szerokosc': ['szerokość zbierania', 'm'], 'polaczenia.szerokosc': ['szerokość pasma', 'm'], 'rzut.szerokosc': ['krótszy bok', 'm'], 'rzut.dlugosc': ['dłuższy bok', 'm'],
  'rzut.slupy': ['osie słupów w środku', 'szt.'], 'rzut.podciagi': ['podciągi', 'szt.'], 'rzut.zebra': ['żebra między słupami', 'szt.'], obciazenieStale: ['obciążenie stałe', 'kN/m²'], warstwyPodlogi: ['warstwy podłogi'], obciazenieZmienne: ['obciążenie zmienne', 'kN/m²'],

  beton: ['klasa betonu'], betonZBadan: ['beton z badań'], 'betonZBadan.srednia': ['średnia wytrzymałość', 'MPa'], charakterystyczna: ['wytrzymałość charakterystyczna', 'MPa'], stal: ['stal'], stalPodluzna: ['stal prętów'], stalStrzemion: ['stal strzemion'],
  'materialy.kruszywo': ['największe ziarno kruszywa', 'mm'], kruszywo: ['największe ziarno kruszywa', 'mm'], 'pozar.kruszywo': ['kruszywo przy pożarze'], rodzajKruszywa: ['skała kruszywa'], cement: ['twardnienie cementu'], 'materialy.ciezar': ['ciężar objętościowy', 'kN/m³'], 'warstwy.ciezar': ['ciężar objętościowy', 'kN/m³'], 'grunt.ciezar': ['ciężar gruntu', 'kN/m³'], ciezar: ['ciężar objętościowy', 'kN/m³'], ciezarPod: ['ciężar gruntu pod stopą', 'kN/m³'],
  E: ['moduł sprężystości', 'MPa'], G: ['moduł ścinania', 'MPa'], alfaT: ['wydłużenie na stopień', '1/°C'], wiek: ['wiek betonu', 'dni'], wiekObciazenia: ['wiek betonu przy obciążeniu', 'dni'], ciezarWlasny: ['ciężar własny'],
  ekspozycja: ['klasa ekspozycji'], ekspozycjaDodatkowa: ['mróz i chemia'], okresUzytkowania: ['okres użytkowania', 'lat'], 'srodowisko.wilgotnosc': ['wilgotność powietrza', '%'], 'pozar.wilgotnosc': ['woda w betonie', '% masy'],

  otulina: ['otulina', 'mm'], odchylkaOtuliny: ['odchyłka otuliny', 'mm'], srednica: ['średnica', 'mm'], glebiejMm: ['o ile głębiej od swojego miejsca', 'mm'], liczba: ['liczba prętów', 'szt.'], 'strzemiona.rozstaw': ['rozstaw', 'mm'], 'polki.rozstaw': ['rozstaw', 'mm'], ramiona: ['ramiona strzemion', 'szt.'], warstwa: ['warstwa od krawędzi', BEZ], polozenie: ['położenie'], zasieg: ['zasięg w poprzek'], polki: ['pręty w półkach'], zamkniete: ['zamknięte'], zginaniePlyty: ['pręty na zginanie płyty', 'cm²/m'],
  uklad: ['układ prętów'], 'prety.dol': ['pręty dolne'], 'prety.gora': ['pręty górne'], przod: ['pręty z przodu'], tyl: ['pręty z tyłu'], rozstawPrzyKoncach: ['rozstaw przy końcach', 'mm'], odcinekPrzyKoncach: ['odcinek gęstszych strzemion', 'mm'], spinki: ['spinki'], zagiecie: ['zagięcie prętów', 'mm'], dolem: ['pręty niżej'], wprostNaGruncie: ['beton wprost na gruncie'], 'zbrojenie.L': ['pręty wzdłuż L'], 'zbrojenie.B': ['pręty wzdłuż B'],

  dzialanie: ['pochodzenie obciążenia'], przypadek: ['przypadek'], schemat: ['schemat'], poziom: ['skąd działa'], P: ['siła', 'kN'], 'obciazenie.M': ['moment', 'kNm'], 'obciazenia.M': ['moment', 'kNm'], 'razem.M': ['moment', 'kNm'], 'stale.M': ['moment', 'kNm'], 'zmienne.M': ['moment', 'kNm'], T: ['moment skręcający', 'kNm'], N: ['siła podłużna', 'kN'], V: ['siła pionowa', 'kN'], q1: ['wartość na początku', 'kN/m'], q2: ['wartość na końcu', 'kN/m'], t1: ['skręcanie na początku', 'kNm/m'], t2: ['skręcanie na końcu', 'kNm/m'], g: ['ciężar', 'kN/m²'],
  'obciazenia.q': ['wartość'], 'obciazenie.q': ['wartość'], 'strop.q': ['obciążenie użytkowe', 'kN/m²'], szerokoscZebra_mm: ['szerokość żebra', 'mm'], 'grunt.q': ['opór gruntu', 'kPa'], scianki: ['ścianki działowe', 'kN/m²'], redukcja: ['zmniejszenie dużej powierzchni'], uzytkowanie: ['sposób użytkowania'], rozklad: ['rozkład'], obustronnie: ['płyta po obu stronach'], warstwy: ['warstwy'], strop: ['strop'], zeStropu: ['zebrane ze stropu'], czesc: ['część'],
  mimosrod: ['przesunięcie od osi', 'mm'], 'ruch.x': ['przesunięcie podpory w prawo', 'mm'], 'ruch.y': ['przesunięcie podpory w górę', 'mm'], 'ruch.z': ['przesunięcie podpory ku patrzącemu', 'mm'], 'ruch.wokolX': ['obrót podpory wokół osi x', 'mrad'], 'ruch.wokolY': ['obrót podpory wokół osi y', 'mrad'], 'ruch.wokolZ': ['obrót podpory przeciw zegarowi', 'mrad'], profil: ['profil stalowy'], 'stropy.q': ['obciążenie użytkowe', 'kN/m²'], rygle: ['rygle'], 'strop.szerokosc': ['szerokość pasma', 'm'], material: ['materiał'], 'obciazenia.kat': ['kąt od pionu', '°'], 'obciazenie.kat': ['kąt od pionu', '°'], 'podpora.kat': ['obrót podpory', '°'], pochylenie: ['pochylenie wzdłuż', '°'], 'obciazenia.wysokosc': ['wysokość przyłożenia', 'mm'], 'obciazenie.wysokosc': ['wysokość przyłożenia', 'mm'], '.wysokosc': ['wysokość', 'm'], obustronne: ['w obie strony'], kierunek: ['kierunek'], wzgledem: ['kąt liczony od'], naRzut: ['na rzut poziomy'], ruch: ['wymuszony ruch'],
  osie: ['osie pojazdu'], przejazd: ['przejazd po belce'], poziome: ['siły poziome suwnicy'], 'poziome.H': ['siła w bok na oś', 'kN'], 'poziome.ramie': ['wysokość szyny', 'mm'], roznica: ['różnica temperatur góra–dół', '°C'], roznicaBok: ['różnica temperatur przód–tył', '°C'], rownomierna: ['zmiana temperatury', '°C'],

  H: ['siła pozioma', 'kN'], Hbok: ['siła pozioma w bok', 'kN'], 'zestaw.gora': ['moment u góry', 'kNm'], 'zestaw.dol': ['moment u dołu', 'kNm'], 'zestawy.gora': ['moment u góry', 'kNm'], 'zestawy.dol': ['moment u dołu', 'kNm'], goraBok: ['moment u góry w bok', 'kNm'], dolBok: ['moment u dołu w bok', 'kNm'],
  'H.L': ['siła pozioma wzdłuż L', 'kN'], 'H.B': ['siła pozioma wzdłuż B', 'kN'], 'M.L': ['moment wzdłuż L', 'kNm'], 'M.B': ['moment wzdłuż B', 'kNm'], 'slup.L': ['bok słupa wzdłuż L', 'mm'], 'slup.B': ['bok słupa wzdłuż B', 'mm'], 'przesuniecie.L': ['przesunięcie słupa wzdłuż L', 'm'], 'przesuniecie.B': ['przesunięcie słupa wzdłuż B', 'm'], '.L': ['bok L', 'm'], '.B': ['bok B', 'm'],
  sily: ['siły'], stale: ['stałe'], zmienne: ['zmienne'], razem: ['razem'], zRamy: ['kombinacja wybrana przez ramę'], skadSily: ['skąd siły'], sytuacja: ['sytuacja'], psi0: ['ψ₀', BEZ], 'sily.srednia': ['średni współczynnik obciążeń', BEZ],
  klimat: ['śnieg i wiatr'], miejscowosc: ['miejscowość'], wysokoscNpm: ['wysokość nad poziomem morza', 'm'], snieg: ['śnieg'], wiatr: ['wiatr'], 'snieg.strefa': ['strefa śniegowa', BEZ], 'wiatr.strefa': ['strefa wiatrowa', BEZ], teren: ['teren'], cieplyDach: ['ciepły dach'],
  U: ['współczynnik przenikania', 'W/(m²K)'], 'cieplyDach.temperatura': ['temperatura pod dachem', '°C'], wlasneSk: ['własne s_k', 'kN/m²'], cisnienie: ['skąd ciśnienie wiatru'], kierunkowy: ['współczynnik kierunkowy', BEZ], wewnetrzne: ['ciśnienie wewnętrzne c_pi', BEZ], brakKorelacji: ['zmniejszenie za brak korelacji'], wlasneQp: ['własne q_p', 'kN/m²'],
  hala: ['hala'], 'hala.dlugosc': ['długość hali', 'm'], 'hala.rozstaw': ['rozstaw ram hali', 'm'], attyka: ['wysokość attyki', 'm'], odSzczytu: ['odległość ramy od szczytu hali', 'm'],
  glebokosc: ['głębokość posadowienia', 'm'], grunt: ['grunt'], wartosc: ['rodzaj oporu'], fi: ['kąt tarcia gruntu', '°'], c: ['spójność', 'kPa'], cu: ['wytrzymałość bez odpływu', 'kPa'], tarcie: ['kąt tarcia pod stopą', '°'], woda: ['głębokość wody', 'm'], slabsza: ['słabsza warstwa głębiej'], 'warstwy.strop': ['głębokość stropu warstwy', 'm'], 'warstwy.M0': ['moduł pierwotny M₀', 'MPa'], 'warstwy.M': ['moduł wtórny M', 'MPa'], 'warstwy.stan': ['I_L gruntu spoistego albo I_D sypkiego', BEZ], 'warstwa.strop': ['głębokość stropu warstwy', 'm'], 'warstwa.M0': ['moduł pierwotny M₀', 'MPa'], 'warstwa.M': ['moduł wtórny M', 'MPa'], 'warstwa.stan': ['I_L gruntu spoistego albo I_D sypkiego', BEZ], 'warstwa.wilgotnosc': ['wilgotność gruntu sypkiego'], ciezarPodWoda: ['ciężar pod wodą', 'kN/m³'], wodaUstabilizowana: ['woda pod ciśnieniem ustabilizowana na', 'm'], konsolidacja: ['pochodzenie gruntu spoistego'], 'warstwy.wilgotnosc': ['wilgotność gruntu sypkiego'], odprezenie: ['odprężenie dna wykopu'], najwiekszeOsiadanie: ['największe dopuszczalne osiadanie', 'mm'], 'slabsza.strop': ['głębokość słabszej warstwy', 'm'], rdzenZeZmiennymi: ['cała stopa dociśnięta także z obciążeniem zmiennym'], wspolczynniki: ['współczynniki gruntu'], gammaRv: ['γ_R wypieranie', BEZ], gammaRh: ['γ_R przesuw', BEZ], gammaGstb: ['γ_G utrzymujące', BEZ], gammaGdst: ['γ_G przewracające', BEZ], gammaQdst: ['γ_Q przewracające', BEZ],
  rdzenOdStalych: ['rdzeń tylko od stałych'], wsporniki: ['sposób liczenia wsporników'], 'opcje.przekroj': ['przekrój do zginania'], 'opcje.ramie': ['ramię sił jako część d', BEZ],

  podparcie: ['podparcie słupa'], wyboczenie: ['wyboczenie'], 'wyboczenie.bok': ['wyboczenie w szerokości przekroju'], l0: ['długość wyboczeniowa', 'm'], stezony: ['stężony'], droga: ['jak oddaje siły'], metoda: ['metoda'], imperfekcja: ['imperfekcja'], przyblizoneAB: ['przybliżone A i B'], udzialDlugotrwaly: ['udział obciążeń długotrwałych', BEZ], pelzanie: ['współczynnik pełzania', BEZ], wSwietle: ['wysokość w świetle', 'm'], sztywnoscRygli: ['udział sztywności zarysowanych rygli', BEZ],
  rozpietosc: ['rozpiętość', 'm'], gatunek: ['gatunek stali'], trzyma: ['co trzyma górny pas'], gdzie: ['miejsca belek poprzecznych', 'm'], 'strop.rozstaw': ['rozstaw belek', 'm'], obciazenieNa: ['na czym leży obciążenie'],
  grubosc: ['grubość', 'mm'], narozaMogaSieUniesc: ['naroża mogą się unieść'], kratownica: ['pręt kratownicy'], skladanie: ['składanie sił'], nr: ['która sztuka', BEZ],

  przesun: ['odstęp kopii'], razy: ['liczba kopii', BEZ], polacz: ['pręty między kopiami'], lustro: ['odbicie w lustrze'], 'lustro.os': ['oś w poprzek lustra'], 'lustro.miejsce': ['położenie lustra', 'm'], 'kopia.obrot': ['obrót kopii'], wokol: ['oś obrotu'], srodek: ['środek obrotu'], stopnie: ['kąt obrotu', '°'],

  gammaC: ['γ_C', BEZ], gammaS: ['γ_S', BEZ], alfaCC: ['α_cc', BEZ], alfaCT: ['α_ct', BEZ], cotTheta: ['cot θ', BEZ], cotThetaMin: ['najmniejsze cot θ', BEZ], cotThetaMax: ['największe cot θ', BEZ], kombinacja: ['kombinacja'], gammaGsup: ['γ_G niekorzystne', BEZ], gammaGinf: ['γ_G korzystne', BEZ], gammaQ: ['γ_Q', BEZ], ksi: ['ξ', BEZ], szachownica: ['przęsła na zmianę'], wMax: ['graniczna rysa', 'mm'], ugiecieGraniczne: ['graniczne ugięcie L/n', BEZ],
  pozar: ['pożar'], wymagana: ['wymagana odporność R', 'min'], odpornosc: ['wymagana odporność R', 'min'], strony: ['grzane ściany'], stalNaZimno: ['pręty obrobione na zimno'], oslona: ['osłona', 'mm'],
} as const satisfies { readonly [klucz: string]: Pole };

const W_METRACH = {
  x: { nazwa: 'miejsce', gdzie: ['srodek', 'podpory', 'przeguby', 'podpora', 'przegub', 'obciazenia', 'obciazenie', 'wezly', 'od', 'do', 'otwory', 'otwor', 'obrys', 'obszar'] },
  y: { nazwa: 'miejsce w górę', gdzie: ['srodek', 'podpora', 'obciazenie', 'wezly', 'od', 'do', 'otwory', 'otwor', 'obrys', 'obszar'] },
  z: { nazwa: 'miejsce ku patrzącemu', gdzie: ['srodek', 'wezly', 'od', 'do'] },
} as const;

const O_ILE = { 'przesun.x': ['przesunięcie w prawo', 'm'], 'przesun.y': ['przesunięcie w górę', 'm'], 'przesun.z': ['przesunięcie ku patrzącemu', 'm'] } as const;

const WSPOLRZEDNE = Object.entries(W_METRACH).flatMap(([os, { nazwa, gdzie }]) => gdzie.map((rodzic): [string, Pole] => [`${rodzic}.${os}`, [nazwa, 'm']]));

export const POLA: ReadonlyMap<string, Pole> = new Map([...Object.entries<Pole>(NAZWY), ...Object.entries<Pole>(O_ILE), ...WSPOLRZEDNE]);

export interface OpisPola {
  nazwa: string;
  jednostka?: string;
}

export function pole(rodzic: string, klucz: string): OpisPola | null {
  const p = POLA.get(`${rodzic}.${klucz}`) ?? POLA.get(klucz);

  if (p === undefined) return null;
  const [nazwa, jednostka] = p;

  return jednostka === undefined ? { nazwa } : { nazwa, jednostka };
}

export const poleSciezki = (gdzie: string): OpisPola | null => {
  const k = gdzie.split('.').filter((v) => !v.startsWith('<'));

  return pole(k.at(-2) ?? '', k.at(-1)!);
};

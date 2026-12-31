export type WartoscKrajowa = number | string | readonly number[];

type Pakiet = 'silnik' | 'powierzchnie' | 'uklady';

export interface ParametrKrajowy {
  readonly punkt: string;
  readonly nazwa: string;
  readonly zalecana: WartoscKrajowa;
  readonly polska: WartoscKrajowa;
}

export interface ParametrLiczony extends ParametrKrajowy {
  readonly gdzie: readonly Pakiet[];
}

export interface ParametryPominiete {
  readonly dlaczego: string;
  readonly parametry: readonly ParametrKrajowy[];
}

const WYDANIE = 'Ap3:2018';

export const PUNKTY_ZALACZNIKA = {
  '2.3.3(3)': 'NA.2.1',
  '2.4.2.4(1)': 'NA.2.2',
  '3.1.2(4)': 'NA.2.3',
  '3.2.2(3)P': 'NA.2.4',
  '6.2.3(2)': 'NA.2.5',
  '7.2(2)': 'NA.2.6',
  '9.5.2(1)': 'NA.2.7',
  'A.2.1(2)': 'NA.2.8',
  'J.3(2)': 'NA.2.9',
} as const;

export const wZalaczniku = (punkt: keyof typeof PUNKTY_ZALACZNIKA): string => `${PUNKTY_ZALACZNIKA[punkt]} w ${WYDANIE}`;

const SILNIK = ['silnik'] as const;

const POWIERZCHNIE = ['powierzchnie'] as const;

const SILNIK_I_POWIERZCHNIE = ['silnik', 'powierzchnie'] as const;

const jakZaleca = <const W extends WartoscKrajowa, const G extends ParametrLiczony['gdzie']>(gdzie: G, punkt: string, nazwa: string, wartosc: W) =>
  ({ gdzie, punkt, nazwa, zalecana: wartosc, polska: wartosc }) as const;

export const PARAMETRY_LICZONE = {
  gammaC: { gdzie: SILNIK, punkt: '2.4.2.4(1)', nazwa: 'γ_C w zwykłej sytuacji', zalecana: 1.5, polska: 1.4 },
  gammaS: jakZaleca(SILNIK, '2.4.2.4(1)', 'γ_S w zwykłej sytuacji', 1.15),
  gammaCWyjatkowa: jakZaleca(SILNIK, '2.4.2.4(1)', 'γ_C w sytuacji wyjątkowej', 1.2),
  gammaSWyjatkowa: jakZaleca(SILNIK, '2.4.2.4(1)', 'γ_S w sytuacji wyjątkowej', 1),
  gammaUzytkowalnosci: jakZaleca(SILNIK, '2.4.2.4(2)', 'γ_C i γ_S w użytkowalności', 1),
  najmocniejszyBeton: jakZaleca(SILNIK, '3.1.2(2)P', 'f_ck najmocniejszego betonu, MPa', 90),
  starszyBeton: { gdzie: SILNIK, punkt: '3.1.2(4)', nazwa: 'k_t, gdy wytrzymałość zbadano po 28. dniu', zalecana: 0.85, polska: 1 },
  alfaCC: jakZaleca(SILNIK, '3.1.6(1)P', 'α_cc', 1),
  alfaCT: jakZaleca(SILNIK, '3.1.6(2)P', 'α_ct', 1),
  klasaKonstrukcji: jakZaleca(SILNIK, '4.4.1.2(5)', 'klasa konstrukcji na 50 lat', 4),
  klasaNaStoLat: jakZaleca(SILNIK, '4.4.1.2(5)', 'o ile klasa rośnie na 100 lat', 2),
  klasaPlyty: jakZaleca(SILNIK, '4.4.1.2(5)', 'o ile klasa maleje w płycie', 1),
  klasaMocnegoBetonu: jakZaleca(SILNIK, '4.4.1.2(5)', 'o ile klasa maleje przy mocnym betonie', 1),
  mocnyBeton: jakZaleca(SILNIK, '4.4.1.2(5)', 'f_ck mocnego betonu w X0, XC1, XC2, XC3, XC4, XD1, XD2, XD3, XS1, XS2, XS3, MPa', [30, 30, 35, 35, 40, 40, 40, 45, 40, 45, 45]),
  otulinaS2: jakZaleca(SILNIK, '4.4.1.2(5)', 'c_min,dur w klasie S2 dla X0, XC1, XC2, XC3, XC4, XD1, XD2, XD3, XS1, XS2, XS3, mm', [10, 10, 15, 15, 20, 25, 30, 35, 25, 30, 35]),
  otulinaS3: jakZaleca(SILNIK, '4.4.1.2(5)', 'c_min,dur w klasie S3, te same środowiska, mm', [10, 10, 20, 20, 25, 30, 35, 40, 30, 35, 40]),
  otulinaS4: jakZaleca(SILNIK, '4.4.1.2(5)', 'c_min,dur w klasie S4, te same środowiska, mm', [10, 15, 25, 25, 30, 35, 40, 45, 35, 40, 45]),
  otulinaS5: jakZaleca(SILNIK, '4.4.1.2(5)', 'c_min,dur w klasie S5, te same środowiska, mm', [15, 20, 30, 30, 35, 40, 45, 50, 40, 45, 50]),
  otulinaS6: jakZaleca(SILNIK, '4.4.1.2(5)', 'c_min,dur w klasie S6, te same środowiska, mm', [20, 25, 35, 35, 40, 45, 50, 55, 45, 50, 55]),
  dodatekOtuliny: jakZaleca(SILNIK, '4.4.1.2(6)', 'Δc_dur,γ, mm', 0),
  odchylkaOtuliny: jakZaleca(SILNIK, '4.4.1.3(1)P', 'Δc_dev, mm', 10),
  otulinaNaPodlozu: jakZaleca(SILNIK, '4.4.1.3(4)', 'otulina na przygotowanym podłożu, mm', 40),
  otulinaNaGruncie: jakZaleca(SILNIK, '4.4.1.3(4)', 'otulina wprost na gruncie, mm', 75),
  przechyl: jakZaleca(['silnik', 'uklady'], '5.2(5)', 'θ_0, rad', 1 / 200),
  smukloscGraniczna: jakZaleca(SILNIK, '5.8.3.1(1)', 'liczba przed A·B·C w λ_lim', 20),
  gammaCE: jakZaleca(SILNIK, '5.8.6(3)', 'γ_CE', 1.2),
  scinanieZPretow: jakZaleca(SILNIK, '6.2.2(1)', 'C_Rd,c razy γ_C', 0.18),
  scinanieNajmniej: jakZaleca(SILNIK, '6.2.2(1)', 'liczba we wzorze na v_min', 0.035),
  scinanieOdSciskania: jakZaleca(SILNIK, '6.2.2(1)', 'k_1, udział ściskania', 0.15),
  ni: jakZaleca(SILNIK_I_POWIERZCHNIE, '6.2.2(6)', 'ν przed poprawką na klasę betonu', 0.6),
  niOdKlasy: jakZaleca(SILNIK_I_POWIERZCHNIE, '6.2.2(6)', 'dzielnik f_ck w ν, MPa', 250),
  cotThetaMin: jakZaleca(SILNIK, '6.2.3(2)', 'najmniejszy cot θ', 1),
  cotThetaMax: { gdzie: SILNIK, punkt: '6.2.3(2)', nazwa: 'największy cot θ', zalecana: 2.5, polska: 2 },
  niKrzyzulca: jakZaleca(SILNIK, '6.2.3(3)', 'ν_1·α_cw jako część ν, bez sprężenia', 1),
  polkaCotMin: jakZaleca(SILNIK, '6.2.4(4)', 'najmniejszy cot θ_f', 1),
  polkaSciskanaCotMax: jakZaleca(SILNIK, '6.2.4(4)', 'największy cot θ_f w półce ściskanej', 2),
  polkaRozciaganaCotMax: jakZaleca(SILNIK, '6.2.4(4)', 'największy cot θ_f w półce rozciąganej', 1.25),
  polkaBezPretow: jakZaleca(SILNIK, '6.2.4(6)', 'część f_ctd, do której półka nie wymaga prętów', 0.4),
  przebicieZPretow: jakZaleca(SILNIK, '6.4.4(1)', 'C_Rd,c razy γ_C', 0.18),
  przebicieNajmniej: jakZaleca(SILNIK, '6.4.4(1)', 'liczba we wzorze na v_min', 0.035),
  przebiciePrzyLicu: jakZaleca(SILNIK, '6.4.5(3)', 'v_Rd,max do ν·f_cd, po poprawce AC:2010', 0.4),
  niPrim: jakZaleca(SILNIK_I_POWIERZCHNIE, '6.5.2(2)', 'dzielnik f_ck w ν′, MPa', 250),
  wezelSciskany: jakZaleca(SILNIK_I_POWIERZCHNIE, '6.5.4(4)', 'k_1, węzeł bez ściągów', 1),
  wezelZeSciagiem: jakZaleca(SILNIK_I_POWIERZCHNIE, '6.5.4(4)', 'k_2, ściągi w jednym kierunku', 0.85),
  wezelZeSciagami: jakZaleca(POWIERZCHNIE, '6.5.4(4)', 'k_3, ściągi w dwóch kierunkach', 0.75),
  naprezenieBetonu: { gdzie: SILNIK, punkt: '7.2(2)', nazwa: 'k_1, część f_ck w kombinacji charakterystycznej', zalecana: 0.6, polska: 1 },
  pelzanieLiniowe: jakZaleca(SILNIK, '7.2(3)', 'k_2, część f_ck w kombinacji prawie stałej', 0.45),
  naprezenieStali: jakZaleca(SILNIK, '7.2(5)', 'k_3, część f_yk', 0.8),
  rysa: jakZaleca(SILNIK, '7.3.1(5)', 'w_max w X0, XC1, XC2, XC3, XC4, XD1, XD2, XD3, XS1, XS2, XS3, mm, po poprawce AC:2010', [0.4, 0.4, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3]),
  rozstawRysOdOtuliny: jakZaleca(SILNIK, '7.3.4(3)', 'k_3', 3.4),
  rozstawRysOdPretow: jakZaleca(SILNIK, '7.3.4(3)', 'k_4', 0.425),
  smukloscSwobodnej: jakZaleca(SILNIK, '7.4.2(2)', 'K belki swobodnie podpartej', 1),
  smukloscSkrajnego: jakZaleca(SILNIK, '7.4.2(2)', 'K skrajnego przęsła', 1.3),
  smukloscWewnetrznego: jakZaleca(SILNIK, '7.4.2(2)', 'K wewnętrznego przęsła', 1.5),
  smukloscWspornika: jakZaleca(SILNIK, '7.4.2(2)', 'K wspornika', 0.4),
  odstepOdSrednicy: jakZaleca(SILNIK, '8.2(2)', 'k_1, odstęp prętów w średnicach', 1),
  odstepOdKruszywa: jakZaleca(SILNIK, '8.2(2)', 'k_2, zapas ponad kruszywo, mm', 5),
  giecieCienkich: jakZaleca(SILNIK, '8.3(2)', 'średnica gięcia do fi 16, w średnicach pręta', 4),
  giecieGrubych: jakZaleca(SILNIK, '8.3(2)', 'średnica gięcia ponad fi 16, w średnicach pręta', 7),
  grubyPret: jakZaleca(SILNIK, '8.8(1)', 'pręt grubszy ma dodatkowe zasady, mm', 32),
  minimumOdRysy: jakZaleca(SILNIK_I_POWIERZCHNIE, '9.2.1.1(1)', 'A_s,min, liczba przed f_ctm/f_yk', 0.26),
  minimumStale: jakZaleca(SILNIK_I_POWIERZCHNIE, '9.2.1.1(1)', 'A_s,min, część b_t·d', 0.0013),
  najwiecejPretow: jakZaleca(SILNIK, '9.2.1.1(3)', 'A_s,max, część przekroju belki', 0.04),
  goraPrzyPodporze: jakZaleca(SILNIK, '9.2.1.2(1)', 'β_1, część momentu z przęsła', 0.15),
  dolDoPodpory: jakZaleca(SILNIK, '9.2.1.4(1)', 'β_2, część prętów z przęsła', 0.25),
  najmniejStrzemion: jakZaleca(SILNIK, '9.2.2(5)', 'ρ_w,min, liczba przed √f_ck/f_yk', 0.08),
  strzemionaWzdluz: jakZaleca(SILNIK, '9.2.2(6)', 's_l,max do d, strzemiona pionowe', 0.75),
  ramionaWPoprzek: jakZaleca(SILNIK, '9.2.2(8)', 's_t,max do d', 0.75),
  ramionaNajdalej: jakZaleca(SILNIK, '9.2.2(8)', 's_t,max, mm', 600),
  plytaGlowne: jakZaleca(SILNIK_I_POWIERZCHNIE, '9.3.1.1(3)', 'rozstaw prętów głównych do grubości płyty', 3),
  plytaGlowneNajdalej: jakZaleca(SILNIK_I_POWIERZCHNIE, '9.3.1.1(3)', 'rozstaw prętów głównych, mm', 400),
  plytaGlowneWazne: jakZaleca(SILNIK_I_POWIERZCHNIE, '9.3.1.1(3)', 'to samo pod siłą i przy największym momencie, do grubości', 2),
  plytaGlowneWazneNajdalej: jakZaleca(SILNIK_I_POWIERZCHNIE, '9.3.1.1(3)', 'to samo pod siłą i przy największym momencie, mm', 250),
  plytaRozdzielczeWazne: jakZaleca(SILNIK, '9.3.1.1(3)', 'pręty rozdzielcze pod siłą i przy największym momencie, do grubości', 3),
  plytaRozdzielczeWazneNajdalej: jakZaleca(SILNIK, '9.3.1.1(3)', 'pręty rozdzielcze pod siłą i przy największym momencie, mm', 400),
  slupNajcienszyPret: { gdzie: SILNIK, punkt: '9.5.2(1)', nazwa: 'najcieńszy pręt słupa, mm', zalecana: 8, polska: 6 },
  slupMinimumOdSily: jakZaleca(SILNIK, '9.5.2(2)', 'A_s,min, liczba przed N_Ed/f_yd', 0.1),
  slupMinimumStale: jakZaleca(SILNIK, '9.5.2(2)', 'A_s,min, część przekroju', 0.002),
  slupNajwiecej: jakZaleca(SILNIK, '9.5.2(3)', 'A_s,max, część przekroju poza zakładem', 0.04),
  slupStrzemionaOdSrednicy: jakZaleca(SILNIK, '9.5.3(3)', 'rozstaw strzemion w najcieńszych średnicach', 20),
  slupStrzemionaOdBoku: jakZaleca(SILNIK, '9.5.3(3)', 'rozstaw strzemion do mniejszego boku', 1),
  slupStrzemionaNajdalej: jakZaleca(SILNIK, '9.5.3(3)', 'rozstaw strzemion, mm', 400),
  tarczaCzesc: jakZaleca(POWIERZCHNIE, '9.7(1)', 'siatka na jednej powierzchni, część przekroju', 0.001),
  tarczaNajmniej: jakZaleca(POWIERZCHNIE, '9.7(1)', 'siatka na jednej powierzchni, mm²/m', 150),
  stopaNajcienszyPret: jakZaleca(SILNIK, '9.8.2.1(1)', 'najcieńszy pręt stopy, mm', 8),
  stopaBezStrzemion: jakZaleca(SILNIK, '9.8.4(1)', 'q_2, nacisk gruntu, do którego stopy nie trzeba zbroić na rozszczepienie, MPa', 5),
  strzemionaWStopie: jakZaleca(SILNIK, '9.8.4(1)', 'najcieńsze zbrojenie na rozszczepienie, mm', 8),
  betonZGotowejKonstrukcji: jakZaleca(SILNIK, 'A.2.3(1)', 'η, zmniejszenie γ_C', 0.85),
  gammaCNajmniej: jakZaleca(SILNIK, 'A.2.3(1)', 'γ_C,red4, najmniejsze γ_C po zmniejszeniach', 1.3),
  klasaDoSrodowiska: jakZaleca(SILNIK, 'E.1(2)', 'najmniejsze f_ck w X0, XC1, XC2, XC3, XC4, XD1, XD2, XD3, XS1, XS2, XS3, MPa', [12, 20, 25, 30, 30, 30, 30, 35, 30, 35, 35]),
} as const satisfies Readonly<Record<string, ParametrLiczony>>;

type Liczone = typeof PARAMETRY_LICZONE;

export type LiczoneW<P extends Pakiet> = { [K in keyof Liczone]: P extends Liczone[K]['gdzie'][number] ? K : never }[keyof Liczone];

type Wiersz = readonly [punkt: string, nazwa: string, zalecana: WartoscKrajowa, polska?: WartoscKrajowa];

const pomin = (dlaczego: string, wiersze: readonly Wiersz[]): ParametryPominiete =>
  ({ dlaczego, parametry: wiersze.map(([punkt, nazwa, zalecana, polska = zalecana]) => ({ punkt, nazwa, zalecana, polska })) });

export const PARAMETRY_POMINIETE: readonly ParametryPominiete[] = [
  pomin('Program nie sprawdza dylatacji, tylko o nich przypomina.', [
    ['2.3.3(3)', 'd_joint, ściany niezbrojone na zewnątrz, m', 30, 5],
    ['2.3.3(3)', 'd_joint, ściany zbrojone i nieocieplone dachy na zewnątrz, m', 30, 20],
    ['2.3.3(3)', 'd_joint, szkielet żelbetowy na zewnątrz, m', 30, 30],
    ['2.3.3(3)', 'd_joint, ogrzewany budynek monolityczny, m', 30, 30],
    ['2.3.3(3)', 'd_joint, ogrzewany budynek prefabrykowany, m', 30, 50],
    ['2.3.3(3)', 'd_joint, ogrzewana hala do 5 m wysokości, m', 30, 60],
    ['2.3.3(3)', 'd_joint, ogrzewana hala od 8 m wysokości, m', 30, 90],
  ]),
  pomin('Program nie liczy konstrukcji sprężonych.', [
    ['2.4.2.2(1)', 'γ_P,fav', 1], ['2.4.2.2(2)', 'γ_P,unfav przy stateczności', 1.3], ['2.4.2.2(3)', 'γ_P,unfav przy skutkach miejscowych', 1.2],
    ['3.3.4(5)', 'k, ciągliwość cięgien', 1.1], ['3.3.6(7)', 'ε_ud do ε_uk cięgien', 0.9],
    ['4.4.1.2(3)', 'otulina splotu w średnicach', 1.5], ['4.4.1.2(3)', 'otulina drutu nagniatanego w średnicach', 2.5],
    ['5.10.1(6)', 'ochrona przed kruchym zniszczeniem', 'do wyboru metody z normy'],
    ['5.10.2.1(1)P', 'k_1, k_2', [0.8, 0.9]], ['5.10.2.1(2)', 'k_3', 0.95], ['5.10.2.2(4)', 'k_4, k_5, %', [50, 30]], ['5.10.2.2(5)', 'k_6', 0.7],
    ['5.10.3(2)', 'k_7, k_8', [0.75, 0.85]], ['5.10.8(2)', 'Δσ_p,ULS, MPa', 100], ['5.10.8(3)', 'γ_ΔP,sup, γ_ΔP,inf', [1.2, 0.8]],
    ['5.10.9(1)P', 'r_sup, r_inf w strunobetonie i kablobetonie', [1.05, 0.95, 1.1, 0.9]],
    ['7.2(5)', 'k_5, średnie naprężenie cięgien', 0.75], ['7.3.2(4)', 'σ_ct,p', 'f_ct,eff'],
  ]),
  pomin('Program nie sprawdza zmęczenia.', [
    ['2.4.2.3(1)', 'γ_F,fat', 1], ['6.8.4(1)', 'pręty proste: N*, k_1, k_2, Δσ_Rsk', [1e6, 5, 9, 162.5]], ['6.8.4(1)', 'pręty spajane: N*, k_1, k_2, Δσ_Rsk', [1e7, 3, 5, 58.5]],
    ['6.8.4(1)', 'łączniki: N*, k_1, k_2, Δσ_Rsk', [1e7, 3, 5, 35]], ['6.8.4(5)', 'k_2 przy korozji', 5], ['6.8.6(1)', 'k_1, k_2, MPa', [70, 35]], ['6.8.6(3)', 'k_3', 0.9],
    ['6.8.7(1)', 'N', 1e6], ['6.8.7(1)', 'k_1', 0.85], ['C.1(1)', 'β do f_yk', 0.6], ['C.1(1)', 'zakres naprężeń prętów i siatek, MPa', [150, 100]],
  ]),
  pomin('Skurcz program liczy tylko w użytkowalności, bez współczynnika.', [['2.4.2.1(1)', 'γ_SH', 1]]),
  pomin('Program nie liczy pali, belek podwalinowych ani oczepów.', [
    ['2.4.2.5(2)', 'k_f', 1.1], ['9.8.1(3)', 'najcieńszy pręt oczepu, mm', 8], ['9.8.3(1)', 'najcieńszy pręt belki podwalinowej, mm', 8], ['9.8.3(2)', 'q_1, kN/m', 10],
    ['9.8.5(3)', 'pal do 0,5 m²: część przekroju', 0.005], ['9.8.5(3)', 'pal od 0,5 do 1 m², cm²', 25],
    ['9.8.5(3)', 'pal ponad 1 m²: część przekroju', 0.0025],
  ]),
  pomin('Najmocniejsza stal w programie ma f_yk = 500 MPa.', [['3.2.2(3)P', 'największe f_yk, MPa', 600]]),
  pomin('Stal ma w programie poziomą gałąź, a wtedy norma nie ogranicza wydłużenia.', [['3.2.7(2)', 'ε_ud do ε_uk', 0.9]]),
  pomin('Program nie schodzi do tej klasy, bo nie zna kontroli jakości betonu. Otulina wychodzi większa albo taka sama.', [
    ['4.4.1.2(5)', 'najniższa klasa konstrukcji', 1], ['4.4.1.2(5)', 'c_min,dur w klasie S1 dla X0, XC1, XC2, XC3, XC4, XD1, XD2, XD3, XS1, XS2, XS3, mm', [10, 10, 10, 10, 15, 20, 25, 30, 20, 25, 30]],
    ['4.4.1.2(5)', 'o ile klasa maleje przy kontroli jakości', 1],
  ]),
  pomin('Zalecane zero nie zmienia otuliny, więc program nie pyta o stal nierdzewną ani o powłokę betonu.', [['4.4.1.2(7)', 'Δc_dur,st, mm', 0], ['4.4.1.2(8)', 'Δc_dur,add, mm', 0]]),
  pomin('Program nie zna ścierania.', [['4.4.1.2(13)', 'k_1, k_2, k_3, mm', [5, 10, 15]]]),
  pomin('Mniejszą odchyłkę wpisuje projektant.', [['4.4.1.3(3)', 'Δc_dev od, do przy pomiarach otuliny, mm', [5, 10]], ['4.4.1.3(3)', 'Δc_dev od, do w prefabrykatach, mm', [0, 10]]]),
  pomin('Program szuka najgorszego ustawienia przęsło po przęśle, więc obejmuje oba uproszczone.', [['5.1.3(1)P', 'uproszczone ustawienia', 'co drugie przęsło i dwa sąsiednie']]),
  pomin('Program nie wyrównuje momentów w belkach, a w płycie robi to metodą plastyczną z 5.6.2.', [
    ['5.5(4)', 'k_1, k_3, k_5, k_6', [0.44, 0.54, 0.7, 0.8]], ['5.5(4)', 'k_2, k_4', '1,25·(0,6 + 0,0014/ε_cu2)'], ['5.6.3(4)', 'θ_pl,d', 'rysunek 5.6N'],
  ]),
  pomin('Czy pominąć drugi rząd ramy, program sprawdza wprost, według 5.8.2(6).', [['5.8.3.3(1)', 'k_1', 0.31], ['5.8.3.3(2)', 'k_2', 0.62]]),
  pomin('To wybór metody. Program liczy obiema, a decyduje projektant.', [['5.8.5(1)', 'metoda drugiego rzędu', 'nominalna sztywność albo krzywizna']]),
  pomin('Program liczy β z momentu.', [['6.4.3(6)', 'β słupa w środku, na krawędzi i w narożu', [1.15, 1.4, 1.5]]]),
  pomin('W stopie program nie zna siły, która ściskałaby ją z boków.', [['6.4.4(1)', 'k_1', 0.1]]),
  pomin('Program nie dobiera zbrojenia na przebicie.', [['6.4.5(4)', 'k, ostatni obwód do d', 1.5]]),
  pomin('Program nie korzysta z większej wytrzymałości węzła ściskanego z trzech stron.', [['6.5.4(6)', 'k_4', 3]]),
  pomin('Program nie wyróżnia naprężeń od odkształceń wymuszonych, więc trzyma się ostrzejszej granicy k_3.', [['7.2(5)', 'k_4', 1]]),
  pomin('Program nie sprawdza smukłości stropów płaskich.', [['7.4.2(2)', 'K stropu płaskiego', 1.2]]),
  pomin('Program nie zna prętów spajanych.', [['8.3(2)', 'średnica gięcia prętów spajanych', 'tablica 8.1N b'], ['8.6(2)', 'F_btd', 'l_td·φ_t·σ_td, najwyżej F_wd']]),
  pomin('Program nie zna prętów odgiętych.', [['9.2.2(4)', 'β_3, najmniejszy udział strzemion', 0.5], ['9.2.2(7)', 's_b,max do d·(1 + cot α)', 0.6]]),
  pomin('Pręty rozdzielcze program sprawdza wszędzie ostrzejszym warunkiem, tym z miejsca największego momentu.', [['9.3.1.1(3)', 'rozstaw prętów rozdzielczych do grubości', 3.5], ['9.3.1.1(3)', 'rozstaw prętów rozdzielczych, mm', 450]]),
  pomin('Słup, który ma do 4% prętów poza zakładem, na zakładzie nie przekroczy 8%.', [['9.5.2(3)', 'A_s,max, część przekroju na zakładzie', 0.08]]),
  pomin('Ściany program liczy jako tarcze, według 9.7.', [['9.6.2(1)', 'A_s,vmin, A_s,vmax, część przekroju', [0.002, 0.04]], ['9.6.3(1)', 'A_s,hmin: część zbrojenia pionowego i przekroju', [0.25, 0.001]]]),
  pomin('Program nie sprawdza powiązań na wypadek zniszczenia części budynku.', [
    ['9.10.2.2(2)', 'q_1, kN/m, i Q_2, kN', [10, 70]], ['9.10.2.3(3)', 'F_tie,int, kN/m', 20], ['9.10.2.3(4)', 'q_3, kN/m, i Q_4, kN', [20, 70]], ['9.10.2.4(2)', 'f_tie,fac, kN/m, i F_tie,col, kN', [20, 150]],
  ]),
  pomin('Program nie zna betonu lekkiego.', [
    ['11.3.5(1)P', 'α_lcc', 0.85], ['11.3.5(2)P', 'α_lct', 0.85], ['11.3.7(1)', 'k z piaskiem i z samym kruszywem lekkim', [1.1, 1]], ['11.6.1(1)', 'C_lRd,c razy γ_C, liczba w v_l,min, k_1', [0.15, 0.028, 0.15]],
    ['11.6.1(2)', 'tablica v_l,min', 'tablica 11.6.1N'], ['11.6.2(1)', 'ν_1 przed poprawką na klasę betonu', 0.5], ['11.6.4.1(1)', 'k_2', 0.08],
  ]),
  pomin('Program nie liczy konstrukcji niezbrojonych.', [['12.3.1(1)', 'α_cc,pl, α_ct,pl', [0.8, 0.8]], ['12.6.3(2)', 'k', 1.5]]),
  pomin('Program nie zmniejsza współczynników za kontrolę wykonania. Projektant może wpisać własne.', [
    ['A.2.1(1)', 'γ_S,red1', 1.1], ['A.2.1(2)', 'γ_C,red1', 1.4, 1.35], ['A.2.2(1)', 'γ_S,red2, γ_C,red2', [1.05, 1.45]], ['A.2.2(2)', 'γ_C,red3', 1.35],
  ]),
  pomin('Program nie ocenia wyników badań stali.', [['C.1(3)', 'a dla f_yk, MPa, oraz dla k i ε_uk', [10, 0]], ['C.1(3)', 'granice f_yk, k i ε_uk do wartości charakterystycznej', [0.97, 1.03, 0.98, 1.02, 0.8]]]),
  pomin('Program nie zna zbrojenia przypowierzchniowego, naroży ram ani krótkich wsporników.', [
    ['J.1(2)', 'A_s,surf,min do A_ct,ext', 0.01], ['J.2.2(2)', 'tan θ od, do', [0.4, 1]], ['J.3(2)', 'k_1, strzemiona poziome wspornika', 0.25, 0.5], ['J.3(3)', 'k_2, strzemiona pionowe wspornika', 0.5],
  ]),
];

import type { Uklad } from '@strzemie/uklady';
import { dlugoscCiagu, pret } from '@strzemie/edycja/uklad';
import { skladnik, type Pytanie } from './pytanie.ts';
import { LiczbaZMiejscem, NAD_KONCEM, Slad, type LiczbaZWzorem } from './slad.ts';
import { cienszePrety, grupaPretow, innaWysokosc, inneStrzemiona, jedenPretWiecej, mocniejszyBeton, rygiel } from './zmiany.ts';
import { Nazwa, Zdanie } from './zdanie.ts';

const PRZY_KONCU = 0.02;

const MOMENT = 'M_{Ed,y}';

const NOSNOSC_ZGINANIA = 'M_{Rd}';

const zWykorzystania = (slad: Slad, dzial: string): LiczbaZMiejscem | null => LiczbaZMiejscem.zWarunku(slad, dzial, 'granica');

const zeSladuRygla = (s: Slad | null | undefined, dzial: string, symbol: string): LiczbaZWzorem | null => (s ? LiczbaZMiejscem.zeSladu(s, dzial, symbol) : null);

export function pytaniaRygla(u: Uklad, id: string): Pytanie[] {
  const slad = Slad.rygla(u, id);

  if (!slad) return [];
  const nazwa = Nazwa.preta(u, id);
  const { od, do: dokad } = pret(u, id);
  const wspolne = { element: 'rygiel', rozumienie: false, cwiczenie: null, zmiana: null } as const;
  const wynik: (Pytanie | null)[] = [];

  const [gdzie, moment] = [LiczbaZMiejscem.zWarunku(slad, 'zginanie', 'x'), LiczbaZMiejscem.zeSladu(slad, 'zginanie', MOMENT)];
  const L = dlugoscCiagu(u, [id]);
  const przyWezle = gdzie && (gdzie.wartosc < PRZY_KONCU * L ? od : gdzie.wartosc > (1 - PRZY_KONCU) * L ? dokad : null);

  wynik.push(gdzie && moment && {
    ...wspolne, rozumienie: true, id: 'rygiel-strona', krok: moment,
    tresc: przyWezle === null ? Zdanie.z('W ryglu ', nazwa, ' o zginaniu decyduje przekrój ', gdzie, ' od węzła ', Nazwa.wezla(u, od), '. Którą stronę rozciąga tam moment?')
      : Zdanie.z('W ryglu ', nazwa, ' o zginaniu decyduje przekrój przy węźle ', Nazwa.wezla(u, przyWezle), '. Którą stronę rozciąga tam moment?'),
    odpowiedz: { rodzaj: 'znak', decyduje: moment, dodatnia: Zdanie.z('Dół rygla'), ujemna: Zdanie.z('Górę rygla') },
  });

  for (const [koniec, wezel] of [['do', dokad], ['od', od]] as const) {
    const potrzeba = LiczbaZMiejscem.zeSladu(slad, NAD_KONCEM[koniec], 'A_{s1}');

    if (!potrzeba) continue;
    wynik.push({
      ...wspolne, id: 'rygiel-ile-gora', tresc: Zdanie.z('Jakie pole prętów górnych jest potrzebne w ryglu ', nazwa, ' przy węźle ', Nazwa.wezla(u, wezel), '?'),
      odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('potrzebne pole prętów górnych'), wlasciwa: potrzeba }, krok: potrzeba,
    });
    break;
  }

  const [VEd, sam] = [LiczbaZMiejscem.zWarunku(slad, 'scinanie', 'wartosc'), LiczbaZMiejscem.zeSladu(slad, 'scinanie', 'V_{Rd,c}')];

  wynik.push(VEd && sam && {
    ...wspolne, rozumienie: true, id: 'rygiel-czy-strzemiona', tresc: Zdanie.z('Czy beton w ryglu ', nazwa, ' przeniósłby siłę poprzeczną bez strzemion?'),
    krok: sam,
    odpowiedz: { rodzaj: 'porownanie', lewa: VEd, prawa: sam, coLewa: Zdanie.z('siła'), coPrawa: Zdanie.z('sam beton przenosi'), wieksza: Zdanie.z('Nie, strzemiona są potrzebne z obliczeń'), nieWieksza: Zdanie.z('Tak, wystarczą najmniejsze strzemiona z normy') },
  });

  const strzemiona = inneStrzemiona(u, id);
  const zeStrzemionami = Slad.rygla(strzemiona.u, id);
  const [VRd, VRdPo] = [zWykorzystania(slad, 'scinanie'), zeStrzemionami && zWykorzystania(zeStrzemionami, 'scinanie')];
  const odStrzemion = skladnik(LiczbaZMiejscem.zeSladu(slad, 'scinanie', 'V_{Rd,s}'), zeSladuRygla(zeStrzemionami, 'scinanie', 'V_{Rd,s}'));

  wynik.push(VRd && VRdPo && odStrzemion && {
    ...wspolne, id: 'rygiel-strzemiona', zmiana: { powod: Zdanie.z('Im gęściej stoją strzemiona, tym więcej ich przecina ukośna rysa, a każde przenosi swoją część siły.'), skladniki: [odStrzemion], widok: 'rygielZBoku', przed: u, warianty: [{ nazwa: Zdanie.z('co ', strzemiona.nowa), u: strzemiona.u }] }, tresc: Zdanie.z('Co się stanie z nośnością rygla ', nazwa, ' na ścinanie, gdy strzemiona będą wszędzie co ', strzemiona.nowa, '?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('nośność na ścinanie'), przed: VRd, po: VRdPo }, krok: odStrzemion.at(-1)!,
  });

  const [gorne, dolne] = [grupaPretow(u, id, 'gora'), grupaPretow(u, id, 'dol')];
  const [beton, wyzszy, wiecej] = [mocniejszyBeton(u, id), innaWysokosc(u, id, 1), gorne && jedenPretWiecej(u, id, gorne)];
  const zRygla = (z: Uklad | undefined, dzial: string, symbol: string): LiczbaZWzorem | null => zeSladuRygla(z && Slad.rygla(z, id), dzial, symbol);
  const MRd = (z: Uklad): LiczbaZMiejscem | null => zRygla(z, 'zginanie', NOSNOSC_ZGINANIA);
  const [teraz, zBetonem, zWysokoscia, zPretem] = [MRd(u), beton && MRd(beton.u), wyzszy && MRd(wyzszy.u), wiecej && MRd(wiecej.u)];

  const wKazdym = (symbol: string) => skladnik(...[u, beton?.u, wyzszy?.u, wiecej?.u].map((z) => zRygla(z, 'zginanie', symbol)));
  const [sila, ramie] = [wKazdym('F_{s1}'), wKazdym('z')];

  wynik.push(beton && wyzszy && wiecej && zBetonem && zWysokoscia && zPretem && sila && ramie && {
    ...wspolne, id: 'rygiel-co-pomoze', rozumienie: true, zmiana: { powod: Zdanie.z('Nośność na zginanie to siła w rozciąganych prętach razy jej ramię. Najwięcej daje to, co najbardziej powiększa jedno z nich.'), skladniki: [sila, ramie], widok: 'przekrojRygla', przed: u, warianty: [{ nazwa: Zdanie.z('beton ', beton.nowa), u: beton.u }, { nazwa: Zdanie.z('wysokość ', wyzszy.nowa), u: wyzszy.u }, { nazwa: Zdanie.z('górą ', wiecej.nowa), u: wiecej.u }] }, tresc: Zdanie.z('Co najbardziej zwiększy nośność rygla ', nazwa, ' na zginanie?'),
    odpowiedz: {
      rodzaj: 'najwieksza', co: Zdanie.z('nośność na zginanie'), przed: teraz,
      opcje: [{ nazwa: Zdanie.z('beton ', beton.nowa), ile: zBetonem }, { nazwa: Zdanie.z('wysokość ', wyzszy.nowa), ile: zWysokoscia }, { nazwa: Zdanie.z('górą ', wiecej.nowa), ile: zPretem }],
    },
    krok: sila[0],
  });

  const ciensze = gorne && cienszePrety(u, id, gorne);
  const [wk, wkPo] = [zRygla(u, 'sgu-rysa', 'w_k'), zRygla(ciensze?.u, 'sgu-rysa', 'w_k')];
  const rozstawRys = skladnik(...[u, ciensze?.u].map((z) => zRygla(z, 'sgu-rysa', 's_{r,max}')));

  wynik.push(gorne && ciensze && wk && wkPo && rozstawRys && {
    ...wspolne, id: 'rygiel-rysa', cwiczenie: 'cienszePrety', zmiana: { powod: Zdanie.z('Im cieńsze są pręty i im jest ich więcej, tym rysy powstają gęściej, a każda jest węższa.'), skladniki: [rozstawRys], widok: 'przekrojRygla', przed: u, warianty: [{ nazwa: Zdanie.z('górą ', ciensze.nowa), u: ciensze.u }] }, tresc: Zdanie.z('Górą zamiast ', Nazwa.pretowBelki(rygiel(u, id), gorne.id), ' dajesz ', ciensze.nowa, ', czyli prawie tyle samo stali. Co się stanie z szerokością rysy?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('szerokość rysy'), przed: wk, po: wkPo }, krok: rozstawRys.at(-1)!,
  });

  const AsMin = LiczbaZMiejscem.zeSladu(slad, 'zbrojenieMinimalne', 'A_{s,min}');

  wynik.push(AsMin && {
    ...wspolne, id: 'rygiel-minimum', tresc: Zdanie.z('Jakie najmniejsze pole prętów rozciąganych każe dać norma w ryglu ', nazwa, '?'),
    odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('najmniejsze pole prętów'), wlasciwa: AsMin }, krok: AsMin,
  });

  const cienszeDolne = dolne && cienszePrety(u, id, dolne);
  const [lb, lbPo] = [zRygla(u, 'zakotwienieNaPodporze', 'l_{b,rqd}'), zRygla(cienszeDolne?.u, 'zakotwienieNaPodporze', 'l_{b,rqd}')];

  wynik.push(dolne && cienszeDolne && lb && lbPo && {
    ...wspolne, id: 'rygiel-zakotwienie', cwiczenie: 'cienszePrety', zmiana: { powod: Zdanie.z('Siła w pręcie rośnie z jego polem, a przyczepność betonu tylko z obwodem. Dlatego przy tym samym naprężeniu cieńszy pręt kotwi się na krótszej długości.'), skladniki: [[lb, lbPo]], widok: 'przekrojRygla', przed: u, warianty: [{ nazwa: Zdanie.z('dołem ', cienszeDolne.nowa), u: cienszeDolne.u }] }, tresc: Zdanie.z('Dołem zamiast ', Nazwa.pretowBelki(rygiel(u, id), dolne.id), ' dajesz ', cienszeDolne.nowa, ', czyli prawie tyle samo stali. Co się stanie z długością zakotwienia nad podporą?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('podstawowa długość zakotwienia'), przed: lb, po: lbPo }, krok: lbPo,
  });

  const nizszy = innaWysokosc(u, id, -1);
  const [f, fPo] = [zRygla(u, 'sgu-ugiecie-1', 'f'), zRygla(nizszy?.u, 'sgu-ugiecie-1', 'f')];

  const smuklosc = skladnik(...[u, nizszy?.u].map((z) => zRygla(z, 'sgu-smuklosc-1', 'l/d')));

  wynik.push(nizszy && f && fPo && smuklosc && {
    ...wspolne, id: 'rygiel-ugiecie', rozumienie: true, zmiana: { powod: Zdanie.z('Im większa rozpiętość względem wysokości użytecznej, tym rygiel jest bardziej wiotki.'), skladniki: [smuklosc], widok: 'przekrojRygla', przed: u, warianty: [{ nazwa: Zdanie.z('wysokość ', nizszy.nowa), u: nizszy.u }] }, tresc: Zdanie.z('Rygiel ', nazwa, ' ma mieć tylko ', nizszy.nowa, ' wysokości. Co się stanie z ugięciem?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('ugięcie'), przed: f, po: fPo }, krok: smuklosc.at(-1)!,
  });

  return wynik.filter((p) => p !== null);
}

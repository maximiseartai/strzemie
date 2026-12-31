import type { Uklad } from '@strzemie/uklady';
import { dlugoscCiagu, pret } from '@strzemie/edycja/uklad';
import type { Pytanie } from './pytanie.ts';
import { Liczba, NAD_KONCEM, Slad } from './slad.ts';
import { cienszePrety, grupaPretow, innaWysokosc, inneStrzemiona, jedenPretWiecej, mocniejszyBeton, rygiel } from './zmiany.ts';
import { Nazwa, Zdanie } from './zdanie.ts';

const PRZY_KONCU = 0.02;

const MOMENT = 'M_{Ed,y}';

const NOSNOSC_ZGINANIA = 'M_{Rd}';

const zWykorzystania = (slad: Slad, dzial: string): Liczba | null => Liczba.zWarunku(slad, dzial, 'granica');

const zeSladuRygla = (s: Slad | null | undefined, dzial: string, symbol: string): Liczba | null => (s ? Liczba.zeSladu(s, dzial, symbol) : null);

export function pytaniaRygla(u: Uklad, id: string): Pytanie[] {
  const slad = Slad.rygla(u, id);

  if (!slad) return [];
  const nazwa = Nazwa.preta(u, id);
  const { od, do: dokad } = pret(u, id);
  const wspolne = { element: 'rygiel', coGdy: false } as const;
  const wynik: (Pytanie | null)[] = [];

  const [gdzie, moment] = [Liczba.zWarunku(slad, 'zginanie', 'x'), Liczba.zeSladu(slad, 'zginanie', MOMENT)];
  const L = dlugoscCiagu(u, [id]);
  const przyWezle = gdzie && (gdzie.wartosc < PRZY_KONCU * L ? od : gdzie.wartosc > (1 - PRZY_KONCU) * L ? dokad : null);

  wynik.push(gdzie && moment && {
    ...wspolne, id: 'rygiel-strona', krok: moment,
    tresc: przyWezle === null ? Zdanie.z('W ryglu ', nazwa, ' o zginaniu decyduje przekrój ', gdzie, ' od węzła ', Nazwa.wezla(u, od), '. Którą stronę rozciąga tam moment?')
      : Zdanie.z('W ryglu ', nazwa, ' o zginaniu decyduje przekrój przy węźle ', Nazwa.wezla(u, przyWezle), '. Którą stronę rozciąga tam moment?'),
    odpowiedz: { rodzaj: 'znak', decyduje: moment, dodatnia: Zdanie.z('Dół rygla'), ujemna: Zdanie.z('Górę rygla') },
  });

  for (const [koniec, wezel] of [['do', dokad], ['od', od]] as const) {
    const [potrzeba, skad] = ['A_{s1}', 'A_{s1,1}'].map((symbol) => Liczba.zeSladu(slad, NAD_KONCEM[koniec], symbol));

    if (!potrzeba) continue;
    wynik.push({
      ...wspolne, id: 'rygiel-ile-gora', tresc: Zdanie.z('Ile prętów górnych potrzeba w ryglu ', nazwa, ' przy węźle ', Nazwa.wezla(u, wezel), '? Podaj pole.'),
      odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('potrzebne pręty górne'), wlasciwa: potrzeba }, krok: skad ?? potrzeba,
    });
    break;
  }

  const [VEd, sam] = [Liczba.zWarunku(slad, 'scinanie', 'wartosc'), Liczba.zeSladu(slad, 'scinanie', 'V_{Rd,c}')];

  wynik.push(VEd && sam && {
    ...wspolne, id: 'rygiel-czy-strzemiona', tresc: Zdanie.z('Czy beton w ryglu ', nazwa, ' przeniósłby siłę poprzeczną bez strzemion?'),
    krok: sam,
    odpowiedz: { rodzaj: 'porownanie', lewa: VEd, prawa: sam, coLewa: Zdanie.z('siła'), coPrawa: Zdanie.z('sam beton przenosi'), wieksza: Zdanie.z('Nie, strzemiona są potrzebne z obliczeń'), nieWieksza: Zdanie.z('Tak, wystarczą najmniejsze strzemiona z normy') },
  });

  const strzemiona = inneStrzemiona(u, id);
  const zeStrzemionami = Slad.rygla(strzemiona.u, id);
  const [VRd, VRdPo] = [zWykorzystania(slad, 'scinanie'), zeStrzemionami && zWykorzystania(zeStrzemionami, 'scinanie')];
  const odStrzemion = zeStrzemionami && Liczba.zeSladu(zeStrzemionami, 'scinanie', 'V_{Rd,s}');

  wynik.push(VRd && VRdPo && {
    ...wspolne, coGdy: true, id: 'rygiel-strzemiona', tresc: Zdanie.z('Co się stanie z nośnością rygla ', nazwa, ' na ścinanie, gdy strzemiona będą wszędzie co ', strzemiona.nowa, '?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('nośność na ścinanie'), przed: VRd, po: VRdPo }, krok: odStrzemion ?? VRdPo,
  });

  const [gorne, dolne] = [grupaPretow(u, id, 'gora'), grupaPretow(u, id, 'dol')];
  const [beton, wyzszy, wiecej] = [mocniejszyBeton(u, id), innaWysokosc(u, id, 1), gorne && jedenPretWiecej(u, id, gorne)];
  const zRygla = (z: Uklad | undefined, dzial: string, symbol: string): Liczba | null => zeSladuRygla(z && Slad.rygla(z, id), dzial, symbol);
  const MRd = (z: Uklad): Liczba | null => zRygla(z, 'zginanie', NOSNOSC_ZGINANIA);
  const [teraz, zBetonem, zWysokoscia, zPretem] = [MRd(u), beton && MRd(beton.u), wyzszy && MRd(wyzszy.u), wiecej && MRd(wiecej.u)];

  wynik.push(beton && wyzszy && wiecej && zBetonem && zWysokoscia && zPretem && {
    ...wspolne, coGdy: true, id: 'rygiel-co-pomoze', tresc: Zdanie.z('Co najbardziej zwiększy nośność rygla ', nazwa, ' na zginanie?'),
    odpowiedz: {
      rodzaj: 'najwieksza', co: Zdanie.z('nośność na zginanie'), przed: teraz,
      opcje: [{ nazwa: Zdanie.z('beton ', beton.nowa), ile: zBetonem }, { nazwa: Zdanie.z('wysokość ', wyzszy.nowa), ile: zWysokoscia }, { nazwa: Zdanie.z('górą ', wiecej.nowa), ile: zPretem }],
    },
    krok: Liczba.zeSladu(slad, 'zginanie', String.raw`\varepsilon_{s1}`) ?? zPretem,
  });

  const ciensze = gorne && cienszePrety(u, id, gorne);
  const [wk, wkPo, rozstawRys] = [zRygla(u, 'sgu-rysa', 'w_k'), zRygla(ciensze?.u, 'sgu-rysa', 'w_k'), zRygla(ciensze?.u, 'sgu-rysa', 's_{r,max}')];

  wynik.push(gorne && ciensze && wk && wkPo && {
    ...wspolne, coGdy: true, id: 'rygiel-rysa', tresc: Zdanie.z('Górą zamiast ', Nazwa.pretowBelki(rygiel(u, id), gorne.id), ' dajesz ', ciensze.nowa, ', czyli prawie tyle samo stali. Co się stanie z szerokością rysy?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('szerokość rysy'), przed: wk, po: wkPo }, krok: rozstawRys ?? wkPo,
  });

  const AsMin = Liczba.zeSladu(slad, 'zbrojenieMinimalne', 'A_{s,min}');

  wynik.push(AsMin && {
    ...wspolne, id: 'rygiel-minimum', tresc: Zdanie.z('Ile co najmniej prętów rozciąganych każe dać norma w ryglu ', nazwa, '? Podaj pole.'),
    odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('najmniejsze zbrojenie'), wlasciwa: AsMin }, krok: AsMin,
  });

  const cienszeDolne = dolne && cienszePrety(u, id, dolne);
  const [lb, lbPo] = [zRygla(u, 'zakotwienieNaPodporze', 'l_{b,rqd}'), zRygla(cienszeDolne?.u, 'zakotwienieNaPodporze', 'l_{b,rqd}')];

  wynik.push(dolne && cienszeDolne && lb && lbPo && {
    ...wspolne, coGdy: true, id: 'rygiel-zakotwienie', tresc: Zdanie.z('Dołem zamiast ', Nazwa.pretowBelki(rygiel(u, id), dolne.id), ' dajesz ', cienszeDolne.nowa, ', czyli prawie tyle samo stali. Co się stanie z długością zakotwienia nad podporą?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('podstawowa długość zakotwienia'), przed: lb, po: lbPo }, krok: lbPo,
  });

  const nizszy = innaWysokosc(u, id, -1);
  const [f, fPo] = [zRygla(u, 'sgu-ugiecie-1', 'f'), zRygla(nizszy?.u, 'sgu-ugiecie-1', 'f')];

  wynik.push(nizszy && f && fPo && {
    ...wspolne, coGdy: true, id: 'rygiel-ugiecie', tresc: Zdanie.z('Rygiel ', nazwa, ' ma mieć tylko ', nizszy.nowa, ' wysokości. Co się stanie z ugięciem?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('ugięcie'), przed: f, po: fPo }, krok: zRygla(nizszy?.u, 'sgu-ugiecie-1', String.raw`\kappa_{pion}`) ?? fPo,
  });

  return wynik.filter((p) => p !== null);
}

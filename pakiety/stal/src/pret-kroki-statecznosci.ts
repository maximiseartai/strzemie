import { czlon, Liczba, plKrotko, podstaw, Wybor, wpisz, type Czlon, type KrokRachunku, type ZrodloLiczby } from '@strzemie/silnik/wspolne';
import { GAMMA_M1 } from './gatunki.ts';
import type { Interakcja } from './interakcja.ts';
import { krokiRedukcji } from './kroki-zwichrzenia.ts';
import { wymiaryScianek } from './pret-kroki-ksztaltu.ts';
import { krokiPola, type Material } from './pret-kroki-przekroju.ts';
import { gammaM1, modulE, najmniejsza, najwieksza, zBelekSuwnicowych, zEC3, zSilZestawu, type OpisywanyPret, znaczaco, type Kandydat, type Slad } from './pret-slad.ts';
import { CM_PRZY_PRZECHYLE } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import { NAJMNIEJ_CM } from './zwichrzenie.ts';
import { IMPERFEKCJA_WYBOCZENIA, polaczNiezalezne, silaEulera, silaSkretna, type Wyboczenie } from './wyboczenie.ts';
import { jestZamkniety, wskaznikW } from './zasady-przekroju.ts';

const S = String.raw;

const BEZ = '';

const CM2 = 1e2;

const CM4 = 1e4;

const TA_SAMA = 1e-6;

type Os = 'y' | 'z';

interface Sily {
  N: Liczba;
  My: Liczba;
  Mz: Liczba;
}

export function silyStatecznosci(o: OpisywanyPret): Sily {
  const { zestaw, sily } = o.wynik.statecznosc;
  const z = (nazwa: string, wartosc: number, jednostka: string, co: Parameters<typeof zSilZestawu>[2]): Liczba => Liczba.zRachunku(nazwa, wartosc, jednostka, zSilZestawu(o, zestaw, co));

  return { N: z('Siła ściskająca', sily.N / KN, 'kN', ['N']), My: z('Największy moment', sily.My / KNM, 'kNm', ['My']), Mz: z('Największy moment w bok', sily.Mz / KNM, 'kNm', ['Mz', 'My', 'T']) };
}

const przytrzymania = ({ dane }: OpisywanyPret): readonly ZrodloLiczby[] => (dane.ktoTrzyma.rodzaj === 'belki' ? [...dane.ktoTrzyma.gdzieM] : [Wybor.zPola(dane.ktoTrzyma, 'rodzaj')]);

function zrodlaSilyKrytycznej(o: OpisywanyPret, os: Os): readonly ZrodloLiczby[] {
  const { przekroj: p, dlugoscM, zestawy } = o.dane;
  const zRamy = zestawy[o.wynik.statecznosc.zestaw]?.krytyczneRamyKN?.[os === 'y' ? 'wPionie' : 'wBok'];
  const samPret = os === 'y' ? [p.Iy, dlugoscM] : [p.Iy, p.Iz, p.It, p.Iw, p.A, dlugoscM, ...przytrzymania(o)];

  return [...(zRamy instanceof Liczba ? [zRamy] : []), ...(os === 'y' && zRamy ? [] : samPret)];
}

function zrodlaMomentuKrytycznego(o: OpisywanyPret): readonly ZrodloLiczby[] {
  const { przekroj: p, dlugoscM } = o.dane;

  return [p.Iz, p.It, p.Iw, p.h, dlugoscM, Wybor.zPola(o.dane, 'obciazenieNa'), ...przytrzymania(o), ...zSilZestawu(o, o.wynik.statecznosc.zestaw, ['My', 'Vz'])];
}

interface KsztaltMomentow {
  readonly nazwa: string;
  readonly wartosc: number;
  readonly sila: 'My' | 'Mz';
  readonly granica: number;
}

const ksztaltMomentow = (o: OpisywanyPret, { nazwa, wartosc, sila, granica }: KsztaltMomentow): Liczba =>
  (wartosc === granica ? Liczba.zNormy(granica, { norma: 'EC3-1-1:2006', punkt: 'tabl. B.3' }) : Liczba.zRachunku(nazwa, wartosc, BEZ, zSilZestawu(o, o.wynik.statecznosc.zestaw, [sila])));

const zapisana = (liczba: Liczba): Kandydat => ({ wartosc: liczba.wartosc, zapis: znaczaco(liczba, 4) });

const TABLICA_B = 'tabl. B.1, B.2';

const JEDEN: Kandydat = { wartosc: 1, zapis: zEC3(1, TABLICA_B) };

const ponizej = (lambda: Liczba, najwyzej: number, odjete: number): Czlon =>
  najmniejsza({ wartosc: najwyzej, zapis: zEC3(najwyzej, TABLICA_B) }, { wartosc: lambda.wartosc - odjete, zapis: czlon`${znaczaco(lambda, 4)} - ${zEC3(odjete, TABLICA_B)}` });

function dlugoscSkretna({ pret: { ktoTrzyma, dlugoscM, konce } }: OpisywanyPret): number {
  const punkty = [0, ...(ktoTrzyma.rodzaj === 'belki' ? ktoTrzyma.gdzieM.filter((x) => x > 0 && x < dlugoscM).toSorted((a, b) => a - b) : []), dlugoscM];
  const najdluzszy = Math.max(...punkty.slice(1).map((b, i) => b - (punkty[i] ?? 0)));

  return (konce.includes('wolny') ? 2 : 1) * najdluzszy * 1000;
}

const przySprzezeniu = (o: OpisywanyPret): number => polaczNiezalezne(o.wynik.statecznosc.wPionie.Ncr, silaSkretna(o.pret.przekroj, dlugoscSkretna(o)));

function silaKrytyczna(o: OpisywanyPret, os: Os, Ncr: number, { krok }: Slad): Liczba {
  const { przekroj: p, wyboczenieWPionie, dlugoscM } = o.dane;
  const { przekroj } = o.pret;
  const symbol = `N_{cr,${os}}`;
  const nazwa = os === 'y' ? 'Siła krytyczna, wygięcie w pionie' : 'Siła krytyczna, wygięcie w bok';
  const wspolne = { symbol, nazwa, punkt: '6.3.1.2(1)', jednostka: 'kN', wynik: Ncr / KN } as const;

  if (os === 'y' && Math.abs(silaEulera(przekroj.Iy, o.pret.wyboczenieWPionie.dlugoscM * 1000) / Ncr - 1) < TA_SAMA) {
    return krok({
      ...wspolne, opis: `Długość wyboczeniowa to ${plKrotko(o.pret.wyboczenieWPionie.dlugoscM)} m.`, wzor: S`N_{cr,y} = \frac{\pi^2 E I_y}{L_{cr}^2}`,
      ...podstaw`\frac{\pi^{2} \cdot ${modulE()} \cdot ${wpisz(p.Iy, 2, 1 / CM4)} \cdot 10^4}{(${znaczaco(wyboczenieWPionie.dlugoscM, 3)} \cdot 10^3)^{2}} \cdot 10^{-3}`,
    });
  }

  const { N } = silyStatecznosci(o);
  const mnoznik = Liczba.zRachunku('Mnożnik krytyczny', Ncr / KN / N.wartosc, BEZ, [...zrodlaSilyKrytycznej(o, os), N]);

  if (os === 'z' && 'doSrodkaScinania' in przekroj && Math.abs(przySprzezeniu(o) / Ncr - 1) < TA_SAMA) {
    const [Ny, NT] = [Liczba.zRachunku('Siła krytyczna, wygięcie w pionie', o.wynik.statecznosc.wPionie.Ncr / KN, 'kN', [p.Iy, wyboczenieWPionie.dlugoscM]), Liczba.zRachunku('Siła krytyczna, samo skręcenie', silaSkretna(przekroj, dlugoscSkretna(o)) / KN, 'kN', [p.It, p.Iw, p.A, dlugoscM])];

    return krok({
      ...wspolne, punkt: '6.3.1.4(2)', wzor: S`N_{cr,TF} = \frac{1}{1/N_{cr,y} + 1/N_{cr,T}}`, ...podstaw`\frac{1}{1/${znaczaco(Ny, 3)} + 1/${znaczaco(NT, 3)}}`,
      opis: 'Środek ścinania leży poza środkiem ciężkości, więc pręt wygina się i skręca naraz. Suma odwrotności daje siłę trochę mniejszą niż prawdziwa.',
    });
  }

  return krok({
    ...wspolne, wzor: S`${symbol} = \alpha_{cr} \cdot N_{Ed}`, ...podstaw`${znaczaco(mnoznik, 4)} \cdot ${znaczaco(N, 3)}`,
    opis: os === 'y' ? 'Z utraty stateczności całej ramy: tyle razy trzeba by zwiększyć obciążenie, żeby się złożyła.' : 'Z energii: program szuka siły, przy której pręt sam wygina się w bok, skręca albo robi jedno i drugie. Uwzględnia, co go trzyma i na jakiej wysokości.',
  });
}

interface WyboczenieOsi {
  readonly chi: Liczba;
  readonly lambda: Liczba;
}

function krokiOsi(o: OpisywanyPret, os: Os, { NRk, wyboczenie: w }: { NRk: Liczba; wyboczenie: Wyboczenie }, slad: Slad): WyboczenieOsi {
  const { krok } = slad;
  const Ncr = silaKrytyczna(o, os, w.Ncr, slad);
  const alfa = IMPERFEKCJA_WYBOCZENIA[w.krzywa];
  const lambda = krok({ symbol: S`\bar\lambda_${os}`, nazwa: 'Smukłość', punkt: '6.3.1.2(1)', jednostka: BEZ, wynik: w.lambda, opis: 'Porównuje nośność przekroju z siłą krytyczną. Im większa, tym bardziej decyduje wyboczenie.', wzor: S`\bar\lambda_${os} = \sqrt{\frac{A f_y}{N_{cr,${os}}}}`, ...podstaw`\sqrt{\frac{${znaczaco(NRk, 2)}}{${znaczaco(Ncr, 2)}}}` });
  const wspolne = { symbol: S`\chi_${os}`, nazwa: 'Współczynnik wyboczenia', jednostka: BEZ, wynik: w.chi } as const;

  if (w.chi === 1) return { lambda, chi: krok({ ...wspolne, punkt: '6.3.1.2(4)', opis: 'Pręt jest tak krępy, że wyboczenie niczego nie zabiera.', wzor: S`\bar\lambda_${os} \le 0{,}2 \;\Rightarrow\; \chi_${os} = 1`, ...podstaw`${zEC3(1, '6.3.1.2(4)')}` }) };

  const fi = krok({
    symbol: S`\Phi_${os}`, nazwa: 'Wielkość pomocnicza', punkt: '6.3.1.2(1) (6.49)', jednostka: BEZ, wynik: w.fi, opis: `Krzywa wyboczenia ${w.krzywa} z tablicy 6.2, więc α = ${plKrotko(alfa)}.`,
    wzor: S`\Phi_${os} = 0{,}5\left[1 + \alpha(\bar\lambda_${os} - 0{,}2) + \bar\lambda_${os}^2\right]`, ...podstaw`${zEC3(0.5, '6.3.1.2(1)')} \cdot \left[1 + ${zEC3(alfa, 'tabl. 6.1')} \cdot (${znaczaco(lambda, 4)} - ${zEC3(0.2, '6.3.1.2(1)')}) + ${znaczaco(lambda, 4)}^2\right]`,
  });

  const chi = krok({ ...wspolne, punkt: '6.3.1.2(1) (6.49)', opis: `Wyboczenie zostawia ${plKrotko(100 * w.chi, 0)}% nośności przekroju.`, wzor: S`\chi_${os} = \frac{1}{\Phi_${os} + \sqrt{\Phi_${os}^2 - \bar\lambda_${os}^2}}`, ...podstaw`\frac{1}{${znaczaco(fi, 4)} + \sqrt{${znaczaco(fi, 4)}^2 - ${znaczaco(lambda, 4)}^2}}` });

  return { chi, lambda };
}

function nosnoscCharakterystyczna(o: OpisywanyPret, A: Czlon, NRk: number, { fy }: Material, { krok }: Slad): Liczba {
  return krok({ symbol: 'N_{Rk}', nazwa: 'Nośność samego przekroju', punkt: '6.3.1.2(1)', jednostka: 'kN', wynik: NRk / KN, opis: 'Tyle przeniósłby pręt bardzo krótki.', wzor: NRk < o.pret.przekroj.A * o.wynik.fy * (1 - TA_SAMA) ? S`N_{Rk} = A_{eff} \cdot f_y` : S`N_{Rk} = A \cdot f_y`, ...podstaw`${A} \cdot 10^2 \cdot ${wpisz(fy, 0)} \cdot 10^{-3}` });
}

export function krokiWyboczenia(o: OpisywanyPret, material: Material, slad: Slad): void {
  const { NRk: sama, pole, y, z } = o.wynik.statecznosc.samaSila;
  const A = pole ? znaczaco(krokiPola(o, pole, material, slad), 2) : wpisz(o.dane.przekroj.A, 2, 1 / CM2);
  const NRk = nosnoscCharakterystyczna(o, A, sama, material, slad);
  const [{ chi: chiY }, { chi: chiZ }] = [krokiOsi(o, 'y', { NRk, wyboczenie: y }, slad), krokiOsi(o, 'z', { NRk, wyboczenie: z }, slad)];

  slad.krok({
    symbol: 'N_{b,Rd}', nazwa: 'Nośność na wyboczenie', punkt: pole ? '6.3.1.1(3) (6.48)' : '6.3.1.1(3) (6.47)', jednostka: 'kN', wynik: (Math.min(y.chi, z.chi) * sama) / GAMMA_M1 / KN, opis: 'Siła, którą pręt przeniesie, zanim się wygnie. Decyduje słabszy kierunek.',
    wzor: S`N_{b,Rd} = \min(\chi_y; \chi_z) \cdot \frac{N_{Rk}}{\gamma_{M1}}`, ...podstaw`${najmniejsza(zapisana(chiY), zapisana(chiZ))} \cdot \frac{${znaczaco(NRk, 2)}}{${gammaM1()}}`,
  });
}

function nosnoscMomentu(o: OpisywanyPret, os: Os, { fy }: Material, { krok }: Slad): Liczba {
  const { klasa: { klasa }, nosnosci } = o.wynik.statecznosc;
  const { przekroj: p } = o.dane;
  const sprezysty = klasa > 2;
  const caly = os === 'y' ? (sprezysty ? p.WelY : p.WplY) : sprezysty ? p.WelZ : p.WplZ;
  const W = klasa === 4 ? Liczba.zRachunku('Wskaźnik współpracujący', wskaznikW(o.pret.przekroj, klasa, { fy: fy.wartosc, os }), 'mm³', [caly, fy, ...wymiaryScianek(p)]) : caly;

  return krok({
    symbol: S`M_{${os},Rk}`, nazwa: os === 'y' ? 'Nośność samego przekroju przy zginaniu' : 'Nośność samego przekroju przy zginaniu w bok', punkt: '6.3.3(5), tabl. 6.7', jednostka: 'kNm', wynik: ((os === 'y' ? nosnosci.MyRd : nosnosci.MzRd) * GAMMA_M1) / KNM, opis: `Klasa ${klasa} całego pręta, więc wskaźnik jest ${sprezysty ? 'sprężysty' : 'plastyczny'}.`,
    wzor: S`M_{${os},Rk} = W_{${sprezysty ? 'el' : 'pl'},${os}} \cdot f_y`, ...podstaw`${wpisz(W, 0)} \cdot ${wpisz(fy, 0)} \cdot 10^{-6}`,
  });
}

export function krokiZwichrzenia(o: OpisywanyPret, material: Material, slad: Slad): void {
  const { zwichrzenie: z, momenty, nosnosci } = o.wynik.statecznosc;
  const { krok } = slad;
  const MRk = nosnoscMomentu(o, 'y', material, slad);

  const nosnosc = (chi: Czlon, wzor: string): void => {
    krok({ symbol: 'M_{b,Rd}', nazwa: 'Nośność na zwichrzenie', punkt: '6.3.2.1(3) (6.55)', jednostka: 'kNm', wynik: ((z?.chiMod ?? 1) * nosnosci.MyRd) / KNM, opis: 'Moment, który pręt przeniesie, zanim ucieknie w bok.', wzor: S`M_{b,Rd} = ${wzor} \cdot \frac{M_{y,Rk}}{\gamma_{M1}}`, ...podstaw`${chi} \cdot \frac{${znaczaco(MRk, 3)}}{${gammaM1()}}` });
  };

  if (!z) {
    nosnosc(zEC3(1, '6.3.2.1(2)'), '1');

    return;
  }

  const { My } = silyStatecznosci(o);
  const { przekroj: p } = o.dane;
  const mnoznik = Liczba.zRachunku('Mnożnik krytyczny', z.McrNmm / KNM / My.wartosc, BEZ, zrodlaMomentuKrytycznego(o));

  const Mcr = krok({
    symbol: 'M_{cr}', nazwa: 'Moment krytyczny', punkt: '6.3.2.2(2)', jednostka: 'kNm', wynik: z.McrNmm / KNM, opis: 'Moment, przy którym idealnie prosty pręt ucieka w bok. Program szuka obciążenia, przy którym wygięcie w bok razem ze skręceniem nie kosztuje już żadnej energii, z prawdziwym wykresem momentów.',
    wzor: S`M_{cr} = \alpha_{cr} \cdot M_{y,Ed}`, ...podstaw`${znaczaco(mnoznik, 4)} \cdot ${znaczaco(My, 3)}`,
  });

  const lambda = krok({ symbol: S`\bar\lambda_{LT}`, nazwa: 'Smukłość przy zwichrzeniu', punkt: '6.3.2.2(1)', jednostka: BEZ, wynik: z.lambda, opis: 'Im większa, tym bardziej decyduje ucieczka w bok, a nie wytrzymałość stali.', wzor: S`\bar\lambda_{LT} = \sqrt{\frac{M_{y,Rk}}{M_{cr}}}`, ...podstaw`\sqrt{\frac{${znaczaco(MRk, 3)}}{${znaczaco(Mcr, 3)}}}` });

  const { chi, symbol } = krokiRedukcji({
    z, lambda, walcowane: o.pret.metoda === 'walcowane' && p.rodzaj === 'dwuteownik', smuklosc: o.pret.przekroj.h / o.pret.przekroj.b, metoda: Wybor.zPola(o.dane, 'metoda'),
    Cm: ksztaltMomentow(o, { nazwa: 'Wyrównanie wykresu momentów', wartosc: momenty.CmLT, sila: 'My', granica: NAJMNIEJ_CM }),
  }, slad);

  nosnosc(znaczaco(chi, 4), symbol);
}

interface Udzialy {
  n: Record<Os, Liczba> | null;
  my: Liczba | null;
  mz: Liczba | null;
}

function krokiUdzialow(o: OpisywanyPret, material: Material, slad: Slad): Udzialy & { lambda: Record<Os, Liczba> } {
  const { nosnosci, wPionie, zBoku, pole, zwichrzenie } = o.wynik.statecznosc;
  const { krok } = slad;
  const { N, My, Mz } = silyStatecznosci(o);
  const [osobno, smuklosci] = [new Map<Os, Liczba>(), new Map<Os, Liczba>()];
  const smuklosc = (os: Os, { lambda }: Wyboczenie): Liczba => smuklosci.get(os) ?? Liczba.zRachunku('Smukłość', lambda, BEZ, [o.dane.przekroj.A, material.fy, ...zrodlaSilyKrytycznej(o, os)]);

  if (N.wartosc > 0) {
    const NRk = nosnoscCharakterystyczna(o, pole ? znaczaco(krokiPola(o, pole, material, slad), 2) : wpisz(o.dane.przekroj.A, 2, 1 / CM2), nosnosci.NRd * GAMMA_M1, material, slad);

    for (const [os, w] of [['y', wPionie], ['z', zBoku]] as const) {
      const { chi, lambda } = krokiOsi(o, os, { NRk, wyboczenie: w }, slad);
      smuklosci.set(os, lambda);
      osobno.set(os, krok({ symbol: `n_${os}`, nazwa: os === 'y' ? 'Udział siły, wygięcie w pionie' : 'Udział siły, wygięcie w bok', punkt: '6.3.3(4)', jednostka: BEZ, wynik: (N.wartosc * KN) / (w.chi * nosnosci.NRd), opis: 'Jaką część nośności na wyboczenie zajmuje siła.', wzor: S`n_${os} = \frac{N_{Ed}}{\chi_${os} \cdot N_{Rk} / \gamma_{M1}}`, ...podstaw`\frac{${znaczaco(N, 3)}}{${znaczaco(chi, 4)} \cdot ${znaczaco(NRk, 2)} / ${gammaM1()}}` }));
    }
  }

  const my = My.wartosc > 0 ? krok({ symbol: 'm_y', nazwa: 'Udział momentu', punkt: '6.3.3(4)', jednostka: BEZ, wynik: o.wynik.statecznosc.zwichrzenieWytezenie, opis: 'Jaką część nośności na zwichrzenie zajmuje moment.', wzor: S`m_y = \frac{M_{y,Ed}}{\chi_{LT} \cdot M_{y,Rk} / \gamma_{M1}}`, ...podstaw`\frac{${znaczaco(My, 3)}}{${zwichrzenie && zwichrzenie.chiMod < 1 ? znaczaco(Liczba.zRachunku('Współczynnik zwichrzenia', zwichrzenie.chiMod, BEZ, [o.dane.przekroj.WplY, o.dane.przekroj.b, material.fy, Wybor.zPola(o.dane, 'metoda'), ...zrodlaMomentuKrytycznego(o)]), 4) : zEC3(1, '6.3.2.1(2)')} \cdot ${znaczaco(nosnoscMomentu(o, 'y', material, slad), 3)} / ${gammaM1()}}` }) : null;
  const mz = Mz.wartosc > 0 ? krok({ symbol: 'm_z', nazwa: 'Udział momentu w bok', punkt: '6.3.3(4)', jednostka: BEZ, wynik: (Mz.wartosc * KNM) / nosnosci.MzRd, opis: 'Jaką część nośności na zginanie w bok zajmuje moment.', wzor: S`m_z = \frac{M_{z,Ed}}{M_{z,Rk} / \gamma_{M1}}`, ...podstaw`\frac{${znaczaco(Mz, 3)}}{${znaczaco(nosnoscMomentu(o, 'z', material, slad), 3)} / ${gammaM1()}}` }) : null;
  const [ny, nz] = [osobno.get('y'), osobno.get('z')];

  return { n: ny && nz ? { y: ny, z: nz } : null, my, mz, lambda: { y: smuklosc('y', wPionie), z: smuklosc('z', zBoku) } };
}

interface Mnozniki {
  kyy: Liczba | null;
  kyz: Liczba | null;
  kzy: Liczba | null;
  kzz: Liczba | null;
}

function mnoznikiMetodyDrugiej(o: OpisywanyPret, { n, my, mz, lambda }: ReturnType<typeof krokiUdzialow>, { krok }: Slad): Mnozniki {
  const { metodaDruga: k, momenty, klasa: { klasa } } = o.wynik.statecznosc;
  const sprezysty = klasa > 2;
  const zamkniety = jestZamkniety(o.pret.przekroj);

  const Cm = (symbol: string, wartosc: number, sila: 'My' | 'Mz'): Liczba => {
    const granica = symbol === 'C_{my}' && o.pret.wyboczenieWPionie.przechylowe ? CM_PRZY_PRZECHYLE : NAJMNIEJ_CM;
    const opis = wartosc === CM_PRZY_PRZECHYLE && granica === CM_PRZY_PRZECHYLE ? 'Rama przechyla się na boki, więc norma każe przyjąć 0,9.' : wartosc === granica ? 'Moment szybko maleje, a norma nie pozwala zejść niżej niż do 0,4.' : 'Równy moment na całej długości dałby 1.';

    return krok({ symbol, nazwa: 'Wyrównanie wykresu momentów', punkt: 'tabl. B.3', jednostka: BEZ, wynik: wartosc, opis, wzor: symbol, ...podstaw`${znaczaco(ksztaltMomentow(o, { nazwa: 'Kształt wykresu momentów', wartosc, sila, granica }), 4)}` });
  };

  const udzialSily = (os: Os): Czlon => (n ? znaczaco(n[os], 4) : zEC3(0, TABLICA_B));
  const kSkretny = (symbol: string, wynik: number, zapis: Pick<KrokRachunku, 'wzor' | 'podstawienie' | 'z'>): Liczba => krok({ symbol, nazwa: 'Współczynnik interakcji', punkt: 'tabl. B.1, B.2', jednostka: BEZ, wynik, opis: 'Siła na wygiętym pręcie dokłada mu momentu, a ten współczynnik mówi, o ile.', ...zapis });

  const kyy = my ? (() => {
    const C = Cm('C_{my}', momenty.Cmy, 'My');

    return kSkretny('k_{yy}', k.kyy, sprezysty ? { wzor: S`k_{yy} = C_{my}\left(1 + 0{,}6 \bar\lambda_y n_y\right) \le C_{my}\left(1 + 0{,}6 n_y\right)`, ...podstaw`${znaczaco(C, 4)} \cdot \left(1 + ${zEC3(0.6, TABLICA_B)} \cdot ${najmniejsza(JEDEN, zapisana(lambda.y))} \cdot ${udzialSily('y')}\right)` }
      : { wzor: S`k_{yy} = C_{my}\left[1 + (\bar\lambda_y - 0{,}2) n_y\right] \le C_{my}\left(1 + 0{,}8 n_y\right)`, ...podstaw`${znaczaco(C, 4)} \cdot \left[1 + ${ponizej(lambda.y, 0.8, 0.2)} \cdot ${udzialSily('y')}\right]` });
  })() : null;

  const kzz = mz ? (() => {
    const C = Cm('C_{mz}', momenty.Cmz, 'Mz');

    return kSkretny('k_{zz}', k.kzz, sprezysty ? { wzor: S`k_{zz} = C_{mz}\left(1 + 0{,}6 \bar\lambda_z n_z\right) \le C_{mz}\left(1 + 0{,}6 n_z\right)`, ...podstaw`${znaczaco(C, 4)} \cdot \left(1 + ${zEC3(0.6, TABLICA_B)} \cdot ${najmniejsza(JEDEN, zapisana(lambda.z))} \cdot ${udzialSily('z')}\right)` }
      : zamkniety ? { wzor: S`k_{zz} = C_{mz}\left[1 + (\bar\lambda_z - 0{,}2) n_z\right] \le C_{mz}\left(1 + 0{,}8 n_z\right)`, ...podstaw`${znaczaco(C, 4)} \cdot \left[1 + ${ponizej(lambda.z, 0.8, 0.2)} \cdot ${udzialSily('z')}\right]` }
      : { wzor: S`k_{zz} = C_{mz}\left[1 + (2\bar\lambda_z - 0{,}6) n_z\right] \le C_{mz}\left(1 + 1{,}4 n_z\right)`, ...podstaw`${znaczaco(C, 4)} \cdot \left[1 + ${najmniejsza({ wartosc: 1.4, zapis: zEC3(1.4, TABLICA_B) }, { wartosc: 2 * lambda.z.wartosc - 0.6, zapis: czlon`2 \cdot ${znaczaco(lambda.z, 4)} - ${zEC3(0.6, TABLICA_B)}` })} \cdot ${udzialSily('z')}\right]` });
  })() : null;

  const kyz = kzz && (sprezysty ? kSkretny('k_{yz}', k.kyz, { wzor: S`k_{yz} = k_{zz}`, ...podstaw`${znaczaco(kzz, 4)}` }) : kSkretny('k_{yz}', k.kyz, { wzor: S`k_{yz} = 0{,}6 \cdot k_{zz}`, ...podstaw`${zEC3(0.6, TABLICA_B)} \cdot ${znaczaco(kzz, 4)}` }));

  const kzy = my && ((): Liczba => {
    if (zamkniety && kyy) return kSkretny('k_{zy}', k.kzy, { wzor: sprezysty ? S`k_{zy} = 0{,}8 \cdot k_{yy}` : S`k_{zy} = 0{,}6 \cdot k_{yy}`, ...podstaw`${zEC3(sprezysty ? 0.8 : 0.6, TABLICA_B)} \cdot ${znaczaco(kyy, 4)}` });
    const C = Cm('C_{mLT}', momenty.CmLT, 'My');
    const [zSila, wzorSily] = sprezysty ? [zEC3(0.05, TABLICA_B), '0{,}05'] : [zEC3(0.1, TABLICA_B), '0{,}1'];
    const krepy = !sprezysty && lambda.z.wartosc < 0.4;
    const ubywa = czlon`\frac{${zSila} \cdot ${krepy ? znaczaco(lambda.z, 4) : najmniejsza(JEDEN, zapisana(lambda.z))} \cdot ${udzialSily('z')}}{${znaczaco(C, 4)} - ${zEC3(0.25, TABLICA_B)}}`;

    return kSkretny('k_{zy}', k.kzy, krepy ? { wzor: S`k_{zy} = 0{,}6 + \bar\lambda_z \le 1 - \frac{0{,}1 \bar\lambda_z n_z}{C_{mLT} - 0{,}25}`, ...podstaw`${najmniejsza({ wartosc: 0.6 + lambda.z.wartosc, zapis: czlon`${zEC3(0.6, TABLICA_B)} + ${znaczaco(lambda.z, 4)}` }, { wartosc: 1 - (0.1 * lambda.z.wartosc * (n?.z.wartosc ?? 0)) / (C.wartosc - 0.25), zapis: czlon`1 - ${ubywa}` })}` }
      : { wzor: S`k_{zy} = 1 - \frac{${wzorSily} \bar\lambda_z n_z}{C_{mLT} - 0{,}25} \ge 1 - \frac{${wzorSily} n_z}{C_{mLT} - 0{,}25}`, ...podstaw`1 - ${ubywa}` });
  })();

  return { kyy, kyz, kzy, kzz };
}

const iloczyn = (k: Liczba | null, m: Liczba | null): readonly Czlon[] => (k && m ? [czlon`${znaczaco(k, 4)} \cdot ${znaczaco(m, 4)}`] : []);

function sumy({ n, my, mz }: Udzialy, k: Mnozniki, { wzgledemY, wzgledemZ }: Interakcja, { krok }: Slad): readonly [Liczba, Liczba] {
  const suma = (os: Os, wynik: number, czlony: readonly Czlon[]): Liczba => krok({
    symbol: S`\eta_${os}`, nazwa: os === 'y' ? 'Wygięcie w pionie' : 'Wygięcie w bok', punkt: os === 'y' ? '6.3.3(4) (6.61)' : '6.3.3(4) (6.62)', jednostka: BEZ, wynik, opis: os === 'y' ? 'Siła i oba momenty, gdy pręt wygina się w pionie.' : 'Siła i oba momenty, gdy pręt wygina się w bok i skręca.',
    wzor: S`\eta_${os} = n_${os} + k_{${os}y} m_y + k_{${os}z} m_z`, ...podstaw`${czlony.reduce((a, b) => czlon`${a} + ${b}`)}`,
  });

  return [
    suma('y', wzgledemY, [...(n ? [znaczaco(n.y, 4)] : []), ...iloczyn(k.kyy, my), ...iloczyn(k.kyz, mz)]),
    suma('z', wzgledemZ, [...(n ? [znaczaco(n.z, 4)] : []), ...iloczyn(k.kzy, my), ...iloczyn(k.kzz, mz)]),
  ];
}

export function krokiInterakcji(o: OpisywanyPret, material: Material, slad: Slad): void {
  const { metodaDruga: k, spaczenie: s, sily, nosnosci, zwichrzenie } = o.wynik.statecznosc;
  const { krok } = slad;
  const udzialy = krokiUdzialow(o, material, slad);
  const [y, z] = sumy(udzialy, mnoznikiMetodyDrugiej(o, udzialy, slad), k, slad);
  const { przekroj: p } = o.dane;
  const skrecany = s.wytezenie > 0;

  const odSpaczenia = skrecany ? krok({
    symbol: S`\eta_w`, nazwa: 'Udział skręcania ze spaczeniem', punkt: 'EN 1993-6, A.2 (A.1)', jednostka: BEZ, wynik: s.wytezenie, opis: 'Bimoment zgina pasy w przeciwne strony. Norma dla belek suwnicowych podaje, jak dodać go do zwichrzenia.',
    wzor: S`\eta_w = k_w k_{zw} k_\alpha \frac{B_{Ed}}{B_{Rd}}, \quad k_w = 0{,}7 - 0{,}2 \frac{B_{Ed}}{B_{Rd}}, \; k_{zw} = 1 - \frac{M_{z,Ed}}{M_{z,Rd}}, \; k_\alpha = \frac{1}{1 - M_{y,Ed}/M_{cr}}`,
    ...((): ReturnType<typeof podstaw> => {
      const B = Liczba.zRachunku('Udział bimomentu', sily.bimoment / nosnosci.bimoment, BEZ, [...wymiaryScianek(p), p.It, p.Iw, material.fy, ...zSilZestawu(o, o.wynik.statecznosc.zestaw, ['T'])]);
      const alfa = Liczba.zRachunku('Udział momentu krytycznego', 1 - 1 / s.kalfa, BEZ, zwichrzenie ? zrodlaMomentuKrytycznego(o) : [o.dane.dlugoscM]);

      return podstaw`\max(0; ${zBelekSuwnicowych(0.7, 'A.2')} - ${zBelekSuwnicowych(0.2, 'A.2')} \cdot ${znaczaco(B, 4)}) \cdot ${udzialy.mz ? czlon`\max(0; 1 - ${znaczaco(udzialy.mz, 4)})` : zBelekSuwnicowych(1, 'A.2')} \cdot \frac{1}{1 - ${znaczaco(alfa, 4)}} \cdot ${znaczaco(B, 4)}`;
    })(),
  }) : null;

  const zNormy = najwieksza(zapisana(y), zapisana(z));

  krok({ symbol: S`\eta`, nazwa: 'Wyboczenie i zwichrzenie razem', punkt: 'NA.20', jednostka: BEZ, wynik: k.wytezenie + s.wytezenie, opis: 'Polski załącznik krajowy każe liczyć współczynniki metodą 2, z załącznika B.', wzor: S`\eta = \max(\eta_y; \eta_z)${odSpaczenia ? S` + \eta_w` : ''} \le 1`, ...podstaw`${odSpaczenia ? czlon`${zNormy} + ${znaczaco(odSpaczenia, 4)}` : zNormy}` });
}

export function krokiPorownania(o: OpisywanyPret, material: Material, slad: Slad): void {
  const { metodaPierwsza: k, wPionie, zBoku, momenty } = o.wynik.statecznosc;

  if (!k) return;
  const wlasne = { kroki: [], krok: (kr: KrokRachunku) => Liczba.zKroku(kr) } satisfies Slad;
  const udzialy = krokiUdzialow(o, material, wlasne);
  const { przekroj: p } = o.dane;
  const zrodla = [p.A, p.WplY, p.WelY, p.WplZ, p.WelZ, material.fy, ...zrodlaSilyKrytycznej(o, 'y'), ...zrodlaSilyKrytycznej(o, 'z'), ...zrodlaMomentuKrytycznego(o), ...zSilZestawu(o, o.wynik.statecznosc.zestaw, ['N', 'My', 'Mz'])];

  const wspolczynnik = (symbol: string, wynik: number): Liczba => slad.krok({
    symbol, nazwa: 'Współczynnik interakcji', punkt: 'tabl. A.1, A.2', jednostka: BEZ, wynik, opis: `Metoda 1. Smukłości ${plKrotko(wPionie.lambda)} w pionie i ${plKrotko(zBoku.lambda)} w bok, C_mLT = ${plKrotko(momenty.CmLT)}.`, wzor: symbol, ...podstaw`${znaczaco(Liczba.zRachunku('Współczynnik z załącznika A', wynik, BEZ, zrodla), 4)}`,
  });

  const { my, mz } = udzialy;
  const [y, z] = sumy(udzialy, { kyy: my && wspolczynnik('k_{yy}', k.kyy), kyz: mz && wspolczynnik('k_{yz}', k.kyz), kzy: my && wspolczynnik('k_{zy}', k.kzy), kzz: mz && wspolczynnik('k_{zz}', k.kzz) }, k, slad);

  slad.krok({ symbol: S`\eta`, nazwa: 'To samo metodą 1', punkt: '6.3.3(5)', jednostka: BEZ, wynik: k.wytezenie, opis: 'Metoda z załącznika A, dla porównania. W Polsce rozstrzyga metoda 2.', wzor: S`\eta = \max(\eta_y; \eta_z)`, ...podstaw`${najwieksza(zapisana(y), zapisana(z))}` });
}

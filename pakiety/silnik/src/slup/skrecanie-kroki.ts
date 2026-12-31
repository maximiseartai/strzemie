import { ciag, czlon, Liczba, podstaw, wpisz, type Czlon, type ZrodloLiczby } from '../liczba.ts';
import { wspolczynnikiMaterialow } from '../sgn/sytuacje.ts';
import type { Krok } from '../wyniki.ts';
import type { DaneSlupa } from './dane.ts';
import type { ScinanieSlupa } from './scinanie.ts';
import type { SkrecanieSlupa } from './skrecanie.ts';

interface OpisywaneSkrecanie {
  dane: DaneSlupa;
  nr: number;
  skrecanie: SkrecanieSlupa;
  scinanie: readonly ScinanieSlupa[];
}

const KIERUNKI_SIL = ['z', 'y'] as const;

const BEZ_JEDNOSTKI = '';

const suma = (pierwszy: Czlon, reszta: readonly Czlon[]): Czlon => ciag([pierwszy, ...reszta], ' + ');

export function opiszSkrecanie({ dane, nr, skrecanie: w, scinanie }: OpisywaneSkrecanie, slad: Krok[]): void {
  const { przekroj, zbrojenie, parametry, zestawy, beton, stalStrzemion } = Liczba.dane(dane);
  const { rura, kratownica: k } = w;
  const zestaw = zestawy[nr];

  if (!zestaw) throw new Error(`Słup nie ma zestawu sił ${nr}.`);
  const { sytuacja } = zestaw;
  const { gammaC, gammaS } = wspolczynnikiMaterialow(dane.parametry, sytuacja);
  const gamma = (ktora: 'gammaC' | 'gammaS', wartosc: number): Liczba => (sytuacja === 'wyjatkowa' ? Liczba.zNormy(wartosc, { norma: 'EC2-1-1:2008', punkt: '2.4.2.4(1)' }) : parametry[ktora]);

  const krok = (k0: Krok): Liczba => {
    slad.push(k0);

    return Liczba.zKroku(k0);
  };

  const wymiary: readonly ZrodloLiczby[] = przekroj.ksztalt === 'kolo' ? [przekroj.srednica] : [przekroj.b, przekroj.h];
  const srednice = zbrojenie.prety.uklad === 'okrag' ? [zbrojenie.prety.srednica] : [zbrojenie.prety.dol.srednica, zbrojenie.prety.gora.srednica, zbrojenie.prety.przod.srednica, zbrojenie.prety.tyl.srednica];
  const cOsi = Liczba.zRachunku('Od krawędzi betonu do osi prętów', rura.cOsi, 'mm', [zbrojenie.otulina, zbrojenie.strzemiona.srednica, ...srednice, ...wymiary]);
  const TEd = Liczba.zRachunku('Moment skręcający', w.TEd, 'kNm', [zestaw.T]);
  const N = Liczba.zRachunku('Siła podłużna', zestaw.N.wartosc, 'kN', [zestaw.N]);

  const tef = krok({
    symbol: 't_{ef}', nazwa: 'Grubość ścianki', punkt: '6.3.2(1)', jednostka: 'mm', wynik: rura.tef, opis: 'Pełny przekrój skręca się jak rura o takiej ściance. Nie jest cieńsza niż dwie odległości krawędzi od osi prętów.',
    ...(przekroj.ksztalt === 'kolo' ? { wzor: String.raw`t_{ef} = \max(\frac{D}{4}; 2 \cdot c)`, ...podstaw`\max(\frac{${wpisz(przekroj.srednica)}}{4}; 2 \cdot ${wpisz(cOsi)})` }
      : { wzor: String.raw`t_{ef} = \max(\frac{b \cdot h}{2 \cdot (b + h)}; 2 \cdot c)`, ...podstaw`\max(\frac{${przekroj.b} \cdot ${przekroj.h}}{2 \cdot (${przekroj.b} + ${przekroj.h})}; 2 \cdot ${wpisz(cOsi)})` }),
  });

  const Ak = krok({
    symbol: 'A_k', nazwa: 'Pole wewnątrz rury', punkt: '6.3.2(1)', jednostka: 'mm²', wynik: rura.Ak, opis: 'Pole zamknięte linią środkową ścianki. Im większe, tym łatwiej oprzeć się skręcaniu.',
    ...(przekroj.ksztalt === 'kolo' ? { wzor: String.raw`A_k = \frac{\pi \cdot (D - t_{ef})^2}{4}`, ...podstaw`\frac{\pi \cdot (${wpisz(przekroj.srednica)} - ${wpisz(tef, 2)})^2}{4}` }
      : { wzor: String.raw`A_k = (b - t_{ef}) \cdot (h - t_{ef})`, ...podstaw`(${przekroj.b} - ${wpisz(tef, 2)}) \cdot (${przekroj.h} - ${wpisz(tef, 2)})` }),
  });

  const fctd = krok({
    symbol: 'f_{ctd}', nazwa: 'Wytrzymałość betonu na rozciąganie', punkt: '3.1.6 (3.16)', jednostka: 'MPa', wynik: w.fctd, opis: 'Przy takim naprężeniu beton zaczyna pękać.',
    wzor: String.raw`f_{ctd} = \frac{\alpha_{ct} \cdot f_{ctk,0{,}05}}{\gamma_C}`, ...podstaw`\frac{${wpisz(parametry.alfaCT, 2)} \cdot ${wpisz(beton.fctk005, 3)}}{${wpisz(gamma('gammaC', gammaC), 2)}}`,
  });

  const rozciagany = w.ulgaPrzyRozciaganiu < 1;
  const ulga = Liczba.zRachunku('Wpływ rozciągania', w.ulgaPrzyRozciaganiu, BEZ_JEDNOSTKI, [zestaw.N, fctd, ...wymiary]);

  const TRdc = krok({
    symbol: 'T_{Rd,c}', nazwa: 'Moment, przy którym beton pęka', punkt: '6.3.2(5)', jednostka: 'kNm', wynik: w.TRdc, opis: rozciagany ? 'Słup jest rozciągany, więc beton pęka wcześniej.' : 'Do tej wartości słup bez innych sił nie potrzebuje zbrojenia na skręcanie.',
    ...(rozciagany ? { wzor: String.raw`T_{Rd,c} = 2 \cdot A_k \cdot t_{ef} \cdot f_{ctd} \cdot \sqrt{1 + \frac{N_{Ed}}{A_c \cdot f_{ctd}}}`, ...podstaw`2 \cdot ${wpisz(Ak, 0)} \cdot ${wpisz(tef, 2)} \cdot ${wpisz(fctd, 3)} \cdot ${wpisz(ulga, 3)} \cdot 10^{-6}` }
      : { wzor: String.raw`T_{Rd,c} = 2 \cdot A_k \cdot t_{ef} \cdot f_{ctd}`, ...podstaw`2 \cdot ${wpisz(Ak, 0)} \cdot ${wpisz(tef, 2)} \cdot ${wpisz(fctd, 3)} \cdot 10^{-6}` }),
  });

  const sily = scinanie.map((s, i) => ({
    s, os: KIERUNKI_SIL[i] ?? '', VEd: Liczba.zRachunku('Siła poprzeczna', s.VEd, 'kN', [zestaw.pion.poczatek, zestaw.pion.koniec, zestaw.bok.poczatek, zestaw.bok.koniec]),
    nosnosc: (nazwa: string, wartosc: number) => Liczba.zRachunku(nazwa, wartosc, 'kN', [...wymiary, zestaw.N, parametry.gammaC, beton.fck, zbrojenie.strzemiona.srednica, zbrojenie.strzemiona.rozstaw]),
  })).filter(({ s }) => s.VEd > 0);

  const wSumie = (granica: string): string => [String.raw`\frac{T_{Ed}}{T_{Rd,${granica}}}`, ...sily.map(({ os }) => String.raw`\frac{V_{Ed,${os}}}{V_{Rd,${granica},${os}}}`)].join(' + ');
  const skret = (nosnosc: Liczba): Czlon => czlon`\frac{${wpisz(TEd, 3)}}{${wpisz(nosnosc, 3)}}`;

  krok({
    symbol: String.raw`\eta_{rysa}`, nazwa: 'Czy wystarczy zbrojenie minimalne', punkt: '6.3.2(5) (6.31)', jednostka: BEZ_JEDNOSTKI, wynik: w.rysa,
    opis: w.rysa <= 1 ? 'Nie przekracza 1, więc beton przenosi to sam i wystarcza zbrojenie minimalne.' : 'Przekracza 1, więc skręcanie muszą przenieść strzemiona i pręty podłużne.',
    wzor: String.raw`${wSumie('c')} \le 1`, ...podstaw`${suma(skret(TRdc), sily.map(({ s, VEd, nosnosc }) => czlon`\frac{${wpisz(VEd, 2)}}{${wpisz(nosnosc('Nośność samego betonu', s.VRdc), 2)}}`))}`,
  });

  if (w.rysa <= 1) return;

  const uk = krok({
    symbol: 'u_k', nazwa: 'Obwód rury', punkt: '6.3.2(3)', jednostka: 'mm', wynik: rura.uk, opis: 'Obwód linii środkowej ścianki. Wzdłuż niego stoją pręty, które rozciąga skręcanie.',
    ...(przekroj.ksztalt === 'kolo' ? { wzor: String.raw`u_k = \pi \cdot (D - t_{ef})`, ...podstaw`\pi \cdot (${wpisz(przekroj.srednica)} - ${wpisz(tef, 2)})` }
      : { wzor: String.raw`u_k = 2 \cdot (b + h - 2 \cdot t_{ef})`, ...podstaw`2 \cdot (${przekroj.b} + ${przekroj.h} - 2 \cdot ${wpisz(tef, 2)})` }),
  });

  const cot = krok({
    symbol: String.raw`\cot\theta`, nazwa: 'Nachylenie krzyżulców', punkt: '6.2.3(2)', jednostka: BEZ_JEDNOSTKI, wynik: k.cotTheta,
    opis: dane.parametry.cotTheta === null ? 'Norma pozwala je wybrać. Program bierze takie, przy którym najsłabsza część ma największy zapas.' : 'Nachylenie podane w parametrach.', wzor: String.raw`\cot\theta`,
    ...podstaw`${wpisz(Liczba.zRachunku('Nachylenie krzyżulców', k.cotTheta, BEZ_JEDNOSTKI, [parametry.cotThetaMin, parametry.cotThetaMax, zestaw.T, zestaw.N]), 3)}`,
  });

  const krzyzulce = Liczba.zRachunku('Wytrzymałość krzyżulców', (k.TRdmax * 1e6 * (k.cotTheta + 1 / k.cotTheta)) / (2 * rura.Ak * rura.tef), 'MPa', [beton.fck, parametry.alfaCC, parametry.gammaC, zestaw.N]);

  const TRdmax = krok({
    symbol: 'T_{Rd,max}', nazwa: 'Moment, przy którym miażdżą się krzyżulce', punkt: '6.3.2(4) (6.30)', jednostka: 'kNm', wynik: k.TRdmax, opis: 'Gęstsze strzemiona tej wartości nie podniosą, pomoże większy przekrój albo mocniejszy beton.',
    wzor: String.raw`T_{Rd,max} = \frac{2 \cdot \alpha_{cw} \cdot \nu \cdot f_{cd} \cdot A_k \cdot t_{ef}}{\cot\theta + \tan\theta}`,
    ...podstaw`\frac{2 \cdot ${wpisz(krzyzulce, 3)} \cdot ${wpisz(Ak, 0)} \cdot ${wpisz(tef, 2)}}{${wpisz(cot, 3)} + \frac{1}{${wpisz(cot, 3)}}} \cdot 10^{-6}`,
  });

  const przyKacie = (s: ScinanieSlupa): number => (s.VRdmax * (s.cotTheta + 1 / s.cotTheta)) / (k.cotTheta + 1 / k.cotTheta);

  const etaKrzyzulcow = krok({
    symbol: String.raw`\eta_{beton}`, nazwa: 'Krzyżulce', punkt: '6.3.2(4) (6.29)', jednostka: BEZ_JEDNOSTKI, wynik: k.krzyzulce, opis: 'Ścinanie i skręcanie ściskają ten sam beton, więc ich udziały się dodają.',
    wzor: String.raw`${wSumie('max')} \le 1`, ...podstaw`${suma(skret(TRdmax), sily.map(({ s, VEd, nosnosc }) => czlon`\frac{${wpisz(VEd, 2)}}{${wpisz(nosnosc('Nośność krzyżulców', przyKacie(s)), 2)}}`))}`,
  });

  const pole = Liczba.zRachunku('Przekrój jednego ramienia', (Math.PI * dane.zbrojenie.strzemiona.srednica ** 2) / 4, 'mm²', [zbrojenie.strzemiona.srednica]);

  const TRds = krok({
    symbol: 'T_{Rd,s}', nazwa: 'Moment, który przeniosą strzemiona', punkt: '6.3.2(2)', jednostka: 'kNm', wynik: k.TRds, opis: 'Na jedną ściankę rury przypada jedno ramię strzemienia.',
    wzor: String.raw`T_{Rd,s} = 2 \cdot A_k \cdot \frac{A_{sw1}}{s} \cdot \frac{f_{yk}}{\gamma_S} \cdot \cot\theta`,
    ...podstaw`2 \cdot ${wpisz(Ak, 0)} \cdot \frac{${wpisz(pole, 2)}}{${zbrojenie.strzemiona.rozstaw}} \cdot \frac{${wpisz(stalStrzemion.fyk, 0)}}{${wpisz(gamma('gammaS', gammaS), 2)}} \cdot ${wpisz(cot, 3)} \cdot 10^{-6}`,
  });

  const kolo = przekroj.ksztalt === 'kolo';
  const zeScinania = Liczba.zRachunku('Udział ścinania', k.strzemiona - w.TEd / k.TRds, BEZ_JEDNOSTKI, sily.flatMap(({ s, VEd, nosnosc }) => [VEd, nosnosc('Nośność strzemion', (s.VRds * k.cotTheta) / s.cotTheta)]));

  const etaStrzemion = krok({
    symbol: String.raw`\eta_{strzemiona}`, nazwa: 'Strzemiona', punkt: '6.3.2(2)', jednostka: BEZ_JEDNOSTKI, wynik: k.strzemiona,
    opis: kolo ? 'Siły poprzeczne z obu kierunków składają się w jedną, a skręcanie dodaje się do niej.' : 'Każde ramię niesie skręcanie i ścinanie w swoim kierunku. Liczy się bardziej obciążona para ramion.',
    ...(sily.length === 0 ? { wzor: String.raw`\frac{T_{Ed}}{T_{Rd,s}} \le 1`, ...podstaw`${skret(TRds)}` } : { wzor: String.raw`\frac{T_{Ed}}{T_{Rd,s}} + \eta_{V} \le 1`, ...podstaw`${skret(TRds)} + ${wpisz(zeScinania, 3)}` }),
  });

  const silaPodluzna = krok({
    symbol: 'F_{sl}', nazwa: 'Rozciąganie od skręcania', punkt: '6.3.2(3) (6.28)', jednostka: 'kN', wynik: k.silaPodluzna, opis: 'Skręcanie rozciąga słup wzdłuż. Tyle siły ściskającej ubywa przekrojowi, gdy sprawdza się zginanie.',
    wzor: String.raw`F_{sl} = \frac{T_{Ed} \cdot u_k \cdot \cot\theta}{2 \cdot A_k}`, ...podstaw`\frac{${wpisz(TEd, 3)} \cdot 10^{3} \cdot ${wpisz(uk, 2)} \cdot ${wpisz(cot, 3)}}{2 \cdot ${wpisz(Ak, 0)}}`,
  });

  const momenty: readonly ZrodloLiczby[] = [zestaw.pion.poczatek, zestaw.pion.koniec, zestaw.bok.poczatek, zestaw.bok.koniec];
  const { co, skutek, nosnosc, wytezenie } = k.prety;
  const zginanie = co === 'moment';
  const jednostka = zginanie ? 'kNm' : 'kN';

  const etaPretow = krok({
    symbol: String.raw`\eta_{prety}`, nazwa: 'Pręty podłużne', punkt: '6.3.2(3), 6.1', jednostka: BEZ_JEDNOSTKI, wynik: wytezenie, opis: 'Ten sam rachunek nośności co przy samym zginaniu, ale z siłą podłużną zmniejszoną o rozciąganie od skręcania.',
    wzor: zginanie ? String.raw`\frac{M_{Ed}}{M_{Rd}(N_{Ed} - F_{sl})} \le 1` : String.raw`\frac{|N_{Ed} - F_{sl}|}{N_{Rd}} \le 1`,
    ...podstaw`\frac{${wpisz(Liczba.zRachunku(zginanie ? 'Moment obliczeniowy' : 'Siła razem ze skręcaniem', skutek, jednostka, [N, silaPodluzna, ...momenty]), 2)}}{${wpisz(Liczba.zRachunku('Nośność przekroju', nosnosc, jednostka, [N, silaPodluzna, zbrojenie.otulina, ...srednice, ...wymiary]), 2)}}`,
  });

  krok({
    symbol: String.raw`\eta`, nazwa: 'Skręcanie z pozostałymi siłami', punkt: '6.3.2', jednostka: BEZ_JEDNOSTKI, wynik: k.wytezenie, opis: k.wytezenie <= 1 ? 'Najsłabsza część wytrzymuje.' : 'Najsłabsza część nie wytrzymuje.',
    wzor: String.raw`\max(\eta_{beton}; \eta_{strzemiona}; \eta_{prety}) \le 1`, ...podstaw`\max(${wpisz(etaKrzyzulcow, 3)}; ${wpisz(etaStrzemion, 3)}; ${wpisz(etaPretow, 3)})`,
  });
}

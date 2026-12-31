import { czlon, Liczba, plKrotko, podstaw, Wybor, wpisz, type Czlon } from '@strzemie/silnik/wspolne';
import { GAMMA_M0 } from './gatunki.ts';
import type { KlasaZSila } from './klasa.ts';
import type { PoleWspolpracujace, ScianaSmukla } from './pole-wspolpracujace.ts';
import { gammaM0, gdzie, najwieksza, zEC3, zSilZestawu, zSrodnikow, type OpisywanyPret, znaczaco, type Slad } from './pret-slad.ts';
import { opisyScianek, wymiaryScianek, zapisPolaScinania, zapisSkrecania, zapisWykladnika, zapisZSila } from './pret-kroki-ksztaltu.ts';
import type { PrzekrojPreta } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import { NAJMNIEJ_ZOSTAJE } from './przekroj-w-silach.ts';
import { jestZamkniety, plastycznieZSila, polaScinania, wskaznikW } from './zasady-przekroju.ts';

const S = String.raw;

const CM2 = 1e2;

const BEZ = '';

export interface Material {
  fy: Liczba;
  epsilon: Liczba;
}

type Os = 'y' | 'z';

const W_OSI = { y: { nazwa: 'Moment', sila: 'My', scinanie: 'z' }, z: { nazwa: 'Moment w bok', sila: 'Mz', scinanie: 'y' } } as const;

const NAPRAWDE = 1e-9;

const ILE_SCIANEK = { norma: 'EC3-1-5:2008', punkt: '4.3(3)' } as const;

export interface OpisywanaStal {
  gatunek: string;
  wybor: Wybor;
  najgrubszaMm: number;
  fy: number;
  epsilon: number;
}

export function krokiMaterialu({ gatunek, wybor, najgrubszaMm, fy, epsilon: wartosc }: OpisywanaStal, { krok }: Slad): Material {
  const granica = krok({
    symbol: 'f_y', nazwa: 'Granica plastyczności', punkt: 'tabl. 3.1', jednostka: 'MPa', wynik: fy, opis: `Stal ${gatunek}, ${najgrubszaMm > 40 ? 'ścianki grubsze niż 40 mm' : 'ścianki do 40 mm'}.`, wzor: 'f_y',
    ...podstaw`${wpisz(Liczba.zNormy(fy, { norma: 'EC3-1-1:2006', punkt: 'tabl. 3.1', jednostka: 'MPa' }, wybor), 0)}`,
  });

  const epsilon = krok({
    symbol: S`\varepsilon`, nazwa: 'Poprawka na gatunek stali', punkt: 'tabl. 5.2', jednostka: BEZ, wynik: wartosc, opis: 'Mocniejsza stal płynie dopiero przy większym naprężeniu, więc ścianka ma więcej okazji, żeby się wybrzuszyć.',
    wzor: S`\varepsilon = \sqrt{\frac{235}{f_y}}`, ...podstaw`\sqrt{\frac{${zEC3(235, 'tabl. 5.2')}}{${wpisz(granica, 0)}}}`,
  });

  return { fy: granica, epsilon };
}

export function krokiKlasy({ dane: { przekroj } }: OpisywanyPret, klasa: KlasaZSila, { krok }: Slad): void {
  const opisy = opisyScianek(przekroj);

  for (const ktora of ['pas', 'srodnik'] as const) {
    const opis = opisy[ktora];
    const { smuklosc, granice, klasa: nr } = klasa[ktora];

    if (!opis || !Number.isFinite(granice[2])) continue;
    const zmierzone = granice[0] > 0 ? `granice klas 1, 2 i 3 to ${granice.map((g) => plKrotko(g, 1)).join('; ')}` : `granica klasy 3 to ${plKrotko(granice[2], 1)}`;
    krok({ symbol: opis.symbol, nazwa: opis.nazwa, punkt: `tabl. 5.2, ${opis.arkusz}`, jednostka: BEZ, wynik: smuklosc, opis: `Klasa ${nr}: ${zmierzone}. Ściskanie przesuwa je w dół.`, ...opis.zapis });
  }
}

export function krokiPola({ dane: { przekroj: p } }: OpisywanyPret, pole: PoleWspolpracujace, { epsilon }: Material, { krok }: Slad): Liczba {
  const zostaje = (co: { znak: string; nazwa: string; kSigma: number; znakRho: 'w' | 'f' }, { szerokosc, grubosc, lambda, rho }: ScianaSmukla, wymiary: readonly Liczba[]) => {
    const [c, t] = [Liczba.zRachunku('Szerokość ścianki', szerokosc, 'mm', wymiary), Liczba.zRachunku('Grubość ścianki', grubosc, 'mm', wymiary)];

    const smuklosc = krok({
      symbol: S`\bar\lambda_{p,${co.znak}}`, nazwa: `Smukłość płytowa: ${co.nazwa}`, punkt: 'EN 1993-1-5, 4.4(2)', jednostka: BEZ, wynik: lambda, opis: 'Im większa, tym większy kawałek ścianki wybrzusza się i przestaje pracować.',
      wzor: S`\bar\lambda_p = \frac{c/t}{28{,}4 \cdot \varepsilon \cdot \sqrt{k_\sigma}}`, ...podstaw`\frac{${wpisz(c)} / ${wpisz(t)}}{${zSrodnikow(28.4, '4.4(2)')} \cdot ${znaczaco(epsilon, 3)} \cdot \sqrt{${zSrodnikow(co.kSigma, 'tabl. 4.1, 4.2')}}}`,
    });

    const [odjete, wzor, punkt] = co.znakRho === 'w' ? [0.22, '0{,}22', 'EN 1993-1-5, 4.4(2) (4.2)'] as const : [0.188, '0{,}188', 'EN 1993-1-5, 4.4(2) (4.3)'] as const;

    const czesc = krok({
      symbol: S`\rho_{${co.znak}}`, nazwa: `Pracująca część: ${co.nazwa}`, punkt, jednostka: BEZ, wynik: rho, opis: rho === 1 ? `Ścianka jest na tyle gruba, że pracuje cała: smukłość płytowa nie przekracza ${co.znakRho === 'w' ? '0,673' : '0,748'}.` : 'Tyle szerokości ścianki naprawdę niesie.',
      ...(rho === 1 ? { wzor: S`\rho = 1`, ...podstaw`${zSrodnikow(1, '4.4(2)')}` }
        : { wzor: S`\rho = \frac{\bar\lambda_p - ${wzor}}{\bar\lambda_p^2} \le 1`, ...podstaw`\min\left(1; \frac{${znaczaco(smuklosc, 3)} - ${zSrodnikow(odjete, '4.4(2)')}}{${znaczaco(smuklosc, 3)}^2}\right)` }),
    });

    return { rho: czesc, pole: czlon`(1 - ${znaczaco(czesc, 4)}) \cdot ${wpisz(c)} \cdot ${wpisz(t)}` };
  };

  const wymiary = wymiaryScianek(p);

  if (p.rodzaj === 'ruraOkragla') {
    return krok({
      symbol: 'A_{eff}', nazwa: 'Pole współpracujące', punkt: '6.2.2.5(5)', jednostka: 'cm²', wynik: pole.Aeff / CM2, opis: 'Klasa 4: ścianka rury jest tak cienka, że się marszczy. Pole maleje jak pierwiastek z granicznej smukłości, ostrożnie.',
      wzor: S`A_{eff} = A \cdot \sqrt{\frac{90 \varepsilon^2}{d/t}}`, ...podstaw`${wpisz(p.A, 2, 1 / CM2)} \cdot \sqrt{\frac{${zEC3(90, 'tabl. 5.2')} \cdot ${znaczaco(epsilon, 4)}^2}{${wpisz(p.h)} / ${wpisz(p.t)}}}`,
    });
  }

  const [dwustronna, wspornikowa] = [{ kSigma: 4, znakRho: 'w' as const }, { kSigma: 0.43, znakRho: 'f' as const }];
  const srodnik = zostaje({ znak: 'w', nazwa: 'środnik', ...(p.rodzaj === 'katownik' ? wspornikowa : dwustronna) }, pole.srodnik, wymiary);
  const pas = zostaje({ znak: 'f', nazwa: 'pas', ...(p.rodzaj === 'ruraProstokatna' ? dwustronna : wspornikowa) }, pole.pas, wymiary);

  return krok({
    symbol: 'A_{eff}', nazwa: 'Pole współpracujące', punkt: 'EN 1993-1-5, 4.3(3)', jednostka: 'cm²', wynik: pole.Aeff / CM2, opis: 'Klasa 4: ściskanie wybrzusza smukłe ścianki, więc odlicza się to, co przestaje pracować.',
    wzor: S`A_{eff} = A - ${String(pole.srodnikow)} (1 - \rho_w) c_w t_w - ${String(pole.pasow)} (1 - \rho_f) c_f t_f`,
    ...podstaw`\left[${wpisz(p.A)} - ${wpisz(Liczba.zNormy(pole.srodnikow, ILE_SCIANEK), 0)} \cdot ${srodnik.pole} - ${wpisz(Liczba.zNormy(pole.pasow, ILE_SCIANEK), 0)} \cdot ${pas.pole}\right] \cdot 10^{-2}`,
  });
}

export function krokiSily(o: OpisywanyPret, material: Material, slad: Slad): void {
  const { sila: q } = o.wynik.przekroje;
  const { pole } = o.wynik.statecznosc.samaSila;
  const smukly = q.wynik.samaSila.NRd * GAMMA_M0 < o.pret.przekroj.A * o.wynik.fy;
  const A = smukly && pole ? znaczaco(krokiPola(o, pole, material, slad), 2) : wpisz(o.dane.przekroj.A, 2, 1 / CM2);

  slad.krok({ symbol: 'N_{Ed}', nazwa: q.sily.N < 0 ? 'Siła ściskająca' : 'Siła rozciągająca', punkt: '', jednostka: 'kN', wynik: Math.abs(q.sily.N) / KN, opis: gdzie(o, q), wzor: S`N_{Ed} = \max |N(x)|`, ...podstaw`${znaczaco(Liczba.zRachunku('Siła podłużna', Math.abs(q.sily.N) / KN, 'kN', zSilZestawu(o, q.zestaw, ['N'])), 2)}` });
  slad.krok({
    symbol: 'N_{c,Rd}', nazwa: 'Nośność na siłę podłużną', punkt: smukly ? '6.2.4(2) (6.11)' : '6.2.4(2) (6.10)', jednostka: 'kN', wynik: q.wynik.samaSila.NRd / KN, opis: 'Siła, przy której cały przekrój płynie. Przy rozciąganiu liczy się tak samo, wzór (6.6).',
    wzor: smukly ? S`N_{c,Rd} = \frac{A_{eff} \cdot f_y}{\gamma_{M0}}` : S`N_{c,Rd} = \frac{A \cdot f_y}{\gamma_{M0}}`, ...podstaw`\frac{${A} \cdot 10^2 \cdot ${wpisz(material.fy, 0)}}{${gammaM0()}} \cdot 10^{-3}`,
  });
}

const momentW = (o: OpisywanyPret, q: PrzekrojPreta, os: Os): Liczba => Liczba.zRachunku(W_OSI[os].nazwa, Math.abs(os === 'y' ? q.sily.My : q.sily.Mz) / KNM, 'kNm', zSilZestawu(o, q.zestaw, os === 'z' && q.sily.swobodne !== 0 ? ['My', 'Mz', 'T'] : [W_OSI[os].sila]));

const silaPoprzeczna = (o: OpisywanyPret, q: PrzekrojPreta, os: 'z' | 'y'): Liczba => Liczba.zRachunku('Siła poprzeczna', Math.abs(os === 'z' ? q.sily.Vz : q.sily.Vy) / KN, 'kN', zSilZestawu(o, q.zestaw, [os === 'z' ? 'Vz' : 'Vy']));

function oslabienie(o: OpisywanyPret, q: PrzekrojPreta, os: 'z' | 'y', { krok }: Slad): Liczba | null {
  const { rho, VRd } = os === 'z' ? q.wynik.scinanieZ : q.wynik.scinanieY;

  if (rho === 0) return null;
  const V = silaPoprzeczna(o, q, os);
  const nosnosc = Liczba.zRachunku('Nośność na ścinanie', VRd / KN, 'kN', [o.dane.przekroj.A, ...wymiaryScianek(o.dane.przekroj), Wybor.zPola(o.dane, 'gatunek')]);
  const ulamek = czlon`\left(\frac{2 \cdot ${znaczaco(V, 2)}}{${znaczaco(nosnosc, 2)}} - 1\right)^{2}`;

  return krok({
    symbol: S`\rho_{${os}}`, nazwa: os === 'z' ? 'Osłabienie środnika' : 'Osłabienie pasów', punkt: '6.2.8(3)', jednostka: BEZ, wynik: rho, opis: 'Siła poprzeczna przekracza połowę nośności, więc zabiera część wytrzymałości, której potrzebuje moment.',
    wzor: S`\rho_{${os}} = \left(\frac{2 V_{${os},Ed}}{V_{${os},Rd}} - 1\right)^2 \le 1`, ...podstaw`\min\left(1; ${ulamek}\right)`,
  });
}

interface WskaznikWKroku {
  liczba: Czlon;
  wzor: string;
}

const resztaPo = (rho: Liczba): Czlon => (1 - rho.wartosc < NAJMNIEJ_ZOSTAJE ? znaczaco(Liczba.przyjeta('Ścinanie zabrało cały przekrój. Program zostawia tysięczną część, żeby wykorzystanie dalej było liczbą.', NAJMNIEJ_ZOSTAJE, BEZ), 3) : czlon`(1 - ${znaczaco(rho, 4)})`);

function wskaznikPoOslabieniu({ pret, dane: { przekroj: p } }: OpisywanyPret, os: Os, { W, symbol, wZ, wY }: { W: Liczba; symbol: string; wZ: Liczba | null; wY: Liczba | null }): WskaznikWKroku {
  const naPasy = wY ? czlon` \cdot ${resztaPo(wY)}` : czlon``;
  const wzorPasow = wY ? S` (1 - \rho_y)` : '';

  if (!wZ) return { liczba: czlon`${wpisz(W, 0)}${naPasy}`, wzor: `${symbol}${wzorPasow}` };

  if (p.rodzaj !== 'dwuteownik') return { liczba: czlon`${wpisz(W, 0)} \cdot ${resztaPo(wZ)}${naPasy}`, wzor: S`${symbol} (1 - \rho_z)${wzorPasow}` };

  if (os === 'z') return { liczba: czlon`${wpisz(W, 0)}${naPasy}`, wzor: `${symbol}${wzorPasow}` };
  const hw = Liczba.zRachunku('Wysokość środnika', pret.przekroj.h - 2 * p.tf.wartosc, 'mm', [p.h, p.tf]);
  const zPlastycznego = czlon`${wpisz(p.WplY, 0)} - \frac{${znaczaco(wZ, 4)} \cdot (${wpisz(hw)} \cdot ${wpisz(p.tw)})^{2}}{4 \cdot ${wpisz(p.tw)}}`;

  return { liczba: czlon`\min\left(${wpisz(W, 0)}; ${zPlastycznego}\right)${naPasy}`, wzor: S`\left(W_{pl,y} - \frac{\rho_z A_w^2}{4 t_w}\right)${wzorPasow}` };
}

function nosnoscNaZginanie(o: OpisywanyPret, q: PrzekrojPreta, os: Os, { material: { fy }, slad }: { material: Material; slad: Slad }): Liczba {
  const { klasa: { klasa }, MyRd, MzRd } = q.wynik;
  const { przekroj: p } = o.dane;
  const sprezysty = klasa > 2;
  const caly = os === 'y' ? (sprezysty ? p.WelY : p.WplY) : sprezysty ? p.WelZ : p.WplZ;
  const W = klasa === 4 ? Liczba.zRachunku('Wskaźnik współpracujący', wskaznikW(o.pret.przekroj, klasa, { fy: fy.wartosc, os }), 'mm³', [caly, fy, ...wymiaryScianek(p)]) : caly;
  const bezZginaniaZeScinaniem = p.rodzaj === 'dwuteownik' && os === 'z';
  const [wZ, wY] = [bezZginaniaZeScinaniem ? null : oslabienie(o, q, 'z', slad), oslabienie(o, q, 'y', slad)];
  const { liczba, wzor } = wskaznikPoOslabieniu(o, os, { W, symbol: S`W_{${sprezysty ? 'el' : 'pl'},${os}}`, wZ, wY });

  return slad.krok({
    symbol: S`M_{${os},Rd}`, nazwa: os === 'y' ? 'Nośność na zginanie' : 'Nośność na zginanie w bok', punkt: wZ || wY ? '6.2.8(5) (6.30)' : sprezysty ? '6.2.5(2) (6.14)' : '6.2.5(2) (6.13)', jednostka: 'kNm', wynik: (os === 'y' ? MyRd : MzRd) / KNM,
    opis: sprezysty ? `Klasa ${klasa}: płynie sam skraj przekroju, dalej stal zostaje sprężysta.` : `Klasa ${klasa}: przekrój może uplastycznić się cały.`,
    wzor: S`M_{${os},Rd} = ${wzor} \cdot \frac{f_y}{\gamma_{M0}}`, ...podstaw`${liczba} \cdot \frac{${wpisz(fy, 0)}}{${gammaM0()}} \cdot 10^{-6}`,
  });
}

export function krokiZginania(o: OpisywanyPret, os: Os, material: Material, slad: Slad): void {
  const q = os === 'y' ? o.wynik.przekroje.zginanieY : o.wynik.przekroje.zginanieZ;
  const M = momentW(o, q, os);

  slad.krok({
    symbol: S`M_{${os},Ed}`, nazwa: os === 'y' ? 'Największy moment' : 'Największy moment w bok', punkt: '', jednostka: 'kNm', wynik: M.wartosc, opis: `${gdzie(o, q)}${os === 'z' && q.sily.swobodne !== 0 ? ' Skręcony przekrój przechyla się, więc część momentu pionowego zgina go w bok.' : ''}`,
    wzor: S`M_{${os},Ed} = \max |M_${os}(x)|`, ...podstaw`${znaczaco(M, 2)}`,
  });

  nosnoscNaZginanie(o, q, os, { material, slad });
}

export function krokiScinania(o: OpisywanyPret, os: 'z' | 'y', { fy }: Material, { krok }: Slad): void {
  const q = os === 'z' ? o.wynik.przekroje.scinanieZ : o.wynik.przekroje.scinanieY;
  const { VRd, poSkrecaniu } = os === 'z' ? q.wynik.scinanieZ : q.wynik.scinanieY;
  const { przekroj: p } = o.dane;
  const V = silaPoprzeczna(o, q, os);
  const pole = zapisPolaScinania(p, os, o.pret.przekroj);

  krok({ symbol: S`V_{${os},Ed}`, nazwa: os === 'z' ? 'Największa siła poprzeczna' : 'Największa siła w bok', punkt: '', jednostka: 'kN', wynik: V.wartosc, opis: gdzie(o, q), wzor: S`V_{${os},Ed} = \max |V_${os}(x)|`, ...podstaw`${znaczaco(V, 2)}` });

  const Av = krok({ symbol: S`A_{v,${os}}`, nazwa: 'Pole czynne przy ścinaniu', punkt: '6.2.6(3)', jednostka: 'cm²', wynik: polaScinania(o.pret.przekroj)[os] / CM2, opis: pole.opis, ...pole.zapis });

  const zSila = Liczba.zRachunku('Część nośności, która zostaje po skręcaniu', poSkrecaniu, BEZ, zSilZestawu(o, q.zestaw, ['T']).concat(p.It, p.Iw));
  const skrecany = poSkrecaniu < 1;

  krok({
    symbol: skrecany ? S`V_{pl,T,${os},Rd}` : S`V_{pl,${os},Rd}`, nazwa: 'Nośność na ścinanie', punkt: skrecany ? (jestZamkniety(o.pret.przekroj) ? '6.2.7(9) (6.28)' : '6.2.7(9) (6.26)') : '6.2.6(2) (6.18)', jednostka: 'kN', wynik: VRd / KN,
    opis: skrecany ? `Skręcanie zajęło już część wytrzymałości na ścinanie, zostaje ${plKrotko(100 * poSkrecaniu, 0)}%.` : 'Stal płynie od ścinania przy naprężeniu √3 razy mniejszym niż od rozciągania.',
    wzor: S`V_{pl,Rd} = ${skrecany ? S`k_T \cdot ` : ''}\frac{A_v \cdot f_y / \sqrt{3}}{\gamma_{M0}}`, ...podstaw`${skrecany ? czlon`${znaczaco(zSila, 4)} \cdot ` : czlon``}\frac{${znaczaco(Av, 2)} \cdot 10^2 \cdot ${wpisz(fy, 0)} / \sqrt{3}}{${gammaM0()}} \cdot 10^{-3}`,
  });
}

export function krokiSkrecania(o: OpisywanyPret, { fy }: Material, { krok }: Slad): void {
  const q = o.wynik.przekroje.skrecanie;
  const { przekroj: p } = o.dane;
  const zrodla = zSilZestawu(o, q.zestaw, ['T']).concat(p.It, p.Iw);
  const [swobodne, spaczeniowe] = [Liczba.zRachunku('Skręcanie swobodne', Math.abs(q.sily.swobodne) / KNM, 'kNm', zrodla), Liczba.zRachunku('Skręcanie ze spaczeniem', Math.abs(q.sily.spaczeniowe) / KNM, 'kNm', zrodla)];

  const zapis = zapisSkrecania(p, { swobodne, spaczeniowe });
  const odSwobodnego = krok({ symbol: S`\tau_{t,Ed}`, nazwa: 'Naprężenie od skręcania swobodnego', punkt: '6.2.7(2)', jednostka: 'MPa', wynik: q.wynik.skrecanie.swobodne, opis: `${gdzie(o, q)} Ta część obraca przekrój, a ścianki nie wyginają się przy tym w bok.`, ...zapis.swobodne });
  const odSpaczenia = zapis.spaczeniowe ? krok({ symbol: S`\tau_{w,Ed}`, nazwa: 'Naprężenie od skręcania ze spaczeniem', punkt: '6.2.7(4)', jednostka: 'MPa', wynik: q.wynik.skrecanie.spaczeniowe, opis: 'Ta część wygina pasy w przeciwne strony, więc ścina je w bok.', ...zapis.spaczeniowe }) : null;

  krok({ symbol: S`\tau_{Ed}`, nazwa: 'Naprężenie razem', punkt: '6.2.7(1)', jednostka: 'MPa', wynik: q.wynik.skrecanie.swobodne + q.wynik.skrecanie.spaczeniowe, opis: odSpaczenia ? 'Obie części działają w tym samym pasie.' : 'Zamknięty albo pełny przekrój nie paczy się, więc jest tylko ta część.', wzor: odSpaczenia ? S`\tau_{Ed} = \tau_{t,Ed} + \tau_{w,Ed}` : S`\tau_{Ed} = \tau_{t,Ed}`, ...podstaw`${znaczaco(odSwobodnego, 3)}${odSpaczenia ? czlon` + ${znaczaco(odSpaczenia, 3)}` : czlon``}` });
  krok({ symbol: S`\tau_{Rd}`, nazwa: 'Naprężenie graniczne', punkt: '6.2.6(4) (6.19)', jednostka: 'MPa', wynik: q.wynik.skrecanie.granica, opis: 'Przy takim naprężeniu stal płynie od ścinania.', wzor: S`\tau_{Rd} = \frac{f_y}{\sqrt{3} \cdot \gamma_{M0}}`, ...podstaw`\frac{${wpisz(fy, 0)}}{\sqrt{3} \cdot ${gammaM0()}}` });
}

export function krokiRazem(o: OpisywanyPret, material: Material, slad: Slad): void {
  const q = o.wynik.przekroje.lacznie;
  const { wynik: w, sily } = q;
  const { przekroj: p } = o.dane;
  const { krok } = slad;
  const [N, My, Mz] = [Liczba.zRachunku('Siła podłużna', Math.abs(sily.N) / KN, 'kN', zSilZestawu(o, q.zestaw, ['N'])), momentW(o, q, 'y'), momentW(o, q, 'z')];
  const MyRd = My.wartosc > NAPRAWDE ? nosnoscNaZginanie(o, q, 'y', { material, slad }) : null;
  const wBok = Mz.wartosc > NAPRAWDE || sily.bimoment !== 0;
  const MzRd = wBok ? nosnoscNaZginanie(o, q, 'z', { material, slad }) : null;
  const zSpaczenia = (w.MzZeSpaczeniem - Math.abs(sily.Mz)) / KNM;
  const nosnosc = Liczba.zRachunku('Nośność na siłę podłużną', w.NRd / KN, 'kN', [p.A, material.fy]);

  const n = N.wartosc > NAPRAWDE ? krok({ symbol: 'n', nazwa: 'Udział siły podłużnej', punkt: '6.2.9.1(5)', jednostka: BEZ, wynik: w.n, opis: gdzie(o, q), wzor: S`n = \frac{N_{Ed}}{N_{Rd}}`, ...podstaw`\frac{${znaczaco(N, 2)}}{${znaczaco(nosnosc, 1)}}` }) : null;

  const spaczenie = p.rodzaj === 'dwuteownik' && zSpaczenia > NAPRAWDE ? krok({
    symbol: S`M_{w,Ed}`, nazwa: 'Moment w bok od skręcania', punkt: '6.2.7(4)', jednostka: 'kNm', wynik: zSpaczenia, opis: 'Skręcanie zgina pasy w przeciwne strony. W gorszym pasie dodaje się to do momentu w bok.', wzor: S`M_{w,Ed} = \frac{2 \cdot B_{Ed}}{h - t_f}`,
    ...podstaw`\frac{2 \cdot ${znaczaco(Liczba.zRachunku('Bimoment', Math.abs(sily.bimoment) / 1e9, 'kNm²', zSilZestawu(o, q.zestaw, ['T']).concat(p.It, p.Iw)), 5)} \cdot 10^3}{${p.h} - ${wpisz(p.tf)}}`,
  }) : null;

  const momentWBok = spaczenie ? czlon`(${znaczaco(Mz, 3)} + ${znaczaco(spaczenie, 3)})` : znaczaco(Mz, 3);

  if (w.klasa.klasa > 2) {
    const zGornegoPasa = Liczba.zRachunku('Udział bimomentu', w.odBimomentu, BEZ, [...wymiaryScianek(p), material.fy, ...zSilZestawu(o, q.zestaw, ['T'])]);
    const udzialy = [...(n ? [znaczaco(n, 4)] : []), ...(MyRd ? [czlon`\frac{${znaczaco(My, 3)}}{${znaczaco(MyRd, 3)}}`] : []), ...(MzRd && Mz.wartosc > NAPRAWDE ? [czlon`\frac{${znaczaco(Mz, 3)}}{${znaczaco(MzRd, 3)}}`] : []), ...(w.odBimomentu > 0 ? [znaczaco(zGornegoPasa, 4)] : [])];

    krok({
      symbol: S`\eta`, nazwa: 'Suma naprężeń na skraju', punkt: plastycznieZSila(o.pret.przekroj) ? (w.klasa.klasa === 4 ? '6.2.9.3 (6.44)' : '6.2.9.2 (6.42)') : '6.2.1(7) (6.2)', jednostka: BEZ, wynik: w.lacznie, opis: plastycznieZSila(o.pret.przekroj) ? 'W klasie 3 i 4 udziały sił po prostu się dodają, bo płynąć może tylko skraj.' : 'Dla tego kształtu udziały sił po prostu się dodają. To ostrożne przybliżenie, które norma pozwala stosować zawsze.',
      wzor: S`\frac{N_{Ed}}{N_{Rd}} + \frac{M_{y,Ed}}{M_{y,Rd}} + \frac{M_{z,Ed}}{M_{z,Rd}}${w.odBimomentu > 0 ? S` + \frac{B_{Ed}}{B_{Rd}}` : ''} \le 1`, ...podstaw`${udzialy.reduce((a, b) => czlon`${a} + ${b}`)}`,
    });

    return;
  }

  const przySile = (osZginania: Os, MRd: Liczba | null, wynik: number): Liczba | null => {
    const jak = MRd && n && zapisZSila(p, osZginania, { MRd, n });

    return jak ? krok({ symbol: S`M_{N,${osZginania},Rd}`, nazwa: osZginania === 'y' ? 'Nośność na zginanie przy tej sile' : 'Nośność na zginanie w bok przy tej sile', punkt: jak.punkt, jednostka: 'kNm', wynik: wynik / KNM, opis: 'Siła podłużna zajmuje część przekroju, reszta zostaje na moment.', ...jak.zapis }) : MRd;
  };

  const [MNy, MNz] = [przySile('y', MyRd, w.MNyRd), przySile('z', MzRd, w.MNzRd)];
  const wPionie = MNy ? czlon`\frac{${znaczaco(My, 3)}}{${znaczaco(MNy, 3)}}` : null;
  const naBok = MNz ? czlon`\frac{${momentWBok}}{${znaczaco(MNz, 3)}}` : null;
  const wykladnik = MNz && MNy && n ? zapisWykladnika(p, n) : null;
  const beta = wykladnik ? znaczaco(krok({ symbol: S`\beta`, nazwa: 'Wykładnik', punkt: '6.2.9.1(6)', jednostka: BEZ, wynik: w.beta, opis: 'Mówi, jak bardzo oba momenty przeszkadzają sobie nawzajem.', ...wykladnik }), 3) : zEC3(w.beta, '6.2.9.1(6)');
  const alfa = p.rodzaj === 'ruraProstokatna' ? beta : zEC3(2, '6.2.9.1(6)');
  const [udzialY, udzialZ] = [MNy ? My.wartosc / MNy.wartosc : 0, MNz ? (Mz.wartosc + (spaczenie?.wartosc ?? 0)) / MNz.wartosc : 0];
  const suma = wPionie && naBok ? [{ wartosc: udzialY ** (p.rodzaj === 'ruraProstokatna' ? w.beta : 2) + udzialZ ** w.beta, zapis: czlon`\left(${wPionie}\right)^{${alfa}} + \left(${naBok}\right)^{${beta}}` }] : [];
  const [pierwszy, ...reszta] = [...(n ? [{ wartosc: n.wartosc, zapis: znaczaco(n, 4) }] : []), ...(wPionie ? [{ wartosc: udzialY, zapis: wPionie }] : []), ...(naBok ? [{ wartosc: udzialZ, zapis: naBok }] : []), ...suma];

  if (!pierwszy) return;

  krok({
    symbol: S`\eta`, nazwa: 'Wszystkie siły w przekroju', punkt: '6.2.9.1(6) (6.41)', jednostka: BEZ, wynik: w.lacznie, opis: 'Liczy się największa z tych wartości. Gdy przekracza 1, przekrój płynie cały.',
    wzor: S`\max\left(n; \frac{M_{y,Ed}}{M_{N,y,Rd}}; \frac{M_{z,Ed}}{M_{N,z,Rd}}; \left(\frac{M_{y,Ed}}{M_{N,y,Rd}}\right)^\alpha + \left(\frac{M_{z,Ed}}{M_{N,z,Rd}}\right)^\beta\right) \le 1`, ...podstaw`${najwieksza(pierwszy, ...reszta)}`,
  });
}

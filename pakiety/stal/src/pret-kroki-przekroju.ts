import { czlon, Liczba, plKrotko, podstaw, Wybor, wpisz, type KrokRachunku } from '@strzemie/silnik/wspolne';
import { GAMMA_M0 } from './gatunki.ts';
import type { KlasaScianki, KlasaZSila } from './klasa.ts';
import { ETA_SCINANIA, poleScinania, wysokoscSrodnika } from './nosnosc.ts';
import type { PoleWspolpracujace, ScianaSmukla } from './pole-wspolpracujace.ts';
import { gammaM0, gdzie, zEC3, zSilZestawu, zSrodnikow, type OpisywanyPret, type Slad } from './pret-slad.ts';
import type { PrzekrojPreta } from './pret.ts';
import { momentZeSpaczenia, poleScinaniaWBok } from './przekroj-w-silach.ts';
import { KN, KNM } from './sily-preta.ts';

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

export function krokiMaterialu({ pret, dane, wynik: { fy, statecznosc } }: OpisywanyPret, { krok }: Slad): Material {
  const granica = krok({
    symbol: 'f_y', nazwa: 'Granica plastyczności', punkt: 'tabl. 3.1', jednostka: 'MPa', wynik: fy, opis: `Stal ${pret.gatunek}, najgrubsza ścianka ma ${plKrotko(Math.max(pret.przekroj.tf, pret.przekroj.tw), 1)} mm.`, wzor: 'f_y',
    ...podstaw`${wpisz(Liczba.zNormy(fy, { norma: 'EC3-1-1:2006', punkt: 'tabl. 3.1', jednostka: 'MPa' }, Wybor.zPola(dane, 'gatunek'), dane.przekroj.tf, dane.przekroj.tw), 0)}`,
  });

  const epsilon = krok({
    symbol: S`\varepsilon`, nazwa: 'Poprawka na gatunek stali', punkt: 'tabl. 5.2', jednostka: BEZ, wynik: statecznosc.klasa.epsilon, opis: 'Mocniejsza stal płynie dopiero przy większym naprężeniu, więc ścianka ma więcej okazji, żeby się wybrzuszyć.',
    wzor: S`\varepsilon = \sqrt{\frac{235}{f_y}}`, ...podstaw`\sqrt{\frac{${zEC3(235, 'tabl. 5.2')}}{${wpisz(granica, 0)}}}`,
  });

  return { fy: granica, epsilon };
}

export function krokiKlasy({ dane: { przekroj: p } }: OpisywanyPret, klasa: KlasaZSila, { krok }: Slad): void {
  const smuklosc = (co: { symbol: string; nazwa: string; arkusz: string }, { smuklosc: wynik, granice, klasa: ktora }: KlasaScianki, zapis: Pick<KrokRachunku, 'wzor' | 'podstawienie' | 'z'>): void => {
    if (!Number.isFinite(granice[0])) return;
    krok({ symbol: co.symbol, nazwa: co.nazwa, punkt: `tabl. 5.2, ${co.arkusz}`, jednostka: BEZ, wynik, opis: `Klasa ${ktora}: granice klas 1, 2 i 3 to ${granice.map((g) => plKrotko(g, 1)).join('; ')}. Ściskanie przesuwa je w dół.`, ...zapis });
  };

  smuklosc({ symbol: S`\left(\tfrac{c}{t}\right)_{pasa}`, nazwa: 'Smukłość pasa', arkusz: 'arkusz 2' }, klasa.pas, { wzor: S`\frac{(b - t_w)/2 - r}{t_f}`, ...podstaw`\frac{(${p.b} - ${wpisz(p.tw)})/2 - ${p.r}}{${wpisz(p.tf)}}` });
  smuklosc({ symbol: S`\left(\tfrac{c}{t}\right)_{środnika}`, nazwa: 'Smukłość środnika', arkusz: 'arkusz 1' }, klasa.srodnik, { wzor: S`\frac{h - 2 t_f - 2 r}{t_w}`, ...podstaw`\frac{${p.h} - 2 \cdot ${wpisz(p.tf)} - 2 \cdot ${p.r}}{${wpisz(p.tw)}}` });
}

export function krokiPola({ dane: { przekroj: p } }: OpisywanyPret, pole: PoleWspolpracujace, { epsilon }: Material, { krok }: Slad): Liczba {
  const zostaje = (co: { znak: string; nazwa: string; kSigma: number }, { szerokosc, grubosc, lambda, rho }: ScianaSmukla, wymiary: readonly Liczba[]) => {
    const [c, t] = [Liczba.zRachunku('Szerokość ścianki', szerokosc, 'mm', wymiary), Liczba.zRachunku('Grubość ścianki', grubosc, 'mm', wymiary)];

    const smuklosc = krok({
      symbol: S`\bar\lambda_{p,${co.znak}}`, nazwa: `Smukłość płytowa: ${co.nazwa}`, punkt: 'EN 1993-1-5, 4.4(2)', jednostka: BEZ, wynik: lambda, opis: 'Im większa, tym większy kawałek ścianki wybrzusza się i przestaje pracować.',
      wzor: S`\bar\lambda_p = \frac{c/t}{28{,}4 \cdot \varepsilon \cdot \sqrt{k_\sigma}}`, ...podstaw`\frac{${wpisz(c)} / ${wpisz(t)}}{${zSrodnikow(28.4, '4.4(2)')} \cdot ${wpisz(epsilon, 3)} \cdot \sqrt{${zSrodnikow(co.kSigma, 'tabl. 4.1, 4.2')}}}`,
    });

    const [odjete, wzor, punkt] = co.znak === 'w' ? [0.22, '0{,}22', 'EN 1993-1-5, 4.4(2) (4.2)'] as const : [0.188, '0{,}188', 'EN 1993-1-5, 4.4(2) (4.3)'] as const;

    const czesc = krok({
      symbol: S`\rho_{${co.znak}}`, nazwa: `Pracująca część: ${co.nazwa}`, punkt, jednostka: BEZ, wynik: rho, opis: rho === 1 ? `Ścianka jest na tyle gruba, że pracuje cała: smukłość płytowa nie przekracza ${co.znak === 'w' ? '0,673' : '0,748'}.` : 'Tyle szerokości ścianki naprawdę niesie.',
      ...(rho === 1 ? { wzor: S`\rho = 1`, ...podstaw`${zSrodnikow(1, '4.4(2)')}` }
        : { wzor: S`\rho = \frac{\bar\lambda_p - ${wzor}}{\bar\lambda_p^2} \le 1`, ...podstaw`\min\left(1; \frac{${wpisz(smuklosc, 3)} - ${zSrodnikow(odjete, '4.4(2)')}}{${wpisz(smuklosc, 3)}^2}\right)` }),
    });

    return { rho: czesc, pole: czlon`(1 - ${wpisz(czesc, 4)}) \cdot ${wpisz(c)} \cdot ${wpisz(t)}` };
  };

  const srodnik = zostaje({ znak: 'w', nazwa: 'środnik', kSigma: 4 }, pole.srodnik, [p.h, p.tf, p.r, p.tw]);
  const pas = zostaje({ znak: 'f', nazwa: 'pas', kSigma: 0.43 }, pole.pas, [p.b, p.tw, p.r, p.tf]);

  return krok({
    symbol: 'A_{eff}', nazwa: 'Pole współpracujące', punkt: 'EN 1993-1-5, 4.3(3)', jednostka: 'cm²', wynik: pole.Aeff / CM2, opis: 'Klasa 4: ściskanie wybrzusza smukłe ścianki, więc odlicza się to, co przestaje pracować.',
    wzor: S`A_{eff} = A - (1 - \rho_w) c_w t_w - 4 (1 - \rho_f) c_f t_f`, ...podstaw`\left[${wpisz(p.A)} - ${srodnik.pole} - 4 \cdot ${pas.pole}\right] \cdot 10^{-2}`,
  });
}

export function krokiSily(o: OpisywanyPret, material: Material, slad: Slad): void {
  const { sila: q } = o.wynik.przekroje;
  const { pole } = o.wynik.statecznosc.samaSila;
  const smukly = q.wynik.samaSila.NRd * GAMMA_M0 < o.pret.przekroj.A * o.wynik.fy;
  const A = smukly && pole ? wpisz(krokiPola(o, pole, material, slad), 2) : wpisz(o.dane.przekroj.A, 2, 1 / CM2);

  slad.krok({ symbol: 'N_{Ed}', nazwa: q.sily.N < 0 ? 'Siła ściskająca' : 'Siła rozciągająca', punkt: '', jednostka: 'kN', wynik: Math.abs(q.sily.N) / KN, opis: gdzie(o, q), wzor: S`N_{Ed} = \max |N(x)|`, ...podstaw`${wpisz(Liczba.zRachunku('Siła podłużna', Math.abs(q.sily.N) / KN, 'kN', zSilZestawu(o, q.zestaw, ['N'])), 2)}` });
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
  const nosnosc = Liczba.zRachunku('Nośność na ścinanie', VRd / KN, 'kN', [o.dane.przekroj.A, o.dane.przekroj.b, o.dane.przekroj.tf, o.dane.przekroj.tw, Wybor.zPola(o.dane, 'gatunek')]);
  const ulamek = czlon`\left(\frac{2 \cdot ${wpisz(V, 2)}}{${wpisz(nosnosc, 2)}} - 1\right)^{2}`;

  return krok({
    symbol: S`\rho_{${os}}`, nazwa: os === 'z' ? 'Osłabienie środnika' : 'Osłabienie pasów', punkt: '6.2.8(3)', jednostka: BEZ, wynik: rho, opis: 'Siła poprzeczna przekracza połowę nośności, więc zabiera część wytrzymałości, której potrzebuje moment.',
    wzor: S`\rho_{${os}} = \left(\frac{2 V_{${os},Ed}}{V_{${os},Rd}} - 1\right)^2 \le 1`, ...podstaw`\min\left(1; ${ulamek}\right)`,
  });
}

function nosnoscNaZginanie(o: OpisywanyPret, q: PrzekrojPreta, os: Os, { material: { fy }, slad }: { material: Material; slad: Slad }): Liczba {
  const { klasa: { klasa }, MyRd, MzRd } = q.wynik;
  const { przekroj: p } = o.dane;
  const sprezysty = klasa > 2;
  const W = os === 'y' ? (sprezysty ? p.WelY : p.WplY) : sprezysty ? p.WelZ : p.WplZ;
  const [srodnik, pasy] = [os === 'y' ? oslabienie(o, q, 'z', slad) : null, oslabienie(o, q, 'y', slad)];
  const hw = Liczba.zRachunku('Wysokość środnika', wysokoscSrodnika(o.pret.przekroj), 'mm', [p.h, p.tf]);
  const zPlastycznego = srodnik ? czlon`${wpisz(p.WplY, 0)} - \frac{${wpisz(srodnik, 4)} \cdot (${wpisz(hw)} \cdot ${wpisz(p.tw)})^{2}}{4 \cdot ${wpisz(p.tw)}}` : null;
  const wskaznik = zPlastycznego ? (sprezysty ? czlon`\min\left(${wpisz(W, 0)}; ${zPlastycznego}\right)` : czlon`\left(${zPlastycznego}\right)`) : wpisz(W, 0);
  const calosc = pasy ? czlon`${wskaznik} \cdot (1 - ${wpisz(pasy, 4)})` : wskaznik;
  const symbolW = S`W_{${sprezysty ? 'el' : 'pl'},${os}}`;
  const wzorW = srodnik ? S`\left(${symbolW} - \frac{\rho_z A_w^2}{4 t_w}\right)` : symbolW;

  return slad.krok({
    symbol: S`M_{${os},Rd}`, nazwa: os === 'y' ? 'Nośność na zginanie' : 'Nośność na zginanie w bok', punkt: srodnik || pasy ? '6.2.8(5) (6.30)' : sprezysty ? '6.2.5(2) (6.14)' : '6.2.5(2) (6.13)', jednostka: 'kNm', wynik: (os === 'y' ? MyRd : MzRd) / KNM,
    opis: sprezysty ? `Klasa ${klasa}: płynie sam skraj przekroju, dalej stal zostaje sprężysta.` : `Klasa ${klasa}: przekrój może uplastycznić się cały.`,
    wzor: S`M_{${os},Rd} = ${wzorW}${pasy ? S` (1 - \rho_y)` : ''} \cdot \frac{f_y}{\gamma_{M0}}`, ...podstaw`${calosc} \cdot \frac{${wpisz(fy, 0)}}{${gammaM0()}} \cdot 10^{-6}`,
  });
}

export function krokiZginania(o: OpisywanyPret, os: Os, material: Material, slad: Slad): void {
  const q = os === 'y' ? o.wynik.przekroje.zginanieY : o.wynik.przekroje.zginanieZ;
  const M = momentW(o, q, os);

  slad.krok({
    symbol: S`M_{${os},Ed}`, nazwa: os === 'y' ? 'Największy moment' : 'Największy moment w bok', punkt: '', jednostka: 'kNm', wynik: M.wartosc, opis: `${gdzie(o, q)}${os === 'z' && q.sily.swobodne !== 0 ? ' Skręcony przekrój przechyla się, więc część momentu pionowego zgina go w bok.' : ''}`,
    wzor: S`M_{${os},Ed} = \max |M_${os}(x)|`, ...podstaw`${wpisz(M, 2)}`,
  });

  nosnoscNaZginanie(o, q, os, { material, slad });
}

export function krokiScinania(o: OpisywanyPret, os: 'z' | 'y', { fy }: Material, { krok }: Slad): void {
  const q = os === 'z' ? o.wynik.przekroje.scinanieZ : o.wynik.przekroje.scinanieY;
  const { VRd, poSkrecaniu } = os === 'z' ? q.wynik.scinanieZ : q.wynik.scinanieY;
  const { przekroj: p } = o.dane;
  const V = silaPoprzeczna(o, q, os);
  const hw = wpisz(Liczba.zRachunku('Wysokość środnika', wysokoscSrodnika(o.pret.przekroj), 'mm', [p.h, p.tf]));
  const zeSrodnika = poleScinania(o.pret.przekroj) <= ETA_SCINANIA * wysokoscSrodnika(o.pret.przekroj) * o.pret.przekroj.tw;

  krok({ symbol: S`V_{${os},Ed}`, nazwa: os === 'z' ? 'Największa siła poprzeczna' : 'Największa siła w bok', punkt: '', jednostka: 'kN', wynik: V.wartosc, opis: gdzie(o, q), wzor: S`V_{${os},Ed} = \max |V_${os}(x)|`, ...podstaw`${wpisz(V, 2)}` });

  const zPasami = zeSrodnika ? { wzor: S`A_{v,z} = \eta \cdot h_w \cdot t_w`, ...podstaw`${zEC3(ETA_SCINANIA, '6.2.6(3)')} \cdot ${hw} \cdot ${wpisz(p.tw)} \cdot 10^{-2}` }
    : { wzor: S`A_{v,z} = A - 2 b t_f + (t_w + 2 r) t_f`, ...podstaw`\left[${wpisz(p.A, 0)} - 2 \cdot ${p.b} \cdot ${wpisz(p.tf)} + (${wpisz(p.tw)} + 2 \cdot ${p.r}) \cdot ${wpisz(p.tf)}\right] \cdot 10^{-2}` };

  const Av = krok({
    symbol: S`A_{v,${os}}`, nazwa: 'Pole czynne przy ścinaniu', punkt: '6.2.6(3)', jednostka: 'cm²', wynik: (os === 'z' ? poleScinania(o.pret.przekroj) : poleScinaniaWBok(o.pret.przekroj)) / CM2,
    opis: os === 'z' ? 'Siłę pionową niesie środnik z kawałkiem pasów przy wyokrągleniach.' : 'Siłę w bok niosą oba pasy.',
    ...(os === 'z' ? zPasami : { wzor: S`A_{v,y} = A - h_w \cdot t_w`, ...podstaw`(${wpisz(p.A, 0)} - ${hw} \cdot ${wpisz(p.tw)}) \cdot 10^{-2}` }),
  });

  const zSila = Liczba.zRachunku('Część nośności, która zostaje po skręcaniu', poSkrecaniu, BEZ, zSilZestawu(o, q.zestaw, ['T']).concat(p.It, p.Iw));
  const skrecany = poSkrecaniu < 1;

  krok({
    symbol: skrecany ? S`V_{pl,T,${os},Rd}` : S`V_{pl,${os},Rd}`, nazwa: 'Nośność na ścinanie', punkt: skrecany ? '6.2.7(9) (6.26)' : '6.2.6(2) (6.18)', jednostka: 'kN', wynik: VRd / KN,
    opis: skrecany ? `Skręcanie zajęło już część wytrzymałości na ścinanie, zostaje ${plKrotko(100 * poSkrecaniu, 0)}%.` : 'Stal płynie od ścinania przy naprężeniu √3 razy mniejszym niż od rozciągania.',
    wzor: S`V_{pl,Rd} = ${skrecany ? S`k_T \cdot ` : ''}\frac{A_v \cdot f_y / \sqrt{3}}{\gamma_{M0}}`, ...podstaw`${skrecany ? czlon`${wpisz(zSila, 4)} \cdot ` : czlon``}\frac{${wpisz(Av, 2)} \cdot 10^2 \cdot ${wpisz(fy, 0)} / \sqrt{3}}{${gammaM0()}} \cdot 10^{-3}`,
  });
}

export function krokiSkrecania(o: OpisywanyPret, { fy }: Material, { krok }: Slad): void {
  const q = o.wynik.przekroje.skrecanie;
  const { przekroj: p } = o.dane;
  const zrodla = zSilZestawu(o, q.zestaw, ['T']).concat(p.It, p.Iw);
  const [swobodne, spaczeniowe] = [Liczba.zRachunku('Skręcanie swobodne', Math.abs(q.sily.swobodne) / KNM, 'kNm', zrodla), Liczba.zRachunku('Skręcanie ze spaczeniem', Math.abs(q.sily.spaczeniowe) / KNM, 'kNm', zrodla)];

  const odSwobodnego = krok({
    symbol: S`\tau_{t,Ed}`, nazwa: 'Naprężenie od skręcania swobodnego', punkt: '6.2.7(2)', jednostka: 'MPa', wynik: q.wynik.skrecanie.swobodne, opis: `${gdzie(o, q)} Ta część obraca przekrój, a pasy nie wyginają się przy tym w bok.`,
    wzor: S`\tau_{t,Ed} = \frac{T_{t,Ed} \cdot t_f}{I_t}`, ...podstaw`\frac{${wpisz(swobodne, 4)} \cdot 10^6 \cdot ${wpisz(p.tf)}}{${wpisz(p.It, 0)}}`,
  });

  const odSpaczenia = krok({
    symbol: S`\tau_{w,Ed}`, nazwa: 'Naprężenie od skręcania ze spaczeniem', punkt: '6.2.7(4)', jednostka: 'MPa', wynik: q.wynik.skrecanie.spaczeniowe, opis: 'Ta część wygina pasy w przeciwne strony, więc ścina je w bok.',
    wzor: S`\tau_{w,Ed} = \frac{T_{w,Ed} \cdot b^2 (h - t_f)}{16 \cdot I_w}`, ...podstaw`\frac{${wpisz(spaczeniowe, 4)} \cdot 10^6 \cdot ${p.b}^2 \cdot (${p.h} - ${wpisz(p.tf)})}{16 \cdot ${wpisz(p.Iw, 0)}}`,
  });

  krok({ symbol: S`\tau_{Ed}`, nazwa: 'Naprężenie razem', punkt: '6.2.7(1)', jednostka: 'MPa', wynik: q.wynik.skrecanie.swobodne + q.wynik.skrecanie.spaczeniowe, opis: 'Obie części działają w tym samym pasie.', wzor: S`\tau_{Ed} = \tau_{t,Ed} + \tau_{w,Ed}`, ...podstaw`${wpisz(odSwobodnego, 2)} + ${wpisz(odSpaczenia, 2)}` });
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
  const zSpaczenia = momentZeSpaczenia(o.pret.przekroj, sily.bimoment) / KNM;
  const nosnosc = Liczba.zRachunku('Nośność na siłę podłużną', w.NRd / KN, 'kN', [p.A, material.fy]);

  const n = N.wartosc > NAPRAWDE ? krok({ symbol: 'n', nazwa: 'Udział siły podłużnej', punkt: '6.2.9.1(5)', jednostka: BEZ, wynik: w.n, opis: gdzie(o, q), wzor: S`n = \frac{N_{Ed}}{N_{Rd}}`, ...podstaw`\frac{${wpisz(N, 2)}}{${wpisz(nosnosc, 1)}}` }) : null;

  const spaczenie = zSpaczenia > NAPRAWDE ? krok({
    symbol: S`M_{w,Ed}`, nazwa: 'Moment w bok od skręcania', punkt: '6.2.7(4)', jednostka: 'kNm', wynik: zSpaczenia, opis: 'Skręcanie zgina pasy w przeciwne strony. W gorszym pasie dodaje się to do momentu w bok.', wzor: S`M_{w,Ed} = \frac{2 \cdot B_{Ed}}{h - t_f}`,
    ...podstaw`\frac{2 \cdot ${wpisz(Liczba.zRachunku('Bimoment', Math.abs(sily.bimoment) / 1e9, 'kNm²', zSilZestawu(o, q.zestaw, ['T']).concat(p.It, p.Iw)), 5)} \cdot 10^3}{${p.h} - ${wpisz(p.tf)}}`,
  }) : null;

  const momentWBok = spaczenie ? czlon`(${wpisz(Mz, 3)} + ${wpisz(spaczenie, 3)})` : wpisz(Mz, 3);

  if (w.klasa.klasa > 2) {
    const zGornegoPasa = Liczba.zRachunku('Udział bimomentu', w.sumaNaprezen - w.n - (MyRd ? w.zginanieY : 0) - (Mz.wartosc > 0 ? w.zginanieZ : 0), BEZ, [p.b, p.tf, p.h, material.fy, ...zSilZestawu(o, q.zestaw, ['T'])]);
    const udzialy = [...(n ? [wpisz(n, 4)] : []), ...(MyRd ? [czlon`\frac{${wpisz(My, 3)}}{${wpisz(MyRd, 3)}}`] : []), ...(MzRd && Mz.wartosc > NAPRAWDE ? [czlon`\frac{${wpisz(Mz, 3)}}{${wpisz(MzRd, 3)}}`] : []), ...(spaczenie ? [wpisz(zGornegoPasa, 4)] : [])];

    krok({
      symbol: S`\eta`, nazwa: 'Suma naprężeń na skraju', punkt: w.klasa.klasa === 4 ? '6.2.9.3 (6.44)' : '6.2.9.2 (6.42)', jednostka: BEZ, wynik: w.lacznie, opis: 'W klasie 3 i 4 udziały sił po prostu się dodają, bo płynąć może tylko skraj.',
      wzor: S`\frac{N_{Ed}}{N_{Rd}} + \frac{M_{y,Ed}}{M_{y,Rd}} + \frac{M_{z,Ed}}{M_{z,Rd}}${spaczenie ? S` + \frac{B_{Ed}}{B_{Rd}}` : ''} \le 1`, ...podstaw`${udzialy.reduce((a, b) => czlon`${a} + ${b}`)}`,
    });

    return;
  }

  const a = Liczba.zRachunku('Udział środnika w polu', Math.min(0.5, (o.pret.przekroj.A - 2 * o.pret.przekroj.b * o.pret.przekroj.tf) / o.pret.przekroj.A), BEZ, [p.A, p.b, p.tf]);
  const MNy = MyRd && n ? krok({ symbol: 'M_{N,y,Rd}', nazwa: 'Nośność na zginanie przy tej sile', punkt: '6.2.9.1(5) (6.36)', jednostka: 'kNm', wynik: w.MNyRd / KNM, opis: 'Siła podłużna zajmuje część przekroju, reszta zostaje na moment.', wzor: S`M_{N,y,Rd} = M_{y,Rd} \cdot \frac{1 - n}{1 - 0{,}5 a} \le M_{y,Rd}`, ...podstaw`${wpisz(MyRd, 3)} \cdot \min\left(1; \frac{1 - ${wpisz(n, 4)}}{1 - ${zEC3(0.5, '6.2.9.1(5)')} \cdot ${wpisz(a, 4)}}\right)` }) : MyRd;

  const MNz = MzRd && n && n.wartosc > a.wartosc ? krok({ symbol: 'M_{N,z,Rd}', nazwa: 'Nośność na zginanie w bok przy tej sile', punkt: '6.2.9.1(5) (6.38)', jednostka: 'kNm', wynik: w.MNzRd / KNM, opis: 'Siły jest więcej, niż mieści środnik, więc zabiera też część pasów.', wzor: S`M_{N,z,Rd} = M_{z,Rd} \left[1 - \left(\frac{n - a}{1 - a}\right)^2\right]`, ...podstaw`${wpisz(MzRd, 3)} \cdot \left[1 - \left(\frac{${wpisz(n, 4)} - ${wpisz(a, 4)}}{1 - ${wpisz(a, 4)}}\right)^{2}\right]` }) : MzRd;
  const wPionie = MNy ? czlon`\frac{${wpisz(My, 3)}}{${wpisz(MNy, 3)}}` : null;
  const naBok = MNz ? czlon`\frac{${momentWBok}}{${wpisz(MNz, 3)}}` : null;
  const beta = MNz && MNy && n ? krok({ symbol: S`\beta`, nazwa: 'Wykładnik', punkt: '6.2.9.1(6)', jednostka: BEZ, wynik: w.beta, opis: 'Dla dwuteownika α = 2, a β rośnie z siłą podłużną.', wzor: S`\beta = 5 n \ge 1`, ...podstaw`\max(${zEC3(1, '6.2.9.1(6)')}; ${zEC3(5, '6.2.9.1(6)')} \cdot ${wpisz(n, 4)})` }) : null;
  const suma = wPionie && naBok ? [czlon`\left(${wPionie}\right)^{2} + \left(${naBok}\right)^{${beta ? wpisz(beta, 3) : zEC3(1, '6.2.9.1(6)')}}`] : [];
  const skladniki = [...(n ? [wpisz(n, 4)] : []), ...(wPionie ? [wPionie] : []), ...(naBok ? [naBok] : []), ...suma];

  krok({
    symbol: S`\eta`, nazwa: 'Wszystkie siły w przekroju', punkt: '6.2.9.1(6) (6.41)', jednostka: BEZ, wynik: w.lacznie, opis: 'Liczy się największa z tych wartości. Gdy przekracza 1, przekrój płynie cały.',
    wzor: S`\max\left(n; \frac{M_{y,Ed}}{M_{N,y,Rd}}; \frac{M_{z,Ed}}{M_{N,z,Rd}}; \left(\frac{M_{y,Ed}}{M_{N,y,Rd}}\right)^2 + \left(\frac{M_{z,Ed}}{M_{N,z,Rd}}\right)^\beta\right) \le 1`, ...podstaw`\max\left(${skladniki.reduce((x, y) => czlon`${x}; ${y}`)}\right)`,
  });
}

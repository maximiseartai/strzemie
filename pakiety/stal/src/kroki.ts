import { ciag, czlon, Liczba, nieDecyduje, plKrotko, podstaw, takze, Wybor, wpisz, wpiszKrotko, wymagane, type Czlon, type Dane, type Krok, type ZrodloLiczby } from '@strzemie/silnik/wspolne';
import type { BelkaStalowa, WynikBelki, WynikZwichrzenia } from './belka.ts';
import { E_MPA, G_MPA } from './gatunki.ts';
import { krokiObciazenia, type ZebraneObciazenie } from './kroki-obciazenia.ts';
import { krokiPasa } from './kroki-pasa.ts';
import { krokiRedukcji } from './kroki-zwichrzenia.ts';
import { poleScinania, redukcjaOdScinania, wysokoscSrodnika } from './nosnosc.ts';
import { opisyScianek, zapisPolaScinania } from './pret-kroki-ksztaltu.ts';
import { krokiMaterialu, type Material } from './pret-kroki-przekroju.ts';
import { gammaM0, gammaM1, modulE, najmniejsza, nowySlad, zEC3, znaczaco, type Slad } from './pret-slad.ts';
import { KN, KNM, MM } from './sily-preta.ts';
import { CM, CM2, CM3, CM4, CM6 } from './skala.ts';
import type { IdSprawdzeniaStali } from './sprawdzenia.ts';
import { krokiDociskuBelki, krokiDrganBelki, krokiSrodnikaBelki } from './srodnik-belki.ts';
import { momentKrytycznyZeWzoru } from './zwichrzenie.ts';

export interface GrupaKrokow {
  id: IdSprawdzeniaStali | 'obciazenie' | 'przekroj' | 'zwichrzenie-uproszczone' | 'interakcja-porownanie';
  nazwa: string;
  kroki: Krok[];
}

const S = String.raw;

const BEZ = '';

const BEZ_OSLABIENIA = 1e-9;

export interface OpisywanaBelka {
  belka: BelkaStalowa;
  dane: Dane<BelkaStalowa>;
  w: WynikBelki;
}

const rozpietosc = ({ dane }: OpisywanaBelka): Czlon => wpiszKrotko(dane.rozpietoscM, 4);

function krokiKlasy({ belka: { przekroj }, dane, w: { klasa } }: OpisywanaBelka, { krok }: Slad): void {
  const opisy = opisyScianek(dane.przekroj);

  for (const ktora of ['pas', 'srodnik'] as const) {
    const opis = opisy[ktora];
    const { smuklosc, granice, klasa: nr } = klasa[ktora];

    if (opis) krok({ symbol: opis.symbol, nazwa: opis.nazwa, punkt: `tabl. 5.2, ${opis.arkusz}`, jednostka: BEZ, wynik: smuklosc, opis: `Klasa ${nr}: granice klas 1, 2 i 3 to ${granice.map((g) => plKrotko(g, 1)).join('; ')}. Im smuklejsza ścianka, tym wcześniej się wybrzusza.`, ...opis.zapis });
  }

  const sprezysty = klasa.klasa === 3;

  krok({
    symbol: sprezysty ? 'W_{el,y}' : 'W_{pl,y}', nazwa: 'Wskaźnik wytrzymałości', punkt: '6.2.5(2)', jednostka: 'cm³', wynik: (sprezysty ? przekroj.WelY : przekroj.WplY) / CM3,
    opis: `Z wymiarów profilu ${przekroj.nazwa}. ${sprezysty ? 'Klasa 3: skraj przekroju popłynie, ale głębiej stal pozostanie sprężysta.' : 'Klasa 1 albo 2: przekrój może uplastycznić się cały.'}`,
    wzor: sprezysty ? S`W_{el,y} = \frac{I_y}{h/2}` : S`W_{pl,y} = 2 \cdot S_y`, ...podstaw`${wpisz(sprezysty ? dane.przekroj.WelY : dane.przekroj.WplY, 1, 1 / CM3)}`,
  });
}

interface Nosnosci {
  M: Liczba;
  McRd: Liczba;
}

function krokiZginania(b: OpisywanaBelka, q: Liczba, { fy }: Material, { krok }: Slad): Nosnosci {
  const { dane: { przekroj }, w } = b;
  const sprezysty = w.klasa.klasa === 3;
  const M = krok({ symbol: 'M_{Ed}', nazwa: 'Największy moment', punkt: '', jednostka: 'kNm', wynik: w.MEdKNm, opis: 'W środku belki swobodnie podpartej.', wzor: S`M_{Ed} = \frac{q_{Ed} \cdot L^2}{8}`, ...podstaw`\frac{${znaczaco(q, 3)} \cdot ${rozpietosc(b)}^2}{8}` });

  const McRd = krok({
    symbol: 'M_{c,Rd}', nazwa: 'Nośność przy zginaniu', punkt: sprezysty ? '6.2.5(2) (6.14)' : '6.2.5(2) (6.13)', jednostka: 'kNm', wynik: w.McRdKNm, opis: 'Moment, przy którym przekrój płynie.',
    wzor: S`M_{c,Rd} = \frac{W \cdot f_y}{\gamma_{M0}}`, ...podstaw`\frac{${wpisz(sprezysty ? przekroj.WelY : przekroj.WplY, 1, 1 / CM3)} \cdot 10^3 \cdot ${wpisz(fy, 0)}}{${gammaM0()}} \cdot 10^{-6}`,
  });

  return { M, McRd };
}

interface Scinanie {
  V: Liczba;
  VplRd: Liczba;
}

function krokiScinania(b: OpisywanaBelka, q: Liczba, { fy }: Material, { krok }: Slad): Scinanie {
  const { belka: { przekroj }, dane, w } = b;
  const { zapis, opis } = zapisPolaScinania(dane.przekroj, 'z', przekroj);
  const V = krok({ symbol: 'V_{Ed}', nazwa: 'Siła przy podporze', punkt: '', jednostka: 'kN', wynik: w.VEdKN, opis: 'Połowa całego obciążenia belki.', wzor: S`V_{Ed} = \frac{q_{Ed} \cdot L}{2}`, ...podstaw`\frac{${znaczaco(q, 3)} \cdot ${rozpietosc(b)}}{2}` });
  const Av = krok({ symbol: 'A_v', nazwa: 'Pole czynne przy ścinaniu', punkt: '6.2.6(3)', jednostka: 'cm²', wynik: poleScinania(przekroj) / CM2, opis, ...zapis });
  const VplRd = krok({ symbol: 'V_{pl,Rd}', nazwa: 'Nośność przy ścinaniu', punkt: '6.2.6(2) (6.18)', jednostka: 'kN', wynik: w.VplRdKN, opis: 'Stal płynie od ścinania przy naprężeniu √3 razy mniejszym niż od rozciągania.', wzor: S`V_{pl,Rd} = \frac{A_v \cdot f_y / \sqrt{3}}{\gamma_{M0}}`, ...podstaw`\frac{${znaczaco(Av, 2)} \cdot 10^2 \cdot ${wpisz(fy, 0)} / \sqrt{3}}{${gammaM0()}} \cdot 10^{-3}` });

  return { V, VplRd };
}

function krokiZeScinaniem({ belka, dane, w }: OpisywanaBelka, { q, VplRd, fy }: { q: Liczba; VplRd: Liczba; fy: Liczba }, { krok }: Slad): void {
  if (!w.zeScinaniem) return;
  const { xM, VEdKN, MVRdKNm } = w.zeScinaniem;
  const { przekroj: p } = dane;
  const V = Liczba.zRachunku('Siła poprzeczna w tym miejscu', VEdKN, 'kN', [q, dane.rozpietoscM, VplRd]);
  const hw = Liczba.zRachunku('Wysokość środnika', wysokoscSrodnika(belka.przekroj), 'mm', [p.h, p.tf]);
  const oslabienie = redukcjaOdScinania(VEdKN, w.VplRdKN);
  const miejsce = `W odległości ${plKrotko(xM)} m od podpory siła poprzeczna to`;

  const rho = krok({
    symbol: S`\rho`, nazwa: 'Osłabienie środnika', jednostka: BEZ, wynik: oslabienie,
    ...(oslabienie < BEZ_OSLABIENIA ? { punkt: '6.2.8(2)', opis: `${miejsce} dokładnie połowa nośności. Bliżej podpory moment jest mniejszy, a dalej ścinanie już nie przeszkadza.`, wzor: S`V_{Ed} \le \tfrac{1}{2} V_{pl,Rd} \;\Rightarrow\; \rho = 0`, ...podstaw`${zEC3(0, '6.2.8(2)')}` }
      : { punkt: '6.2.8(3)', opis: `${miejsce} jeszcze ponad połowa nośności.`, wzor: S`\rho = \left(\frac{2 V_{Ed}}{V_{pl,Rd}} - 1\right)^2 \le 1`, ...podstaw`${najmniejsza({ wartosc: (2 * VEdKN / w.VplRdKN - 1) ** 2, zapis: czlon`\left(\frac{2 \cdot ${znaczaco(V, 3)}}{${znaczaco(VplRd, 3)}} - 1\right)^{2}` }, { wartosc: 1, zapis: zEC3(1, '6.2.8(3)') })}` }),
  });

  const caly = { wartosc: w.W, zapis: wpisz(w.klasa.klasa === 3 ? p.WelY : p.WplY, 0) };
  const bezSrodnika = { wartosc: belka.przekroj.WplY - (oslabienie * hw.wartosc ** 2 * belka.przekroj.tw) / 4, zapis: czlon`${wpisz(p.WplY, 0)} - \frac{${znaczaco(rho, 4)} \cdot (${wpisz(hw)} \cdot ${wpisz(p.tw)})^{2}}{4 \cdot ${wpisz(p.tw)}}` };

  krok({
    symbol: 'M_{y,V,Rd}', nazwa: 'Nośność przy zginaniu ze ścinaniem', punkt: '6.2.8(5) (6.30)', jednostka: 'kNm', wynik: MVRdKNm, opis: 'Część środnika jest zajęta ścinaniem, więc na moment zostaje mniej.', wzor: S`M_{y,V,Rd} = \left(W_{pl,y} - \frac{\rho A_w^2}{4 t_w}\right) \frac{f_y}{\gamma_{M0}} \le M_{c,Rd}`,
    ...podstaw`${najmniejsza(caly, bezSrodnika)} \cdot \frac{${wpisz(fy, 0)}}{${gammaM0()}} \cdot 10^{-6}`,
  });
}

const [C1, C2] = [1.127, 0.454] as const;

const ZE_ZRODLA = 'NCCI SN003a, wzór (2)';

const zTablic = (nazwa: 'C₁' | 'C₂', wartosc: number): Czlon => wpisz(Liczba.przyjeta(`${nazwa} z tablic NCCI SN003a dla belki swobodnie podpartej z równomiernym obciążeniem`, wartosc, BEZ), 3);

export const przytrzymaniaBelki = ({ ktoTrzyma }: Dane<BelkaStalowa>): readonly ZrodloLiczby[] => (ktoTrzyma.rodzaj === 'belki' ? [...ktoTrzyma.gdzieM] : [Wybor.zPola(ktoTrzyma, 'rodzaj')]);

function wysokoscObciazenia({ belka: { przekroj, obciazenieNa }, dane }: OpisywanaBelka): Liczba {
  const [wartosc, zrodla] = obciazenieNa === 'gornyPas' ? [przekroj.h / 2, [dane.przekroj.h]] : [0, []];

  return Liczba.zRachunku('Wysokość obciążenia nad osią belki', wartosc, 'mm', [...zrodla, Wybor.zPola(dane, 'obciazenieNa')]);
}

function krokiZeWzoru(b: OpisywanaBelka, zg: Liczba, { krok }: Slad): void {
  const { belka: { przekroj: p, rozpietoscM: L }, dane: { przekroj: d } } = b;
  const Ncr = (Math.PI ** 2 * E_MPA * p.Iz) / (L * MM) ** 2;
  const zObciazenia = czlon`${zTablic('C₂', C2)} \cdot ${wpisz(zg, 2, 1 / CM)}`;

  const sila = krok({
    symbol: 'N_{cr,z}', nazwa: 'Siła, która wygięłaby belkę w bok', punkt: ZE_ZRODLA, jednostka: 'kN', wynik: Ncr / KN, opis: 'Tyle wytrzymałby ten sam profil jako smukły słup. Od tego zaczyna się kontrola drugą drogą, ze wzoru z tablic.',
    wzor: S`N_{cr,z} = \frac{\pi^2 E I_z}{L^2}`, ...podstaw`\frac{\pi^{2} \cdot ${modulE()} \cdot ${wpisz(d.Iz, 1, 1 / CM4)} \cdot 10^4}{(${rozpietosc(b)} \cdot 10^3)^{2}} \cdot 10^{-3}`,
  });

  const [zeSpaczenia, zeSkrecania] = [Liczba.zRachunku('Udział spaczenia', p.Iw / p.Iz / CM2, 'cm²', [d.Iw, d.Iz]), Liczba.zRachunku('Udział skręcania', (G_MPA * p.It) / Ncr / CM2, 'cm²', [d.It, sila])];

  const ramie = krok({
    symbol: 'R', nazwa: 'Ramię oporu przy skręcaniu', punkt: ZE_ZRODLA, jednostka: 'cm', wynik: Math.sqrt(zeSpaczenia.wartosc + zeSkrecania.wartosc + ((C2 * zg.wartosc) / CM) ** 2), opis: 'Pasy zginane w przeciwne strony, skręcany przekrój i miejsce, w którym leży obciążenie.',
    wzor: S`R = \sqrt{\frac{I_w}{I_z} + \frac{G I_t}{N_{cr,z}} + (C_2 z_g)^2}`, ...podstaw`\sqrt{${znaczaco(zeSpaczenia, 1)} + ${znaczaco(zeSkrecania, 1)} + (${zObciazenia})^{2}}`,
  });

  krok({
    symbol: 'M_{cr}', nazwa: 'Ten sam moment ze wzoru z tablic', punkt: ZE_ZRODLA, jednostka: 'kNm', wynik: momentKrytycznyZeWzoru(p, L * MM, { E: E_MPA, G: G_MPA }, { C1, C2, zg: zg.wartosc }) / KNM, opis: `C1 = ${plKrotko(C1, 3)} i C2 = ${plKrotko(C2, 3)} są dla belki swobodnie podpartej z równomiernym obciążeniem. Do dalszych obliczeń idzie moment z energii.`,
    wzor: S`M_{cr} = C_1 N_{cr,z} \left(R - C_2 z_g\right)`, ...podstaw`${zTablic('C₁', C1)} \cdot ${znaczaco(sila, 2)} \cdot (${znaczaco(ramie, 3)} - ${zObciazenia}) \cdot 10^{-2}`,
  });
}

function krokMomentuKrytycznego(b: OpisywanaBelka, { z, M, zg }: { z: WynikZwichrzenia; M: Liczba; zg: Liczba }, { krok }: Slad): Liczba {
  const { belka: { ktoTrzyma }, dane } = b;
  const { przekroj: p } = dane;
  const mnoznik = Liczba.zRachunku('Mnożnik krytyczny', z.mnoznik, BEZ, [M]);

  const wymiary = [
    czlon`{I_z = ${wpisz(p.Iz, 1, 1 / CM4)}\,\text{cm}^4}`, czlon`{I_w = ${wpisz(p.Iw, 0, 1 / CM6)}\,\text{cm}^6}`, czlon`{I_t = ${wpisz(p.It, 2, 1 / CM4)}\,\text{cm}^4}`, czlon`{z_g = ${wpisz(zg)}\,\text{mm}}`,
    czlon`{\alpha_{cr} \cdot M_{Ed} = ${nieDecyduje(znaczaco(mnoznik, 4))} \cdot ${nieDecyduje(znaczaco(M, 3))}}${takze([dane.rozpietoscM, ...przytrzymaniaBelki(dane), ...(ktoTrzyma.rodzaj === 'nikt' ? [] : [p.h])])}`,
  ] as const;

  return krok({
    symbol: 'M_{cr}', nazwa: 'Moment krytyczny', punkt: '6.3.2.2(2)', jednostka: 'kNm', wynik: z.McrKNm,
    opis: `Moment, przy którym idealnie prosta belka ucieka w bok. Program szuka obciążenia, przy którym wygięcie w bok razem ze skręceniem nie kosztuje już żadnej energii. Wychodzi ${plKrotko(z.mnoznik, 3)} razy większe niż to na belce.`,
    wzor: S`\tfrac{1}{2}\int_0^L \left(E I_z u''^2 + E I_w \varphi''^2 + G I_t \varphi'^2\right) dx = \alpha_{cr} \int_0^L \left(\tfrac{1}{2} q_{Ed}\, z_g \varphi^2 - M_{Ed}\, u'' \varphi\right) dx`,
    ...podstaw`${ciag(wymiary, S`,\;\allowbreak `)}`,
  });
}

const koniecOdcinka = (dane: Dane<BelkaStalowa>, odcinek: readonly [number, number]): readonly Liczba[] => (dane.ktoTrzyma.rodzaj === 'belki' ? dane.ktoTrzyma.gdzieM.filter((x) => odcinek.includes(x.wartosc)) : []);

function krokiZwichrzenia(b: OpisywanaBelka, { M, McRd }: Nosnosci, slad: Slad): void {
  const { belka, dane, w: { zwichrzenie: z, MbRdKNm } } = b;

  if (!z) return;
  const zg = wysokoscObciazenia(b);
  const Mcr = krokMomentuKrytycznego(b, { z, M, zg }, slad);

  if (belka.ktoTrzyma.rodzaj === 'nikt') krokiZeWzoru(b, zg, slad);

  const lambda = slad.krok({
    symbol: S`\bar\lambda_{LT}`, nazwa: 'Smukłość przy zwichrzeniu', punkt: '6.3.2.2(1)', jednostka: BEZ, wynik: z.lambda, opis: 'Porównuje nośność przekroju z momentem krytycznym. Im większa, tym bardziej o belce decyduje ucieczka w bok, a nie wytrzymałość stali.',
    wzor: S`\bar\lambda_{LT} = \sqrt{\frac{W_y f_y}{M_{cr}}}`, ...podstaw`\sqrt{\frac{${znaczaco(McRd, 3)}}{${znaczaco(Mcr, 3)}}}`,
  });

  const { chi, symbol } = krokiRedukcji({
    z, lambda, walcowane: belka.metoda === 'walcowane', smuklosc: belka.przekroj.h / belka.przekroj.b, metoda: Wybor.zPola(dane, 'metoda'),
    Cm: Liczba.zRachunku('Wyrównanie wykresu momentów', z.Cm, BEZ, belka.ktoTrzyma.rodzaj === 'belki' ? [dane.rozpietoscM, ...koniecOdcinka(dane, z.odcinekM)] : przytrzymaniaBelki(dane)),
  }, slad);

  slad.krok({ symbol: 'M_{b,Rd}', nazwa: 'Nośność na zwichrzenie', punkt: '6.3.2.1(3) (6.55)', jednostka: 'kNm', wynik: MbRdKNm, opis: 'Moment, który belka przeniesie, zanim ucieknie w bok.', wzor: S`M_{b,Rd} = ${symbol} \cdot \frac{W_y f_y}{\gamma_{M1}}`, ...podstaw`${znaczaco(chi, 4)} \cdot \frac{${znaczaco(McRd, 3)}}{${gammaM1()}}` });
}

function krokiUgiecia(b: OpisywanaBelka, charakterystyczne: Czlon, { krok }: Slad): void {
  const { belka: { ugiecieGraniczne }, dane, w } = b;

  krok({ symbol: 'w', nazwa: 'Ugięcie', punkt: 'EC0, 6.5.3 (6.14b)', jednostka: 'mm', wynik: w.ugiecieMm, opis: 'W środku belki, od obciążeń bez współczynników bezpieczeństwa.', wzor: S`w = \frac{5}{384} \cdot \frac{q_k L^4}{E I_y}`, ...podstaw`\frac{5}{384} \cdot \frac{${charakterystyczne} \cdot (${rozpietosc(b)} \cdot 10^3)^{4}}{${modulE()} \cdot ${wpisz(dane.przekroj.Iy, 1, 1 / CM4)} \cdot 10^4}` });
  krok({ symbol: 'w_{max}', nazwa: 'Ugięcie dopuszczalne', punkt: 'NA.22', jednostka: 'mm', wynik: w.ugiecieGraniczneMm, opis: `Załącznik krajowy: L/${ugiecieGraniczne}.`, wzor: S`w_{max} = \frac{L}{${String(ugiecieGraniczne)}}`, ...podstaw`\frac{${rozpietosc(b)} \cdot 10^3}{${wpisz(Liczba.zNormy(ugiecieGraniczne, { norma: 'EC3-1-1:2006', punkt: 'NA.22' }, dane.ugiecieGraniczne), 0)}}` });
}

const DZIALY = [
  { id: 'obciazenie', nazwa: 'Obciążenie belki' }, { id: 'przekroj', nazwa: 'Klasa przekroju' }, { id: 'stal-zginanie', nazwa: 'Zginanie' }, { id: 'stal-zwichrzenie', nazwa: 'Zwichrzenie' },
  { id: 'zwichrzenie-uproszczone', nazwa: 'Zwichrzenie metodą uproszczoną' }, { id: 'stal-scinanie', nazwa: 'Ścinanie' }, { id: 'stal-zginanie-scinanie', nazwa: 'Zginanie ze ścinaniem' }, { id: 'stal-srodnik', nazwa: 'Smukłość środnika' },
  { id: 'stal-docisk', nazwa: 'Środnik nad podporą' }, { id: 'stal-ugiecie', nazwa: 'Ugięcie' }, { id: 'stal-drgania', nazwa: 'Drgania stropu' },
] as const satisfies readonly Pick<GrupaKrokow, 'id' | 'nazwa'>[];

export function krokiBelki(belka: BelkaStalowa, w: WynikBelki, zebrane?: ZebraneObciazenie): GrupaKrokow[] {
  const dane = Liczba.dane(belka);
  const b = { belka, dane, w };
  const slady = new Map(DZIALY.map(({ id }) => [id, nowySlad()]));
  const dzial = (id: (typeof DZIALY)[number]['id']): Slad => wymagane(slady.get(id), `dział obliczeń ${id}`);
  const { obliczeniowe: q, charakterystyczne } = zebrane ? krokiObciazenia(zebrane, dzial('obciazenie')) : { obliczeniowe: dane.obliczenioweKNm, charakterystyczne: znaczaco(dane.charakterystyczneKNm, 3) };
  const material = krokiMaterialu({ gatunek: belka.gatunek, najgrubszaMm: Math.max(belka.przekroj.tf, belka.przekroj.tw), wybor: Wybor.zPola(dane, 'gatunek'), fy: w.fy, epsilon: w.klasa.epsilon }, dzial('przekroj'));
  krokiKlasy(b, dzial('przekroj'));
  const nosnosci = krokiZginania(b, q, material, dzial('stal-zginanie'));
  krokiZwichrzenia(b, nosnosci, dzial('stal-zwichrzenie'));

  if (w.zwichrzenie) krokiPasa(b, { ...nosnosci, q, fy: material.fy }, dzial('zwichrzenie-uproszczone'));

  const { V, VplRd } = krokiScinania(b, q, material, dzial('stal-scinanie'));
  krokiZeScinaniem(b, { q, VplRd, fy: material.fy }, dzial('stal-zginanie-scinanie'));
  const sily = { V, M: nosnosci.M };
  krokiSrodnikaBelki(b, sily, material, dzial('stal-srodnik'));
  krokiDociskuBelki(b, sily, material, dzial('stal-docisk'));
  krokiUgiecia(b, charakterystyczne, dzial('stal-ugiecie'));
  krokiDrganBelki(b, dzial('stal-drgania'));

  return DZIALY.flatMap(({ id, nazwa }) => {
    const { kroki } = dzial(id);

    return kroki.length > 0 ? [{ id, nazwa, kroki }] : [];
  });
}

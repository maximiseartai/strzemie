import { czlon, Liczba, plKrotko, podstaw, Wybor, wpisz } from '@strzemie/silnik/wspolne';
import type { GrupaKrokow } from './kroki.ts';
import { ETA_SCINANIA } from './nosnosc.ts';
import { krokiDocisku, krokiDrgan } from './pret-kroki-docisku.ts';
import { zrodlaSrodnika } from './pret-kroki-ksztaltu.ts';
import { krokiKlasy, krokiMaterialu, krokiRazem, krokiScinania, krokiSily, krokiSkrecania, krokiZginania, type Material } from './pret-kroki-przekroju.ts';
import { krokiInterakcji, krokiPorownania, krokiWyboczenia, krokiZwichrzenia } from './pret-kroki-statecznosci.ts';
import { gammaM1, gdzie, najwieksza, nowySlad, zEC3, zSilZestawu, zSrodnikow, type DaneSil, type OpisywanyPret, znaczaco, type Slad } from './pret-slad.ts';
import type { UgieciePreta } from './pret-sprawdzenia.ts';
import { najgrubszaScianka, type PretStalowy, type WynikPreta } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import type { IdSprawdzeniaStali } from './sprawdzenia.ts';

const S = String.raw;

const BEZ = '';

interface OpisywanySrodnik {
  hw: Liczba;
  tw: Liczba;
  smuklosc: number;
  granica: number;
  epsilon: Liczba;
}

export function krokiSmuklosciSrodnika({ hw, tw, smuklosc, granica, epsilon }: OpisywanySrodnik, { krok }: Slad): void {
  krok({ symbol: S`\tfrac{h_w}{t_w}`, nazwa: 'Smukłość środnika', punkt: '6.2.6(6)', jednostka: BEZ, wynik: smuklosc, opis: 'Wysokość środnika między pasami przez jego grubość.', wzor: S`\frac{h_w}{t_w}`, ...podstaw`\frac{${wpisz(hw)}}{${wpisz(tw)}}` });
  krok({ symbol: S`72\tfrac{\varepsilon}{\eta}`, nazwa: 'Smukłość graniczna', punkt: '6.2.6(6) (6.22)', jednostka: BEZ, wynik: granica, opis: 'Do tej smukłości środnik nie pofałduje się od ścinania.', wzor: S`72 \cdot \frac{\varepsilon}{\eta}`, ...podstaw`${zEC3(72, '6.2.6(6)')} \cdot \frac{${znaczaco(epsilon, 4)}}{${zEC3(ETA_SCINANIA, '6.2.6(6)')}}` });
}

export function krokiSrodnika(o: Pick<OpisywanyPret, 'wynik' | 'pret'> & { dane: DaneSil & Pick<OpisywanyPret['dane'], 'przekroj'> }, { fy, epsilon }: Material, slad: Slad): void {
  const { srodnik: w, przekroje: { srodnik: q } } = o.wynik;
  const { przekroj: p } = o.dane;
  const { krok } = slad;

  if (!w) return;
  const zrodla = zrodlaSrodnika(p);
  const [wysokosc, grubosc] = [Liczba.zRachunku('Wysokość środnika', w.wysokosc, 'mm', zrodla.hw), Liczba.zRachunku('Grubość środnika', w.grubosc, 'mm', zrodla.tw)];
  krokiSmuklosciSrodnika({ hw: wysokosc, tw: grubosc, smuklosc: w.smuklosc, granica: w.granica, epsilon }, slad);

  if (w.smuklosc <= w.granica) return;
  const [hw, tw] = [wpisz(wysokosc), wpisz(grubosc)];
  const lambda = krok({ symbol: S`\bar\lambda_w`, nazwa: 'Smukłość środnika przy ścinaniu', punkt: 'EN 1993-1-5, 5.3(3) (5.5)', jednostka: BEZ, wynik: w.lambda, opis: 'Żebra są tylko na podporach.', wzor: S`\bar\lambda_w = \frac{h_w}{86{,}4 \cdot t_w \cdot \varepsilon}`, ...podstaw`\frac{${hw}}{${zSrodnikow(86.4, '5.3(3)')} \cdot ${tw} \cdot ${znaczaco(epsilon, 4)}}` });
  const chi = krok({ symbol: S`\chi_w`, nazwa: 'Współczynnik wyboczenia środnika', punkt: 'EN 1993-1-5, 5.3(1), tabl. 5.1', jednostka: BEZ, wynik: w.chi, opis: 'Tyle zostaje z nośności środnika na ścinanie.', wzor: S`\chi_w = \frac{0{,}83}{\bar\lambda_w} \le \eta`, ...podstaw`\min\left(${zSrodnikow(ETA_SCINANIA, '5.1(2)')}; \frac{${zSrodnikow(0.83, 'tabl. 5.1')}}{${znaczaco(lambda, 4)}}\right)` });
  const VbRd = krok({ symbol: 'V_{bw,Rd}', nazwa: 'Nośność smukłego środnika', punkt: 'EN 1993-1-5, 5.2(1) (5.2)', jednostka: 'kN', wynik: w.VbRdN / KN, opis: 'Siła, przy której środnik się fałduje.', wzor: S`V_{bw,Rd} = ${w.ile > 1 ? S`2 \cdot ` : ''}\frac{\chi_w \cdot f_y \cdot h_w \cdot t_w}{\sqrt{3} \cdot \gamma_{M1}}`, ...podstaw`${w.ile > 1 ? czlon`2 \cdot ` : czlon``}\frac{${znaczaco(chi, 4)} \cdot ${wpisz(fy, 0)} \cdot ${hw} \cdot ${tw}}{\sqrt{3} \cdot ${gammaM1()}} \cdot 10^{-3}` });
  const [V, M] = [Liczba.zRachunku('Siła poprzeczna', Math.abs(q.sily.Vz) / KN, 'kN', zSilZestawu(o, q.zestaw, ['Vz'])), Liczba.zRachunku('Moment', Math.abs(q.sily.My) / KNM, 'kNm', zSilZestawu(o, q.zestaw, ['My']))];
  const [Mpl, Mf] = [(o.pret.przekroj.WplY * o.wynik.fy) / KNM, (w.samePasy * o.wynik.fy) / KNM];
  const eta3 = krok({ symbol: S`\bar\eta_3`, nazwa: 'Udział ścinania', punkt: 'EN 1993-1-5, 5.5(1) (5.10)', jednostka: BEZ, wynik: V.wartosc / VbRd.wartosc, opis: gdzie(o, q), wzor: S`\bar\eta_3 = \frac{V_{Ed}}{V_{bw,Rd}}`, ...podstaw`\frac{${znaczaco(V, 3)}}{${znaczaco(VbRd, 3)}}` });
  const eta1 = krok({ symbol: S`\bar\eta_1`, nazwa: 'Udział zginania', punkt: 'EN 1993-1-5, 7.1(1)', jednostka: BEZ, wynik: M.wartosc / Mpl, opis: 'W tym samym miejscu pręta.', wzor: S`\bar\eta_1 = \frac{M_{Ed}}{M_{pl,Rd}}`, ...podstaw`\frac{${znaczaco(M, 3)}}{${wpisz(p.WplY, 0)} \cdot ${wpisz(fy, 0)} \cdot 10^{-6}}` });
  const pasy = Liczba.zRachunku('Udział samych pasów', Mf / Mpl, BEZ, [...zrodla.bf, ...zrodla.tf, p.h, p.WplY]);
  const zajete = eta3.wartosc > 0.5 && M.wartosc > Mf;

  krok({
    symbol: S`\eta`, nazwa: 'Smukły środnik', punkt: 'EN 1993-1-5, 7.1(1) (7.1)', jednostka: BEZ, wynik: q.wytezenie, opis: zajete ? 'Środnik niesie naraz sporą siłę i część momentu, więc udziały się sumują.' : 'Moment niosą same pasy albo siła jest mała, więc wystarczy każdy warunek osobno.',
    wzor: zajete ? S`\bar\eta_1 + \left(1 - \frac{M_{f,Rd}}{M_{pl,Rd}}\right)\left(2\bar\eta_3 - 1\right)^2 \le 1` : S`\max(\bar\eta_1; \bar\eta_3) \le 1`,
    ...(zajete ? podstaw`\max\left(${znaczaco(eta3, 4)}; ${znaczaco(eta1, 4)} + (1 - ${znaczaco(pasy, 4)}) \cdot (2 \cdot ${znaczaco(eta3, 4)} - 1)^{2}\right)` : podstaw`${najwieksza({ wartosc: eta1.wartosc, zapis: znaczaco(eta1, 4) }, { wartosc: eta3.wartosc, zapis: znaczaco(eta3, 4) })}`),
  });
}

function krokiUgiecia({ dane: { dlugoscM }, ugiecie }: OpisywanyPret, { mm, graniczneMm, xM, mianownik }: UgieciePreta, { krok }: Slad): void {
  const policzone = Liczba.zRachunku('Największe ugięcie', mm, 'mm', [ugiecie.mm]);
  const dlugosc = Liczba.zRachunku('Długość do ugięcia', (graniczneMm * mianownik) / 1000, 'm', [dlugoscM]);

  krok({ symbol: 'w', nazwa: 'Ugięcie', punkt: 'EC0, 6.5.3 (6.14b)', jednostka: 'mm', wynik: mm, opis: `Największe, ${plKrotko(xM)} m od początku, z analizy całego układu, od obciążeń bez współczynników bezpieczeństwa.`, wzor: S`w = \max |w(x)|`, ...podstaw`${znaczaco(policzone, 3)}` });
  krok({ symbol: 'w_{max}', nazwa: 'Ugięcie dopuszczalne', punkt: 'NA.22', jednostka: 'mm', wynik: graniczneMm, opis: `Załącznik krajowy: L/${mianownik}. Dla wspornika L to dwa wysięgi.`, wzor: S`w_{max} = \frac{L}{${String(mianownik)}}`, ...podstaw`\frac{${znaczaco(dlugosc, 3)} \cdot 10^3}{${wpisz(Liczba.zNormy(mianownik, { norma: 'EC3-1-1:2006', punkt: 'NA.22' }, ugiecie.mianownik), 0)}}` });
}

function grupa(id: GrupaKrokow['id'], nazwa: string, pisz: (slad: Slad) => void): GrupaKrokow[] {
  const slad = nowySlad();
  pisz(slad);

  return slad.kroki.length > 0 ? [{ id, nazwa, kroki: slad.kroki }] : [];
}

export function krokiPreta(pret: PretStalowy, wynik: WynikPreta, ugiecie: UgieciePreta, sprawdzone: readonly { id: IdSprawdzeniaStali }[]): GrupaKrokow[] {
  const o: OpisywanyPret = { pret, wynik, dane: Liczba.dane(pret), ugiecie: Liczba.dane(ugiecie) };
  const przekroj = nowySlad();
  const material = krokiMaterialu({ gatunek: pret.gatunek, wybor: Wybor.zPola(o.dane, 'gatunek'), najgrubszaMm: najgrubszaScianka(pret.przekroj), fy: wynik.fy, epsilon: wynik.statecznosc.klasa.epsilon }, przekroj);
  krokiKlasy(o, wynik.statecznosc.klasa, przekroj);
  const jest = new Set(sprawdzone.map((s) => s.id));

  const DZIALY: readonly { id: IdSprawdzeniaStali; nazwa: string; pisz: (slad: Slad) => void }[] = [
    { id: 'stal-sila', nazwa: 'Siła podłużna', pisz: (s) => krokiSily(o, material, s) },
    { id: 'stal-zginanie', nazwa: 'Zginanie', pisz: (s) => krokiZginania(o, 'y', material, s) },
    { id: 'stal-zginanie-bok', nazwa: 'Zginanie w bok', pisz: (s) => krokiZginania(o, 'z', material, s) },
    { id: 'stal-scinanie', nazwa: 'Ścinanie', pisz: (s) => krokiScinania(o, 'z', material, s) },
    { id: 'stal-scinanie-bok', nazwa: 'Ścinanie w bok', pisz: (s) => krokiScinania(o, 'y', material, s) },
    { id: 'stal-skrecanie', nazwa: 'Skręcanie', pisz: (s) => krokiSkrecania(o, material, s) },
    { id: 'stal-przekroj', nazwa: 'Wszystkie siły w przekroju', pisz: (s) => krokiRazem(o, material, s) },
    { id: 'stal-wyboczenie', nazwa: 'Wyboczenie', pisz: (s) => krokiWyboczenia(o, material, s) },
    { id: 'stal-zwichrzenie', nazwa: 'Zwichrzenie', pisz: (s) => krokiZwichrzenia(o, material, s) },
    { id: 'stal-interakcja', nazwa: 'Wyboczenie i zwichrzenie razem', pisz: (s) => krokiInterakcji(o, material, s) },
    { id: 'stal-srodnik', nazwa: 'Smukłość środnika', pisz: (s) => krokiSrodnika(o, material, s) },
    { id: 'stal-docisk', nazwa: wynik.docisk?.nadPodpora === false ? 'Środnik pod siłą skupioną' : 'Środnik nad podporą', pisz: (s) => { if (wynik.docisk) krokiDocisku(o, wynik.docisk, material, s); } },
    { id: 'stal-ugiecie', nazwa: 'Ugięcie', pisz: (s) => krokiUgiecia(o, ugiecie, s) },
    { id: 'stal-drgania', nazwa: 'Drgania stropu', pisz: (s) => { if (ugiecie.drgania && o.ugiecie.drgania) krokiDrgan(Liczba.zRachunku('Ugięcie prawie stałe', ugiecie.drgania.prawieStaleMm, 'mm', [o.ugiecie.drgania.prawieStaleMm]), ugiecie.drgania, pret.dlugoscM, s); } },
  ];

  return [
    { id: 'przekroj', nazwa: 'Klasa przekroju', kroki: przekroj.kroki }, ...DZIALY.flatMap(({ id, nazwa, pisz }) => (jest.has(id) ? grupa(id, nazwa, pisz) : [])),
    ...(jest.has('stal-interakcja') && wynik.statecznosc.metodaPierwsza ? grupa('interakcja-porownanie', 'Dla porównania: metoda 1 z załącznika A', (s) => krokiPorownania(o, material, s)) : []),
  ];
}


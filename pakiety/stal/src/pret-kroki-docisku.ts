import { czlon, Liczba, plKrotko, podstaw, wpisz } from '@strzemie/silnik/wspolne';
import type { DociskPreta } from './docisk.ts';
import { BEZ_SPRAWDZANIA_MM, czestotliwoscHz, DLUZSZE_NIZ_M, NAJMNIEJ_HZ, trzebaSprawdzic, type DrganiaStropu } from './drgania.ts';
import { E_MPA } from './gatunki.ts';
import { zrodlaSrodnika } from './pret-kroki-ksztaltu.ts';
import type { Material } from './pret-kroki-przekroju.ts';
import { gammaM1, modulE, najmniejsza, zEC3, znaczaco, zSilZestawu, zSrodnikow, type DaneSil, type OpisywanyPret, type Slad } from './pret-slad.ts';
import { KN } from './sily-preta.ts';

const S = String.raw;

const BEZ = '';

const RAZEM = 1.4;

export interface DaneDocisku {
  readonly dane: DaneSil & Pick<OpisywanyPret['dane'], 'przekroj' | 'oparcie'>;
}

function szerokoscOparcia({ dane }: DaneDocisku, { srodnik: s, zestaw, xM, nadPodpora }: DociskPreta): Liczba {
  if (s.docisk === s.hw) return Liczba.zRachunku('Szerokość docisku, najwyżej wysokość środnika', s.docisk, 'mm', zrodlaSrodnika(dane.przekroj).hw);
  const wlasna = nadPodpora ? dane.zestawy[zestaw]?.podpory?.find((p) => p.xM.wartosc === xM)?.szerokoscMm : undefined;
  const wspolna = dane.oparcie === undefined || dane.oparcie === 'zebra' ? undefined : dane.oparcie.szerokoscMm;

  return wlasna ?? wspolna ?? Liczba.przyjeta('Szerokość, na której siła naciska na pas. Nikt jej nie podał, więc program bierze 100 mm.', s.docisk, 'mm');
}

export function krokiDocisku(o: DaneDocisku, d: DociskPreta, { fy }: Material, { krok }: Slad): void {
  const { srodnik: s, nosnosc: w } = d;
  const zrodla = zrodlaSrodnika(o.dane.przekroj);
  const [hw, tw, bf, tf] = [Liczba.zRachunku('Wysokość środnika', s.hw, 'mm', zrodla.hw), Liczba.zRachunku('Grubość środnika', s.tw, 'mm', zrodla.tw), Liczba.zRachunku('Szerokość pasa', s.bf, 'mm', zrodla.bf), Liczba.zRachunku('Grubość pasa', s.tf, 'mm', zrodla.tf)];
  const ss = szerokoscOparcia(o, d);
  const przyKoncu = s.miejsce !== 'przeslo';
  const jeden = { wartosc: 1, zapis: zSrodnikow(1, '6.4(1)') };

  krok({
    symbol: 'F_{Ed}', nazwa: d.nadPodpora ? 'Nacisk podpory' : 'Siła skupiona', punkt: '', jednostka: 'kN', wynik: d.silaN / KN, opis: `Miejsce: ${plKrotko(d.xM)} m od początku. Siła naciska na pas na szerokości ${plKrotko(s.docisk, 0)} mm.`, wzor: 'F_{Ed}',
    ...podstaw`${znaczaco(Liczba.zRachunku('Siła', d.silaN / KN, 'kN', zSilZestawu(o, d.zestaw, ['Vz'])), 2)}`,
  });

  const kF = krok({
    symbol: 'k_F', nazwa: 'Współczynnik podparcia', punkt: 'EN 1993-1-5, 6.4(2)', jednostka: BEZ, wynik: w.kF, opis: przyKoncu ? 'Na końcu belki bez żebra środnik wybrzusza się łatwiej niż w przęśle.' : 'Siła jest w przęśle, a żeber w pobliżu nie ma.',
    ...(przyKoncu ? { wzor: S`k_F = 2 + 6 \frac{s_s + c}{h_w} \le 6`, ...podstaw`${najmniejsza({ wartosc: 2 + (6 * s.docisk) / s.hw, zapis: czlon`2 + ${zSrodnikow(6, '6.4(2)')} \cdot \frac{${wpisz(ss)}}{${wpisz(hw)}}` }, { wartosc: 6, zapis: zSrodnikow(6, '6.4(2)') })}` } : { wzor: S`k_F = 6 + 2 \left(\frac{h_w}{a}\right)^2 \approx 6`, ...podstaw`${zSrodnikow(6, '6.4(2)')}` }),
  });

  const Fcr = krok({ symbol: 'F_{cr}', nazwa: 'Siła krytyczna środnika', punkt: 'EN 1993-1-5, 6.4(1) (6.5)', jednostka: 'kN', wynik: w.Fcr / KN, opis: 'Przy tej sile idealnie płaski środnik zaczyna się wybrzuszać.', wzor: S`F_{cr} = 0{,}9 \cdot k_F \cdot E \cdot \frac{t_w^3}{h_w}`, ...podstaw`${zSrodnikow(0.9, '6.4(1)')} \cdot ${znaczaco(kF, 3)} \cdot ${modulE()} \cdot \frac{${wpisz(tw)}^{3}}{${wpisz(hw)}} \cdot 10^{-3}` });
  const m1 = krok({ symbol: 'm_1', nazwa: 'Wpływ sztywnego pasa', punkt: 'EN 1993-1-5, 6.5(1) (6.8)', jednostka: BEZ, wynik: w.m1, opis: 'Szeroki pas rozprowadza siłę na dłuższy kawałek środnika.', wzor: S`m_1 = \frac{f_{yf} \cdot b_f}{f_{yw} \cdot t_w}`, ...podstaw`\frac{${wpisz(bf)}}{${wpisz(tw)}}` });
  const m2 = krok({ symbol: 'm_2', nazwa: 'Wpływ smukłego środnika', punkt: 'EN 1993-1-5, 6.5(1) (6.9)', jednostka: BEZ, wynik: w.m2, opis: w.m2 === 0 ? 'Środnik jest krępy, smukłość nie przekracza 0,5.' : 'Smukłość przekracza 0,5, więc liczy się też ta część.', ...(w.m2 === 0 ? { wzor: 'm_2 = 0', ...podstaw`${zSrodnikow(0, '6.5(1)')}` } : { wzor: S`m_2 = 0{,}02 \left(\frac{h_w}{t_f}\right)^2`, ...podstaw`${zSrodnikow(0.02, '6.5(1)')} \cdot \left(\frac{${wpisz(hw)}}{${wpisz(tf)}}\right)^{2}` }) });
  const pierwiastek = Math.sqrt(w.m1 + w.m2);
  const wPrzesle = czlon`${wpisz(ss)} + 2 \cdot ${wpisz(tf)} \cdot (1 + \sqrt{${znaczaco(m1, 3)} + ${znaczaco(m2, 3)}})`;

  const naKoncu = (): ReturnType<typeof podstaw> => {
    const le = krok({ symbol: S`\ell_e`, nazwa: 'Długość docisku na końcu', punkt: 'EN 1993-1-5, 6.5(3) (6.13)', jednostka: 'mm', wynik: w.le ?? 0, opis: 'Nie dłużej niż samo oparcie.', wzor: S`\ell_e = \frac{k_F E t_w^2}{2 f_{yw} h_w} \le s_s + c`, ...podstaw`${najmniejsza({ wartosc: s.docisk, zapis: wpisz(ss) }, { wartosc: (w.kF * E_MPA * s.tw ** 2) / (2 * s.fy * s.hw), zapis: czlon`\frac{${znaczaco(kF, 3)} \cdot ${modulE()} \cdot ${wpisz(tw)}^2}{2 \cdot ${wpisz(fy, 0)} \cdot ${wpisz(hw)}}` })}` });
    const odKonca = le.wartosc;

    return podstaw`${najmniejsza(
      { wartosc: s.docisk + 2 * s.tf * (1 + pierwiastek), zapis: wPrzesle },
      { wartosc: odKonca + s.tf * Math.sqrt(w.m1 / 2 + (odKonca / s.tf) ** 2 + w.m2), zapis: czlon`${znaczaco(le, 2)} + ${wpisz(tf)} \cdot \sqrt{\frac{${znaczaco(m1, 3)}}{2} + \left(\frac{${znaczaco(le, 2)}}{${wpisz(tf)}}\right)^{2} + ${znaczaco(m2, 3)}}` },
      { wartosc: odKonca + s.tf * pierwiastek, zapis: czlon`${znaczaco(le, 2)} + ${wpisz(tf)} \cdot \sqrt{${znaczaco(m1, 3)} + ${znaczaco(m2, 3)}}` },
    )}`;
  };

  const zapisLy = przyKoncu ? { wzor: S`\ell_y = \min\left(s_s + 2 t_f (1 + \sqrt{m_1 + m_2}); \ell_e + t_f \sqrt{\tfrac{m_1}{2} + \left(\tfrac{\ell_e}{t_f}\right)^2 + m_2}; \ell_e + t_f \sqrt{m_1 + m_2}\right)`, ...naKoncu() } : { wzor: S`\ell_y = s_s + 2 t_f \left(1 + \sqrt{m_1 + m_2}\right)`, ...podstaw`${wPrzesle}` };
  const ly = krok({ symbol: S`\ell_y`, nazwa: 'Obciążona długość środnika', punkt: przyKoncu ? 'EN 1993-1-5, 6.5(3) (6.11), (6.12)' : 'EN 1993-1-5, 6.5(2) (6.10)', jednostka: 'mm', wynik: w.ly, opis: 'Na takim odcinku środnik zdąży popłynąć.', ...zapisLy });
  const lambda = krok({ symbol: S`\bar\lambda_F`, nazwa: 'Smukłość pod siłą', punkt: 'EN 1993-1-5, 6.4(1) (6.4)', jednostka: BEZ, wynik: w.lambda, opis: 'Porównuje popłynięcie środnika z jego wybrzuszeniem.', wzor: S`\bar\lambda_F = \sqrt{\frac{\ell_y t_w f_{yw}}{F_{cr}}}`, ...podstaw`\sqrt{\frac{${znaczaco(ly, 2)} \cdot ${wpisz(tw)} \cdot ${wpisz(fy, 0)}}{${znaczaco(Fcr, 2)} \cdot 10^3}}` });
  const chi = krok({ symbol: S`\chi_F`, nazwa: 'Współczynnik wyboczenia środnika', punkt: 'EN 1993-1-5, 6.4(1) (6.3)', jednostka: BEZ, wynik: w.chi, opis: 'Tyle zostaje z nośności środnika na zgniatanie.', wzor: S`\chi_F = \frac{0{,}5}{\bar\lambda_F} \le 1`, ...podstaw`${najmniejsza({ wartosc: 0.5 / w.lambda, zapis: czlon`\frac{${zSrodnikow(0.5, '6.4(1)')}}{${znaczaco(lambda, 4)}}` }, jeden)}` });
  const FRd = krok({ symbol: 'F_{Rd}', nazwa: 'Nośność środnika pod siłą', punkt: 'EN 1993-1-5, 6.2(1) (6.1)', jednostka: 'kN', wynik: d.FRdN / KN, opis: d.srodnikow > 1 ? 'Rura ma dwie ścianki, więc nośność liczy się dwa razy.' : 'Siła, którą środnik przeniesie bez żebra.', wzor: S`F_{Rd} = ${d.srodnikow > 1 ? S`2 \cdot ` : ''}\frac{f_{yw} \cdot \chi_F \ell_y \cdot t_w}{\gamma_{M1}}`, ...podstaw`${d.srodnikow > 1 ? czlon`2 \cdot ` : czlon``}\frac{${wpisz(fy, 0)} \cdot ${znaczaco(chi, 4)} \cdot ${znaczaco(ly, 2)} \cdot ${wpisz(tw)}}{${gammaM1()}} \cdot 10^{-3}` });

  if (d.wytezenie === d.eta2) return;
  const eta1 = Liczba.zRachunku('Udział momentu w tym miejscu', d.eta1, BEZ, [o.dane.przekroj.WelY, ...zSilZestawu(o, d.zestaw, ['My'])]);
  krok({ symbol: S`\eta`, nazwa: 'Nacisk razem ze zginaniem', punkt: 'EN 1993-1-5, 7.2(1) (7.2)', jednostka: BEZ, wynik: d.wytezenie, opis: 'W tym samym miejscu działa też moment, więc udziały się dodają.', wzor: S`\eta = \frac{\eta_2 + 0{,}8 \eta_1}{1{,}4} \le 1`, ...podstaw`\frac{\frac{${znaczaco(Liczba.zRachunku('Siła', d.silaN / KN, 'kN', zSilZestawu(o, d.zestaw, ['Vz'])), 3)}}{${znaczaco(FRd, 3)}} + ${zSrodnikow(0.8, '7.2(1)')} \cdot ${znaczaco(eta1, 4)}}{${zSrodnikow(RAZEM, '7.2(1)')}}` });
}

const SKAD_GRANICA = 'Treść NA.24 znamy z opracowań o załączniku krajowym, nie z samego wydania PKN.';

export function krokiDrgan(prawieStale: Liczba, drgania: DrganiaStropu, dlugoscM: number, { krok }: Slad): void {
  const sprawdzamy = trzebaSprawdzic(drgania, dlugoscM);
  const w = krok({ symbol: 'w_{qp}', nazwa: 'Ugięcie od obciążeń, które leżą prawie zawsze', punkt: 'EC0, 6.5.3 (6.16b)', jednostka: 'mm', wynik: drgania.prawieStaleMm, opis: 'Ciężar stały i ta część użytkowego, która zostaje na stropie na co dzień. To ona drży razem z belką.', wzor: 'w_{qp}', ...podstaw`${znaczaco(prawieStale, 2)}` });

  krok({
    symbol: 'f_1', nazwa: 'Częstotliwość drgań własnych', punkt: 'NA.24', jednostka: 'Hz', wynik: czestotliwoscHz(drgania.prawieStaleMm), opis: sprawdzamy ? `Tyle razy na sekundę drga trącona belka. Kroki budzą drgania poniżej ${NAJMNIEJ_HZ} Hz.` : `Tyle razy na sekundę drga trącona belka. Dla tego stropu norma nie stawia granicy. ${SKAD_GRANICA}`,
    wzor: S`f_1 = \frac{\pi}{2} \sqrt{\frac{5 g}{384 w_{qp}}}`, ...podstaw`\frac{\pi}{2} \cdot \sqrt{\frac{5 \cdot ${wpisz(Liczba.przyjeta('Przyspieszenie ziemskie', 9810, 'mm/s²'), 0)}}{384 \cdot ${znaczaco(w, 2)}}}`,
  });

  if (sprawdzamy) krok({ symbol: 'f_{min}', nazwa: 'Najmniejsza dopuszczalna częstotliwość', punkt: 'NA.24', jednostka: 'Hz', wynik: NAJMNIEJ_HZ, opis: `Pomieszczenie publiczne dłuższe niż ${DLUZSZE_NIZ_M} m, a ugięcie przekracza ${BEZ_SPRAWDZANIA_MM} mm. ${SKAD_GRANICA}`, wzor: S`f_{min} = 5\,\text{Hz}`, ...podstaw`${zEC3(NAJMNIEJ_HZ, 'NA.24')}` });
}

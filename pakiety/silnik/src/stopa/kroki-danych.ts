import { tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

import { wymiarySlupa, wysokosc, type DaneStopy } from './dane.ts';
import { CIEZAR_WODY, numerWarstwyPod, type Podloze } from './podloze.ts';
import { GRUNTY, type WarstwaGruntu } from './profil.ts';
import { nazwaStanu, zTablic, Z_TABLIC, type ParametryZTablic } from './z-tablic.ts';

const NAJPLYCEJ = 0.5;

export const NAJCIENSZA_PODSTAWA = 1 / 7;

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

function krokiParametrow({ spoisty, stan, odczytane }: { spoisty: boolean; stan: number; odczytane: ParametryZTablic }): Krok[] {
  const { w, ro, ros, wPodWoda, roPodWoda, ciezar, ciezarPodWoda, fi, c, M0, M, beta } = odczytane;
  const cecha = `I_${spoisty ? 'L' : 'D'} = ${t(stan)}`;
  const szkielet = roPodWoda / (1 + wPodWoda / 100);

  return [
    krok(String.raw`\gamma`, 'Ciężar gruntu', `Z tablicy: gęstość ${t(ro)} t/m³ przy wilgotności ${t(w)}%.`.replaceAll('{,}', ','), ciezar, 'kN/m³', String.raw`\gamma = \rho \cdot g`, String.raw`${t(ro)} \cdot ${t(CIEZAR_WODY)}`, Z_TABLIC.punktGestosci),
    krok('n', 'Porowatość', 'Ile miejsca między ziarnami. Pod wodą wypełnia je woda.', 1 - szkielet / ros, '', String.raw`n = 1 - \frac{\rho}{(1 + w_n) \cdot \rho_s}`, String.raw`1 - \frac{${t(roPodWoda)}}{(1 + ${t(wPodWoda / 100)}) \cdot ${t(ros)}}`, Z_TABLIC.punktGestosci),
    krok(String.raw`\gamma'`, 'Ciężar gruntu pod wodą', 'Szkielet gruntu bez wody, którą wypiera.', ciezarPodWoda, 'kN/m³', String.raw`\gamma' = (1 - n) \cdot (\rho_s - \rho_w) \cdot g`, String.raw`${tex(szkielet / ros, 3)} \cdot (${t(ros)} - 1) \cdot ${t(CIEZAR_WODY)}`, Z_TABLIC.punktGestosci),
    krok(String.raw`\varphi`, 'Kąt tarcia', 'Odczytany z wykresu.', fi, '°', String.raw`\varphi = f(I_${spoisty ? 'L' : 'D'})`, cecha, Z_TABLIC.punktKata),
    ...(spoisty ? [krok('c', 'Spójność', 'Odczytana z wykresu.', c, 'kPa', 'c = f(I_L)', cecha, Z_TABLIC.punktSpojnosci)] : []),
    krok('M_0', 'Moduł pierwotny', 'Odczytany z wykresu.', M0, 'MPa', `M_0 = f(I_${spoisty ? 'L' : 'D'})`, cecha, Z_TABLIC.punktModulu),
    krok('M', 'Moduł wtórny', 'Grunt, który był już ściśnięty, ugina się mniej.', M, 'MPa', String.raw`M = \frac{M_0}{\beta}`, String.raw`\frac{${t(M0)}}{${t(beta)}}`, Z_TABLIC.punktWtornego),
  ];
}

function opisWarstwy(warstwa: WarstwaGruntu, stan: number): string {
  const { nazwa, spoisty } = GRUNTY[warstwa.rodzaj];

  return `${nazwa} od ${t(warstwa.strop)} m, ${nazwaStanu(warstwa)}, ${spoisty ? 'IL' : 'ID'} = ${t(stan)}`.replaceAll('{,}', ',');
}

export interface CzescRachunku {
  nazwa: string;
  kroki: Krok[];
}

export function parametryWarstw({ grunt }: Pick<DaneStopy, 'grunt'>): CzescRachunku[] {
  if (grunt.rodzaj !== 'profil') return [];

  return grunt.warstwy.flatMap((warstwa) => {
    const odczytane = zTablic(warstwa);

    return odczytane === null || warstwa.stan === undefined ? [] : [{ nazwa: opisWarstwy(warstwa, warstwa.stan), kroki: krokiParametrow({ spoisty: GRUNTY[warstwa.rodzaj].spoisty, stan: warstwa.stan, odczytane }) }];
  });
}

export function krokiGlebokosci({ stopa: { glebokosc: D, przemarzanie }, grunt }: Pick<DaneStopy, 'stopa' | 'grunt'>): Krok[] {
  const strefa = przemarzanie?.glebokosc;
  const woda = grunt.rodzaj === 'opor' ? undefined : grunt.woda;

  return [
    krok(
      'D', 'Głębokość posadowienia', strefa === undefined ? 'Co najmniej 0,5 m. Miejscowości nie podano, więc przemarzanie nie wchodzi do warunku.' : 'Co najmniej 0,5 m i nie płycej, niż przemarza grunt, który lód podnosi.', D, 'm',
      strefa === undefined ? String.raw`D \ge 0{,}5` : String.raw`D \ge \max(0{,}5; h_z)`, strefa === undefined ? String.raw`${t(D)} \ge ${t(NAJPLYCEJ)}` : String.raw`${t(D)} \ge \max(${t(NAJPLYCEJ)}; ${t(strefa)})`, 'EC7, 6.4(2), PN-81/B-03020, 2.2.2',
    ),
    ...(woda === undefined ? [] : [krok('a_w', 'Od spodu do wody', woda >= D ? 'Wykop zostaje suchy.' : 'Woda stoi powyżej spodu, więc wykop trzeba odwodnić.', woda - D, 'm', 'a_w = z_w - D', `${t(woda)} - ${t(D)}`, 'PN-81/B-03020, 2.2.1')]),
  ];
}

export function krokiSztywnosci({ stopa, grunt, beton }: Pick<DaneStopy, 'stopa' | 'grunt' | 'beton'>, podloze: Podloze | null): Krok[] {
  const h = wysokosc(stopa);
  const [podstawa] = stopa.stopnie;
  const slup = wymiarySlupa(stopa.slup);
  const kierunki = stopa.rodzaj === 'lawa' ? (['B'] as const) : (['L', 'B'] as const);
  const bok = Math.max(...kierunki.map((q) => podstawa![q]));
  const wysieg = Math.max(...kierunki.map((q) => podstawa![q] / 2 + Math.abs(stopa.przesuniecie[q]) - slup[q] / 2));
  const warstwa = podloze !== null && grunt.rodzaj === 'profil' ? grunt.warstwy[numerWarstwyPod(podloze, stopa.glebokosc)] : undefined;
  const odczytane = warstwa === undefined ? null : zTablic(warstwa);
  const E0 = odczytane === null ? null : odczytane.delta * odczytane.M0;

  return [
    krok(String.raw`\frac{h}{s}`, 'Wysokość do wysięgu', 'Na zajęciach pierwszą wysokość bierze się jako 0,8 do 0,9 wysięgu, od 0,4 do 1,0 m. Ostatecznie decyduje przebicie i ścinanie.', h / wysieg, '', String.raw`\frac{h}{s}`, String.raw`\frac{${t(h)}}{${tex(wysieg, 3)}}`, 'zasada z zajęć'),
    krok(String.raw`\frac{h}{B}`, 'Sztywność podstawy', h / bok >= NAJCIENSZA_PODSTAWA ? 'Stopa jest dość gruba, żeby nacisk zmieniał się liniowo.' : 'Stopa jest cienka. Ugnie się i nacisk nie będzie liniowy.', h / bok, '', String.raw`\frac{h}{B} \ge \frac{1}{7}`, String.raw`\frac{${t(h)}}{${t(bok)}}`, 'zasada z zajęć'),
    ...(E0 === null ? [] : [krok('K', 'Sztywność stopy i gruntu', 'Poniżej 1 stopa jest sztywna w porównaniu z gruntem.', ((10 * E0) / beton.Ecm) * (bok / h) ** 3, '', String.raw`K = \frac{10 \cdot E_0}{E_{cm}} \cdot \left(\frac{B}{h}\right)^3,\quad E_0 = \delta \cdot M_0`, String.raw`\frac{10 \cdot ${tex(E0, 1)}}{${t(beton.Ecm)}} \cdot (\frac{${t(bok)}}{${t(h)}})^3`, 'zasada z zajęć')]),
  ];
}

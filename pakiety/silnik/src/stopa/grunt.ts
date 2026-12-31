/**
 * Nośność gruntu i przesuw. Eurokod 7, załącznik D, podejście obliczeniowe 2*: opór liczy się z sił i parametrów charakterystycznych,
 * a dzieli przez γ_R dopiero na końcu i porównuje z siłą obliczeniową.
 */
import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import type { DaneStopy, Grunt, WKierunkach } from './dane.ts';
import type { KombinacjaStopy, WypadkowaPodstawy } from './obciazenia.ts';
import { poleEfektywne, type PoleEfektywne } from './odpor.ts';
import { cisnienieWody, czesciNadkladu, naprezenieCalkowite, naprezenieEfektywne, numerWarstwyPod, podlozeStopy, type Podloze, type WarstwaPodloza } from './podloze.ts';
import { momentyPola } from './pole.ts';

export type Warunki = 'zOdplywem' | 'bezOdplywu';

const stopnie = (v: number): number => (v * Math.PI) / 180;

export const staleZObuStron = ({ naziom = 0, naziomZObuStron = false }: DaneStopy['stopa']): number => (naziomZObuStron ? naziom : 0);

/** Naprężenie w gruncie obok stopy na poziomie spodu i ciężar gruntu pod nią, kPa i kN/m³. `efektywne` = po odjęciu wody. */
export function gruntObok({ stopa }: Pick<DaneStopy, 'stopa'>, podloze: Podloze): { q: number; qEf: number; gammaEf: number; klin: number } {
  const { glebokosc: D, stopnie: [podstawa] } = stopa;
  const posadzka = staleZObuStron(stopa);
  const klin = stopa.rodzaj === 'lawa' ? podstawa!.B : Math.min(podstawa!.L, podstawa!.B);
  const naSpodzie = naprezenieEfektywne(podloze, D);

  return {
    q: naprezenieCalkowite(podloze, D) + posadzka, qEf: Math.max(0, naSpodzie) + posadzka, klin,
    gammaEf: Math.max(0, (naprezenieEfektywne(podloze, D + klin) - naSpodzie) / klin),
  };
}

export interface NosnoscGruntu {
  warunki: Warunki;
  pole: PoleEfektywne;
  /** Krótszy i dłuższy bok pola efektywnego, B′ ≤ L′ we wzorach normy. */
  Bp: number;
  Lp: number;
  /** Opór charakterystyczny i obliczeniowy, kN. */
  Rk: number;
  Rd: number;
  Vd: number;
  wytezenie: number;
}

export const wypadkowa = (k: KombinacjaStopy, ktore: 'charakterystyczne' | 'obliczeniowe', warunki: Warunki): WypadkowaPodstawy =>
  k[ktore][warunki === 'zOdplywem' ? 'efektywne' : 'calkowite'];

/** Nośność na wypieranie w jednej kombinacji. */
export function nosnoscGruntu(dane: DaneStopy, podloze: Podloze, k: KombinacjaStopy, warunki: Warunki, slad?: Krok[]): NosnoscGruntu {
  const { stopa } = dane;
  const wGruncie = { podloze, warstwa: podloze.warstwy[numerWarstwyPod(podloze, stopa.glebokosc)]! };
  const lawa = stopa.rodzaj === 'lawa';
  const { V, e, odpor } = wypadkowa(k, 'charakterystyczne', warunki);
  const pole = poleEfektywne(stopa.stopnie[0]!, e, lawa);
  const krotszy = lawa || pole.B <= pole.L ? 'B' : 'L';
  const [Bp, Lp] = krotszy === 'B' ? [pole.B, pole.L] : [pole.L, pole.B];
  // Ława jest bardzo długa, więc jej B′/L′ znika.
  const stosunek = lawa ? 0 : Lp > 0 ? Bp / Lp : 0;
  const H = k.charakterystyczne.H;
  slad?.push(
    ...(lawa ? [] : [krok("L'", 'Długość efektywna', 'Pole efektywne jest mniejsze od podstawy tak, żeby siła stała w jego środku.', pole.L, 'm', "L' = L - 2 \\cdot |e_L|",
      String.raw`${t(stopa.stopnie[0]!.L)} - 2 \cdot ${tex(Math.abs(e.L), 3)}`, '6.5.4, D.2')]),
    krok("B'", 'Szerokość efektywna', lawa ? 'Siła ma stać w środku szerokości efektywnej.' : 'Tak samo w drugim kierunku.', pole.B, 'm', "B' = B - 2 \\cdot |e_B|",
      String.raw`${t(stopa.stopnie[0]!.B)} - 2 \cdot ${tex(Math.abs(e.B), 3)}`, '6.5.4, D.2'),
    krok("A'", 'Pole efektywne', 'Na nim naprężenie przyjmuje się stałe.', pole.A, 'm²', "A' = L' \\cdot B'", String.raw`${tex(pole.L, 3)} \cdot ${tex(pole.B, 3)}`, '6.5.4, D.2'),
    ...(krotszy === 'L' ? [krok("B' \\leftrightarrow L'", 'Krótszy bok', "Po skróceniu krótszy jest bok L′. Wzory normy nazywają B′ zawsze krótszy bok, więc dalej B′ i L′ są zamienione.", Bp, 'm', "B' = \\min(L'; B')",
      String.raw`\min(${tex(pole.L, 3)}; ${tex(pole.B, 3)})`, 'D.2')] : []),
  );
  const r = pole.A > 0 && odpor
    ? (warunki === 'zOdplywem' ? zOdplywem(dane, wGruncie, k, { V, H, pole, Bp, stosunek, krotszy }, slad) : bezOdplywu(dane, wGruncie, { H, pole, stosunek }, slad)) : 0;
  const Rk = pole.A * r;
  const { gammaRv } = dane.wspolczynniki;
  const Rd = Rk / gammaRv;
  const Vd = wypadkowa(k, 'obliczeniowe', warunki).V;
  slad?.push(
    krok('R_k', 'Opór charakterystyczny gruntu', 'Opór na metr kwadratowy razy pole efektywne.', Rk, 'kN', "R_k = A' \\cdot r_k", String.raw`${tex(pole.A, 3)} \cdot ${tex(r, 1)}`, 'D.1'),
    krok('R_d', 'Opór obliczeniowy gruntu', `Dopiero tu wchodzi zapas bezpieczeństwa. W podejściu 2* siły i parametry gruntu są do tej pory charakterystyczne.`, Rd, 'kN', String.raw`R_d = \frac{R_k}{\gamma_{R;v}}`,
      String.raw`\frac{${tex(Rk, 1)}}{${t(gammaRv)}}`, 'NA.2.6, tabl. NA.2'),
    krok(String.raw`\frac{V_d}{R_d}`, 'Wykorzystanie gruntu', Vd <= Rd ? 'Siła obliczeniowa jest mniejsza od oporu. Warunek spełniony.' : 'Siła obliczeniowa jest większa od oporu. Powiększ stopę albo posadów ją głębiej.', (100 * Vd) / Rd, '%',
      String.raw`V_d \le R_d`, String.raw`\frac{${tex(Vd, 1)}}{${tex(Rd, 1)}}`, '6.5.2.1 (6.1)'),
  );
  return { warunki, pole, Bp, Lp, Rk, Rd, Vd, wytezenie: Rd > 0 ? Math.max(0, Vd) / Rd : Infinity };
}

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt: string): Krok =>
  ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

interface WGruncie {
  readonly podloze: Podloze;
  readonly warstwa: WarstwaPodloza;
}

function krokNadkladu(stopa: DaneStopy['stopa'], podloze: Podloze, wynik: number, efektywne: boolean): Krok {
  const { glebokosc: D } = stopa;
  const [czesci, posadzka, woda] = [czesciNadkladu(podloze, D), staleZObuStron(stopa), efektywne ? cisnienieWody(podloze, D) : 0];
  const [symbol, suma] = [efektywne ? "q'" : 'q', czesci.length > 1 ? String.raw`\sum \gamma_i \cdot h_i` : String.raw`\gamma \cdot D`];
  const dodatki = [...(posadzka > 0 ? [['+ p', `+ ${t(posadzka)}`]] : []), ...(woda > 0 ? [['- u', `- ${tex(woda, 2)}`]] : [])];
  const zapisz = (poczatek: string, i: 0 | 1): string => [poczatek, ...dodatki.map((d) => d[i])].join(' ');

  return krok(
    symbol, 'Nacisk gruntu obok stopy',
    efektywne ? 'Grunt leżący obok dociska i nie daje się wypchnąć. Im głębiej stopa, tym lepiej. Ciśnienie wody się odejmuje.' : 'Zaraz po obciążeniu woda nie zdąży odpłynąć, więc liczy się cały ciężar gruntu razem z wodą.',
    wynik, 'kPa', zapisz(`${symbol} = ${suma}`, 0), zapisz(czesci.map(({ ciezar, h }) => `${t(ciezar)} \\cdot ${t(h)}`).join(' + '), 1), efektywne ? 'D.2' : 'D.3',
  );
}

function krokCiezaruPodSpodem(D: number, klin: number, podloze: Podloze, wynik: number): Krok[] {
  const czesci = czesciNadkladu(podloze, D + klin).length - czesciNadkladu(podloze, D).length;
  const woda = cisnienieWody(podloze, D + klin);

  if (czesci < 2 && woda === 0) return [];

  return [krok(
    String.raw`\gamma'`, 'Ciężar gruntu pod stopą', 'Średni na głębokość równą szerokości, bo tak głęboko sięga wypierany klin. Grunt pod wodą waży mniej, bo woda go wypiera.', wynik, 'kN/m³',
    String.raw`\gamma' = \frac{\sigma'(D + B) - \sigma'(D)}{B}`, String.raw`\frac{${tex(naprezenieEfektywne(podloze, D + klin), 2)} - ${tex(naprezenieEfektywne(podloze, D), 2)}}{${t(klin)}}`, 'D.2',
  )];
}

interface WspolczynnikiNosnosci extends Readonly<Record<'Nq' | 'Nc' | 'Ng' | 'sq' | 'sc' | 'sg', number>> {}

function wspolczynnikiNosnosci(fi: number, stosunek: number): WspolczynnikiNosnosci {
  const tg = Math.tan(fi);
  const Nq = Math.exp(Math.PI * tg) * Math.tan(Math.PI / 4 + fi / 2) ** 2;
  const sq = 1 + stosunek * Math.sin(fi);

  return { Nq, Nc: (Nq - 1) / tg, Ng: 2 * (Nq - 1) * tg, sq, sc: (sq * Nq - 1) / (Nq - 1), sg: 1 - 0.3 * stosunek };
}

export function oporOsiowy({ fi, c, ciezar }: Pick<WarstwaPodloza, 'fi' | 'c' | 'ciezar'>, { L, B, D }: { readonly L: number | null; readonly B: number; readonly D: number }): number {
  const { Nq, Nc, Ng, sq, sc, sg } = wspolczynnikiNosnosci(stopnie(fi), L === null ? 0 : B / L);

  return c * Nc * sc + ciezar * D * Nq * sq + 0.5 * ciezar * B * Ng * sg;
}

/** D.4, opór na jednostkę pola, kPa. */
function zOdplywem(
  dane: DaneStopy, { podloze, warstwa: g }: WGruncie, k: KombinacjaStopy, { V, H, pole, Bp, stosunek, krotszy }: { V: number; H: number; pole: PoleEfektywne; Bp: number; stosunek: number; krotszy: 'L' | 'B' }, slad?: Krok[],
): number {
  const fi = stopnie(g.fi);
  const tg = Math.tan(fi);
  const { qEf, gammaEf, klin } = gruntObok(dane, podloze);
  const { Nq, Nc, Ng, sq, sc, sg } = wspolczynnikiNosnosci(fi, stosunek);
  // Kąt θ mierzy się od dłuższego boku L′.
  const { H: skladowe } = k.charakterystyczne.slup;
  const [HB, HL] = krotszy === 'B' ? [skladowe.B, skladowe.L] : [skladowe.L, skladowe.B];
  const mB = (2 + stosunek) / (1 + stosunek);
  const mL = stosunek > 0 ? (2 + 1 / stosunek) / (1 + 1 / stosunek) : 1;
  const m = H > 0 ? (mL * HL * HL + mB * HB * HB) / (H * H) : mB;
  const spojnosc = (pole.A * g.c) / tg;
  const baza = Math.max(0, 1 - H / (V + spojnosc));
  const iq = baza ** m;
  const ig = baza ** (m + 1);
  const ic = Math.max(0, iq - (1 - iq) / (Nc * tg));
  const [rc, rq, rg] = [g.c * Nc * sc * ic, qEf * Nq * sq * iq, 0.5 * gammaEf * Bp * Ng * sg * ig];
  slad?.push(
    krok('N_q', 'Współczynnik nośności od nadkładu', 'Zależy tylko od kąta tarcia w gruncie.', Nq, '', String.raw`N_q = e^{\pi \cdot \tan\varphi'} \cdot \tan^2\left(45° + \frac{\varphi'}{2}\right)`,
      String.raw`e^{\pi \cdot \tan ${t(g.fi)}°} \cdot \tan^2(45° + \frac{${t(g.fi)}°}{2})`, 'D.4'),
    krok('N_c', 'Współczynnik nośności od spójności', 'Spójność to sklejenie ziaren gruntu.', Nc, '', String.raw`N_c = (N_q - 1) \cdot \cot\varphi'`, String.raw`(${tex(Nq, 2)} - 1) \cdot \cot ${t(g.fi)}°`, 'D.4'),
    krok(String.raw`N_\gamma`, 'Współczynnik nośności od ciężaru gruntu', 'Dla szorstkiego spodu, czyli dla betonu na gruncie.', Ng, '', String.raw`N_\gamma = 2 \cdot (N_q - 1) \cdot \tan\varphi'`, String.raw`2 \cdot (${tex(Nq, 2)} - 1) \cdot \tan ${t(g.fi)}°`, 'D.4'),
    krok('s_q', 'Kształt podstawy, nadkład', 'Pod kwadratem grunt wypiera się we wszystkie strony, więc trzyma mocniej niż pod ławą.', sq, '', String.raw`s_q = 1 + \frac{B'}{L'} \cdot \sin\varphi'`, String.raw`1 + ${tex(stosunek, 3)} \cdot \sin ${t(g.fi)}°`, 'D.4'),
    krok('s_c', 'Kształt podstawy, spójność', 'Wynika z poprzedniego.', sc, '', String.raw`s_c = \frac{s_q \cdot N_q - 1}{N_q - 1}`, String.raw`\frac{${tex(sq, 3)} \cdot ${tex(Nq, 2)} - 1}{${tex(Nq, 2)} - 1}`, 'D.4'),
    krok(String.raw`s_\gamma`, 'Kształt podstawy, ciężar gruntu', 'Klin gruntu pod krótką stopą jest mniejszy.', sg, '', String.raw`s_\gamma = 1 - 0{,}3 \cdot \frac{B'}{L'}`, String.raw`1 - 0{,}3 \cdot ${tex(stosunek, 3)}`, 'D.4'),
  );
  if (H > 0) {
    slad?.push(
      krok('m', 'Wykładnik', 'Zależy od tego, wzdłuż którego boku działa siła pozioma. Między bokami zmienia się z kątem θ od dłuższego boku.', m, '',
        String.raw`m = m_L \cdot \cos^2\theta + m_B \cdot \sin^2\theta,\quad m_B = \frac{2 + B'/L'}{1 + B'/L'},\quad m_L = \frac{2 + L'/B'}{1 + L'/B'}`,
        String.raw`${tex(mL, 3)} \cdot ${tex((HL * HL) / (H * H), 3)} + ${tex(mB, 3)} \cdot ${tex((HB * HB) / (H * H), 3)}`, 'D.4'),
      krok('i_q', 'Nachylenie siły, nadkład', 'Siła pozioma ukosuje wypadkową i osłabia grunt.', iq, '', String.raw`i_q = \left(1 - \frac{H_k}{V_k + A' \cdot c' \cdot \cot\varphi'}\right)^m`,
        String.raw`(1 - \frac{${tex(H, 1)}}{${tex(V, 1)} + ${tex(spojnosc, 1)}})^{${tex(m, 3)}}`, 'D.4'),
      krok(String.raw`i_\gamma`, 'Nachylenie siły, ciężar gruntu', 'Ten sam nawias w wyższej potędze.', ig, '', String.raw`i_\gamma = \left(1 - \frac{H_k}{V_k + A' \cdot c' \cdot \cot\varphi'}\right)^{m+1}`,
        String.raw`${tex(baza, 4)}^{${tex(m + 1, 3)}}`, 'D.4'),
      krok('i_c', 'Nachylenie siły, spójność', 'Wynika z i_q.', ic, '', String.raw`i_c = i_q - \frac{1 - i_q}{N_c \cdot \tan\varphi'}`, String.raw`${tex(iq, 3)} - \frac{1 - ${tex(iq, 3)}}{${tex(Nc, 2)} \cdot \tan ${t(g.fi)}°}`, 'D.4'),
    );
  }
  slad?.push(
    krokNadkladu(dane.stopa, podloze, qEf, true),
    ...krokCiezaruPodSpodem(dane.stopa.glebokosc, klin, podloze, gammaEf),
    krok('r_k', 'Opór na metr kwadratowy', `Trzy składniki: spójność daje ${pl(rc)} kPa, nadkład ${pl(rq)} kPa, ciężar gruntu ${pl(rg)} kPa.`, rc + rq + rg, 'kPa',
      String.raw`r_k = c' \cdot N_c \cdot s_c \cdot i_c + q' \cdot N_q \cdot s_q \cdot i_q + 0{,}5 \cdot \gamma' \cdot B' \cdot N_\gamma \cdot s_\gamma \cdot i_\gamma`,
      String.raw`${t(g.c)} \cdot ${tex(Nc, 2)} \cdot ${tex(sc, 3)} \cdot ${tex(ic, 3)} + ${tex(qEf, 2)} \cdot ${tex(Nq, 2)} \cdot ${tex(sq, 3)} \cdot ${tex(iq, 3)} + 0{,}5 \cdot ${t(gammaEf)} \cdot ${tex(Bp, 3)} \cdot ${tex(Ng, 2)} \cdot ${tex(sg, 3)} \cdot ${tex(ig, 3)}`, 'D.4 (D.2)'),
  );
  return rc + rq + rg;
}

/** D.3, opór na jednostkę pola, kPa. */
function bezOdplywu(dane: DaneStopy, { podloze, warstwa: g }: WGruncie, { H, pole, stosunek }: { H: number; pole: PoleEfektywne; stosunek: number }, slad?: Krok[]): number {
  const cu = g.cu!;
  const { q } = gruntObok(dane, podloze);
  const granica = pole.A * cu;
  const sc = 1 + 0.2 * stosunek;
  // Większej siły poziomej grunt nie przeniesie, niezależnie od pionowej.
  if (H > granica) return 0;
  const ic = 0.5 * (1 + Math.sqrt(1 - H / granica));
  const r = (Math.PI + 2) * cu * sc * ic + q;
  slad?.push(
    krok('s_c', 'Kształt podstawy', 'Pod kwadratem grunt trzyma mocniej niż pod ławą.', sc, '', String.raw`s_c = 1 + 0{,}2 \cdot \frac{B'}{L'}`, String.raw`1 + 0{,}2 \cdot ${tex(stosunek, 3)}`, 'D.3'),
    ...(H > 0 ? [krok('i_c', 'Nachylenie siły', 'Siła pozioma osłabia grunt. Nie może przekroczyć A′·c_u.', ic, '', String.raw`i_c = \frac{1}{2} \cdot \left(1 + \sqrt{1 - \frac{H_k}{A' \cdot c_u}}\right)`,
      String.raw`\frac{1}{2} \cdot (1 + \sqrt{1 - \frac{${tex(H, 1)}}{${tex(pole.A, 3)} \cdot ${t(cu)}}})`, 'D.3')] : []),
    krokNadkladu(dane.stopa, podloze, q, false),
    krok('r_k', 'Opór na metr kwadratowy', 'Wytrzymałość gruntu zaraz po obciążeniu i nacisk obok stopy.', r, 'kPa', String.raw`r_k = (\pi + 2) \cdot c_u \cdot s_c \cdot i_c + q`,
      String.raw`(\pi + 2) \cdot ${t(cu)} \cdot ${tex(sc, 3)} \cdot ${tex(ic, 3)} + ${tex(q, 2)}`, 'D.3 (D.1)'),
  );
  return r;
}

export interface PodanyOpor {
  /** Porównywane naprężenie i podany opór, kPa. */
  sigma: number;
  q: number;
  /** Naprężenie średnie na polu efektywnym, kPa. */
  srednie: number;
  wytezenie: number;
}

/** Najprostsza droga: opór gruntu jest dany, zostaje policzyć naprężenie. */
export function podanyOpor(dane: DaneStopy, g: Extract<Grunt, { rodzaj: 'opor' }>, k: KombinacjaStopy, slad?: Krok[]): PodanyOpor {
  const ktore = g.wartosc === 'obliczeniowy' ? 'obliczeniowe' : 'charakterystyczne';
  const { V, e, odpor } = k[ktore].efektywne;
  const pole = poleEfektywne(dane.stopa.stopnie[0]!, e, dane.stopa.rodzaj === 'lawa');
  const srednie = odpor ? V / pole.A : Infinity;
  const liniowy = dane.opcje.rozklad === 'liniowy';
  const sigma = liniowy ? (odpor?.max ?? Infinity) : srednie;
  slad?.push(
    ...(liniowy ? [] : [krok(String.raw`\sigma`, 'Średnie naprężenie na polu efektywnym', 'Siła rozłożona równo na polu, w którego środku stoi.', srednie, 'kPa', String.raw`\sigma = \frac{V}{(L - 2 \cdot |e_L|) \cdot (B - 2 \cdot |e_B|)}`,
      String.raw`\frac{${tex(V, 1)}}{${tex(pole.L, 3)} \cdot ${tex(pole.B, 3)}}`, '6.5.4')]),
    krok(liniowy ? String.raw`\frac{q_{max}}{q_R}` : String.raw`\frac{\sigma}{q_R}`, 'Wykorzystanie gruntu', sigma <= g.q ? 'Naprężenie jest mniejsze od podanego oporu gruntu.' : 'Naprężenie jest większe od podanego oporu gruntu. Powiększ stopę.', (100 * sigma) / g.q, '%',
      liniowy ? 'q_{max} \\le q_R' : String.raw`\sigma \le q_R`, String.raw`\frac{${tex(sigma, 1)}}{${t(g.q)}}`, '6.5.2.4'),
  );
  return { sigma, q: g.q, srednie, wytezenie: sigma / g.q };
}

export interface Przesuw {
  warunki: Warunki;
  Hd: number;
  Rd: number;
  wytezenie: number;
}

/** Kąt tarcia między betonem a gruntem, stopnie. null = nie podano i nie ma z czego go wziąć. */
export function katTarcia(dane: Pick<DaneStopy, 'grunt' | 'stopa'>): number | null {
  if (dane.grunt.tarcie !== undefined) return dane.grunt.tarcie;

  const warstwa = podSpodem(dane);

  return warstwa === null ? null : (2 / 3) * warstwa.fi;
}

function podSpodem(dane: Pick<DaneStopy, 'grunt' | 'stopa'>): WarstwaPodloza | null {
  const podloze = podlozeStopy(dane);

  return podloze === null ? null : podloze.warstwy[numerWarstwyPod(podloze, dane.stopa.glebokosc)]!;
}

/** Parcia gruntu na bok stopy nie liczymy, bo ktoś może go kiedyś odkopać. */
export function przesuw(dane: DaneStopy, k: KombinacjaStopy, warunki: Warunki, slad?: Krok[]): Przesuw | null {
  const { grunt: g, wspolczynniki: { gammaRh } } = dane;
  const Hd = k.obliczeniowe.H;
  const { V: zNaziomem, odpor } = wypadkowa(k, 'charakterystyczne', warunki);
  const V = zNaziomem - k.charakterystyczne.naziomZmienny.V;
  const { skrecanie, slup } = k.obliczeniowe;

  if (skrecanie) slad?.push(krok('H_d', 'Siła pozioma razem ze skręcaniem', 'Moment, który obraca stopę w poziomie, zużywa to samo tarcie. Dzieli się go przez średnią odległość docisku od środka i dodaje do siły. To po bezpiecznej stronie.', Hd, 'kN',
    String.raw`H_d = \sqrt{H_L^2 + H_B^2} + \frac{T_{Ed}}{\bar{r}}`, String.raw`${tex(Math.hypot(slup.H.L, slup.H.B), 2)} + \frac{${tex(skrecanie.T, 2)}}{${tex(skrecanie.promien, 3)}}`, '6.5.3(1)'));

  let Rd: number;
  if (warunki === 'zOdplywem') {
    const delta = katTarcia(dane);
    if (delta === null) return null;
    Rd = (Math.max(0, V) * Math.tan(stopnie(delta))) / gammaRh;
    slad?.push(
      krok(String.raw`\delta_k`, 'Kąt tarcia pod stopą', g.tarcie !== undefined ? 'Podany w danych.' : 'Dwie trzecie kąta tarcia gruntu. Dla betonu wylanego wprost na grunt norma pozwala przyjąć więcej, φ′ w stanie krytycznym.', delta, '°',
        g.tarcie !== undefined ? String.raw`\delta_k` : String.raw`\delta_k = \frac{2}{3} \cdot \varphi'`, g.tarcie === undefined ? String.raw`\frac{2}{3} \cdot ${t(1.5 * delta)}` : t(delta), '6.5.3(10)'),
      krok('R_{h,d}', 'Opór na przesuw', 'Tarcie pod stopą. Spójności norma każe nie liczyć. W podejściu 2* siła pionowa jest charakterystyczna.', Rd, 'kN', String.raw`R_{h,d} = \frac{V_k \cdot \tan\delta_k}{\gamma_{R;h}}`,
        String.raw`\frac{${tex(V, 1)} \cdot \tan ${tex(delta, 1)}°}{${t(gammaRh)}}`, '6.5.3 (6.3b)'),
    );
  } else {
    const cu = podSpodem(dane)?.cu;
    if (cu === undefined) return null;
    const { L, B } = dane.stopa.stopnie[0]!;
    const Ac = odpor ? L * B * odpor.udzial : 0;
    const zPola = (Ac * cu) / gammaRh;
    const Vd = Math.max(0, k.obliczeniowe.calkowite.V - k.obliczeniowe.naziomZmienny.V);
    Rd = Math.min(zPola, 0.4 * Vd);
    slad?.push(
      krok('A_c', 'Pole, które dociska grunt', 'Oderwana część podstawy nie trzyma stopy.', Ac, 'm²', 'A_c', String.raw`${tex(odpor?.udzial ?? 0, 3)} \cdot ${t(L)} \cdot ${t(B)}`, '6.5.3(11)'),
      krok('R_{h,d}', 'Opór na przesuw', 'Pod stopę może dostać się woda albo powietrze, więc opór nie jest większy niż 40% siły pionowej.', Rd, 'kN', String.raw`R_{h,d} = \min\left(\frac{A_c \cdot c_u}{\gamma_{R;h}}; 0{,}4 \cdot V_d\right)`,
        String.raw`\min(\frac{${tex(Ac, 2)} \cdot ${t(cu)}}{${t(gammaRh)}}; 0{,}4 \cdot ${tex(Vd, 1)})`, '6.5.3 (6.4b), (6.5)'),
    );
  }
  const wytezenie = Hd <= 0 ? 0 : Rd > 0 ? Hd / Rd : Infinity;
  slad?.push(krok(String.raw`\frac{H_d}{R_{h,d}}`, 'Wykorzystanie oporu', wytezenie <= 1 ? 'Stopa się nie przesunie.' : 'Stopa się przesunie. Dociąż ją, powiększ albo przenieś siłę poziomą ściągiem.', 100 * wytezenie, '%', String.raw`H_d \le R_{h,d}`,
    String.raw`\frac{${tex(Hd, 1)}}{${tex(Rd, 1)}}`, '6.5.3 (6.2)'));
  return { warunki, Hd, Rd, wytezenie };
}

/** Pole podstawy, które dociska grunt, m². Do rysunku. */
export const poleDocisku = (w: WypadkowaPodstawy): number => (w.odpor ? momentyPola(w.odpor.docisk).A : 0);

export interface Obrot extends WKierunkach<{ dst: number; stb: number }> {
  wytezenie: number;
}

/** Stan EQU: czy stopa nie przewróci się przez krawędź. Każde obciążenie ma mnożnik zależny od tego, czy przewraca, czy trzyma. */
export function obrot(dane: DaneStopy, k: KombinacjaStopy, slad?: Krok[]): Obrot {
  const { stopa, wspolczynniki: { gammaGstb, gammaGdst, gammaQdst } } = dane;
  const sily = dane.zestawy[k.zestaw]!.sily;
  const h = stopa.poziomSil ?? stopa.stopnie.reduce((s, p) => s + p.h, 0);
  const char = k.charakterystyczne;
  const zmienny = char.naziomZmienny;
  const wolne = { V: char.efektywne.V - char.slup.V - zmienny.V, M: { L: 0, B: 0 } };
  const kierunek = (q: 'L' | 'B') => {
    const doPodstawy = (s: { V: number; H: WKierunkach<number>; M: WKierunkach<number> }) => ({ V: s.V, M: s.M[q] + s.H[q] * h + s.V * stopa.przesuniecie[q] });
    const zmienne = !k.mnozniki || k.mnozniki.Q > 0;
    const grupy = sily.rodzaj === 'charakterystyczne'
      ? [{ ...doPodstawy(sily.stale), zmienna: false }, ...(zmienne ? [{ ...doPodstawy(sily.zmienne), zmienna: true }] : [])]
      : [{ ...doPodstawy(char.slup), zmienna: false }];
    const wlasny = { V: wolne.V, M: char.efektywne.M[q] - doPodstawy(char.slup).M - zmienny.M[q], zmienna: false };
    const naPosadzce = { V: zmienny.V, M: zmienny.M[q], zmienna: true };
    const a = stopa.stopnie[0]![q] / 2;
    const strony = ([1, -1] as const).map((s) => {
      let [dst, stb] = [0, 0];
      for (const g of [...grupy, wlasny, naPosadzce]) {
        const przewraca = s * g.M - g.V * a > 0;
        const mnoznik = g.zmienna ? (przewraca ? gammaQdst : 0) : przewraca ? gammaGdst : gammaGstb;
        dst += mnoznik * (Math.max(0, s * g.M) + Math.max(0, -g.V * a));
        stb += mnoznik * (Math.max(0, -s * g.M) + Math.max(0, g.V * a));
      }
      return { dst, stb };
    });
    const [x, y] = strony as [{ dst: number; stb: number }, { dst: number; stb: number }];
    return x.dst * y.stb >= y.dst * x.stb ? x : y;
  };
  const wynik = { L: stopa.rodzaj === 'lawa' ? { dst: 0, stb: 1 } : kierunek('L'), B: kierunek('B') };
  for (const q of ['L', 'B'] as const) {
    const { dst, stb } = wynik[q];
    if (dst > 0) {
      slad?.push(krok(String.raw`\frac{M_{dst,${q}}}{M_{stb,${q}}}`, `Obrót, kierunek ${q}`, 'Moment, który przewraca stopę przez krawędź, do momentu, który ją trzyma. Obciążenie, które pomaga, liczy się ze współczynnikiem 0,9, a zmienne wcale.', stb > 0 ? (100 * dst) / stb : Infinity, '%',
        String.raw`M_{dst} \le M_{stb}`, String.raw`\frac{${tex(dst, 1)}}{${tex(stb, 1)}}`, '2.4.7.2'));
    }
  }
  const w = (q: 'L' | 'B') => (wynik[q].dst <= 0 ? 0 : wynik[q].stb > 0 ? wynik[q].dst / wynik[q].stb : Infinity);
  return { ...wynik, wytezenie: Math.max(w('L'), w('B')) };
}

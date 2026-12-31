/** Ciężary, kombinacje i siły w spodzie stopy. Każda kombinacja ma już policzony odpór gruntu, a wszystkie sprawdzenia biorą go stąd. */
import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok, Sytuacja } from '../wyniki.ts';
import { KIERUNKI_STOPY, wymiarySlupa, wysokosc, type DaneStopy, type SilyStopy, type WKierunkach } from './dane.ts';
import { odporGruntu, poleEfektywne, type Odpor } from './odpor.ts';
import { plKrotko } from '../zapis.ts';
import { CIEZAR_WODY, cisnienieWody, podlozeStopy } from './podloze.ts';
import { skrecanieStopy, sumaSil, type SkrecanieStopy } from './skrecanie.ts';

/** Wartości charakterystyczne, kN i kNm. */
export interface CiezarStopy {
  beton: number;
  /** Odcinek słupa między stopą a miejscem, w którym podano siły. */
  slup: number;
  zasypka: number;
  naziom: number;
  razem: number;
  /** Względem środka podstawy. Niezerowe, gdy słup stoi z boku, bo wtedy wyższe stopnie i zasypka też nie leżą równo. */
  M: WKierunkach<number>;
  /** Woda wypycha stopę do góry. */
  wypor: number;
  naziomZmienny: ObciazenieNaStopie;
}

export interface ObciazenieNaStopie {
  readonly V: number;
  readonly M: WKierunkach<number>;
}

export function ciezarStopy({ stopa: s, grunt, ciezar }: Pick<DaneStopy, 'stopa' | 'grunt' | 'ciezar'>): CiezarStopy {
  const [podstawa, ...wyzsze] = s.stopnie as [(typeof s.stopnie)[number], ...typeof s.stopnie];
  const A = podstawa.L * podstawa.B;
  const h = wysokosc(s);
  const { pole } = wymiarySlupa(s.slup);
  const nadPodstawa = wyzsze.reduce((v, p) => v + p.L * p.B * p.h, 0);
  const beton = (A * podstawa.h + nadPodstawa) * ciezar;
  const slup = pole * ((s.poziomSil ?? h) - h) * ciezar;
  // Grunt i posadzka leżą wszędzie tam, gdzie nie ma słupa ani wyższych stopni.
  const wycieteZGruntu = nadPodstawa + pole * (s.glebokosc - h);
  const naziom = s.naziom ?? 0;
  const zasypka = (A * (s.glebokosc - podstawa.h) - wycieteZGruntu) * s.zasypka;
  const podSlupem = nadPodstawa * ciezar + slup - wycieteZGruntu * s.zasypka - pole * naziom;
  const zmienny = s.naziomZmienny ?? 0;
  const podloze = podlozeStopy({ grunt, stopa: s });
  return {
    beton, slup, zasypka, naziom: (A - pole) * naziom, razem: beton + slup + zasypka + (A - pole) * naziom,
    M: { L: podSlupem * s.przesuniecie.L, B: podSlupem * s.przesuniecie.B }, wypor: podloze === null ? 0 : A * cisnienieWody(podloze, s.glebokosc),
    naziomZmienny: { V: (A - pole) * zmienny, M: { L: 0 - pole * zmienny * s.przesuniecie.L, B: 0 - pole * zmienny * s.przesuniecie.B } },
  };
}

export interface WypadkowaPodstawy {
  V: number;
  M: WKierunkach<number>;
  e: WKierunkach<number>;
  /** null = siła wypada poza podstawę i stopa się przewraca. */
  odpor: Odpor | null;
}

/** Siły w spodzie stopy przy jednym zestawie współczynników. */
export interface StanPodstawy {
  /** To, co przychodzi ze słupa, tam, gdzie podano siły. */
  slup: SilyStopy;
  /** Moment ze słupa w jego osi, w spodzie stopy: M + H·h. */
  MSlupa: WKierunkach<number>;
  /** Wypadkowa sił poziomych, razem z siłą, która przesuwa stopę tak samo trudno jak skręcanie. */
  H: number;
  skrecanie: SkrecanieStopy | null;
  /** Sam ciężar stopy i gruntu, bez wyporu. */
  ciezar: number;
  naziomZmienny: ObciazenieNaStopie;
  /** Z całym ciężarem, do warunków bez odpływu. Bez wody to samo co `efektywne`. */
  calkowite: WypadkowaPodstawy;
  /** Po odjęciu wyporu: to, co naprawdę dociska grunt. */
  efektywne: WypadkowaPodstawy;
}

export interface KombinacjaStopy {
  /** Numer w `dane.zestawy`. */
  zestaw: number;
  /** Na przykład „1,35·G + 1,5·Q”. */
  nazwa: string;
  sytuacja: Sytuacja;
  /** Mnożnik ciężaru stopy i gruntu. */
  gammaCiezaru: number;
  /** Mnożniki sił ze słupa. null = siły podano od razu obliczeniowe. */
  mnozniki: { G: number; Q: number } | null;
  obliczeniowe: StanPodstawy;
  charakterystyczne: StanPodstawy;
  prawieStale: StanPodstawy;
}

const razy = (s: SilyStopy, a: number, d?: SilyStopy, b = 0): SilyStopy => sumaSil([{ sily: s, k: a }, ...(d ? [{ sily: d, k: b }] : [])]);

export const ramieSil = ({ stopa }: DaneStopy): number => stopa.poziomSil ?? wysokosc(stopa);

export function stanPodstawy(dane: DaneStopy, ciezar: CiezarStopy, slup: SilyStopy, gammaCiezaru: number, gammaZmiennych = 0): StanPodstawy {
  const { stopa } = dane;
  const rzut = stopa.stopnie[0]!;
  const h = ramieSil(dane);
  const w = (f: (k: 'L' | 'B') => number): WKierunkach<number> => ({ L: f('L'), B: f('B') });
  const MSlupa = w((k) => slup.M[k] + slup.H[k] * h);
  const naziomZmienny = { V: gammaZmiennych * ciezar.naziomZmienny.V, M: w((k) => gammaZmiennych * ciezar.naziomZmienny.M[k]) };
  const M = w((k) => MSlupa[k] + slup.V * stopa.przesuniecie[k] + gammaCiezaru * ciezar.M[k] + naziomZmienny.M[k]);
  const obciazenie = (V: number): WypadkowaPodstawy => {
    const e = w((k) => (V > 0 ? M[k] / V : 0));
    return { V, M, e, odpor: odporGruntu(rzut, V, e) };
  };
  const calkowite = obciazenie(slup.V + gammaCiezaru * ciezar.razem + naziomZmienny.V);
  const skrecanie = skrecanieStopy(slup, poleEfektywne(rzut, calkowite.e, stopa.rodzaj === 'lawa'));

  return {
    slup, MSlupa, skrecanie, H: Math.hypot(slup.H.L, slup.H.B) + (skrecanie?.naSile ?? 0), ciezar: gammaCiezaru * ciezar.razem, naziomZmienny, calkowite,
    efektywne: ciezar.wypor === 0 ? calkowite : obciazenie(calkowite.V - gammaCiezaru * ciezar.wypor),
  };
}

const puste = (s: SilyStopy): boolean => [s.V, s.H.L, s.H.B, s.M.L, s.M.B, s.T ?? 0].every((v) => v === 0);

/**
 * Wszystkie kombinacje podstawowe i wyjątkowe. Obciążenie stałe raz szkodzi, a raz pomaga, bo dociska stopę, więc każdy układ liczy się
 * z większym i mniejszym mnożnikiem, z obciążeniem zmiennym i bez niego.
 */
export function kombinacjeStopy(dane: DaneStopy, ciezar: CiezarStopy): KombinacjaStopy[] {
  const { gammaGsup, gammaGinf, gammaQ, ksi, kombinacja } = dane.parametry;
  const maZmienny = ciezar.naziomZmienny.V > 0;
  return dane.zestawy.flatMap(({ sytuacja, sily }, zestaw) => {
    const wyjatkowa = sytuacja === 'wyjatkowa';
    const [sup, inf, q] = wyjatkowa ? [1, 1, 1] : [gammaGsup, gammaGinf, gammaQ];
    if (sily.rodzaj === 'obliczeniowe') {
      const zeSlupa = razy(sily.razem, 1 / (wyjatkowa ? 1 : (sily.srednia ?? 1.4)));
      return [...new Set([sup, inf])].flatMap((g) => (maZmienny ? [q, 0] : [0]).map((Q): KombinacjaStopy => ({
        zestaw, sytuacja, gammaCiezaru: g, mnozniki: null, nazwa: `siły podane + ${pl(g, 2)}·ciężar stopy${Q > 0 ? ` + ${pl(Q, 2)}·zmienne na posadzce` : ''}`,
        obliczeniowe: stanPodstawy(dane, ciezar, sily.razem, g, Q), ...calyCzas(stanPodstawy(dane, ciezar, zeSlupa, 1, Q > 0 ? 1 : 0)),
      })));
    }
    const { stale, zmienne, psi0 = 1, psi2 = 1, zRamy } = sily;

    const prawieStale = zRamy?.prawieStale ?? (psi2 < 1 ? razy(stale, 1, zmienne, psi2) : null);

    const pary: [G: number, Q: number][] = [];
    const dodaj = (G: number, Q: number) => { if (!pary.some(([a, b]) => a === G && b === Q)) pary.push([G, Q]); };
    if ((!puste(zmienne) || maZmienny) && !zRamy) {
      dodaj(sup, kombinacja === '6.10ab' && !wyjatkowa ? psi0 * q : q);
      if (kombinacja === '6.10ab' && !wyjatkowa && psi0 !== 1) dodaj(ksi * sup, q);
      dodaj(inf, q);
    }
    dodaj(sup, 0);
    dodaj(inf, 0);
    const zQ = stanPodstawy(dane, ciezar, razy(stale, 1, zmienne, 1), 1, 1);
    const bezQ = stanPodstawy(dane, ciezar, stale, 1);

    const zZmiennymi = { charakterystyczne: zQ, prawieStale: prawieStale ? stanPodstawy(dane, ciezar, prawieStale, 1, 1) : zQ };

    const skladane = pary.map(([G, Q]): KombinacjaStopy => ({
      zestaw, sytuacja, gammaCiezaru: G, mnozniki: { G, Q }, nazwa: `${mnoznik(G)}G${Q ? ` + ${mnoznik(Q)}Q` : ''}`,
      obliczeniowe: stanPodstawy(dane, ciezar, razy(stale, G, zmienne, Q), G, Q), ...(Q ? zZmiennymi : calyCzas(bezQ)),
    }));
    if (!zRamy) return skladane;
    // Gdy jedno stałe w ramie szkodzi, a drugie pomaga, mają różne mnożniki i siły nie rozpisują się na G i Q.
    const rozpisane = razy(zRamy.razem, 1, razy(stale, zRamy.G, zmienne, q), -1);
    const jednaPara = [rozpisane.V, rozpisane.H.L, rozpisane.H.B, rozpisane.M.L, rozpisane.M.B, rozpisane.T ?? 0].every((v) => Math.abs(v) < 1e-3);
    const kombinacjaRamy: KombinacjaStopy = {
      zestaw, sytuacja, gammaCiezaru: zRamy.G, mnozniki: jednaPara ? { G: zRamy.G, Q: q } : null, nazwa: 'kombinacja z ramy',
      obliczeniowe: stanPodstawy(dane, ciezar, zRamy.razem, zRamy.G, q), ...zZmiennymi,
    };
    return [kombinacjaRamy, ...skladane];
  });
}

const calyCzas = (stan: StanPodstawy): Pick<KombinacjaStopy, 'charakterystyczne' | 'prawieStale'> => ({ charakterystyczne: stan, prawieStale: stan });

const mnoznik = (v: number): string => (v === 1 ? '' : `${plKrotko(v, 4)}·`);

// --- Ślad ---

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = ''): Krok =>
  ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

export function krokiCiezaru(dane: DaneStopy, c: CiezarStopy): Krok[] {
  const { stopa: s, ciezar } = dane;
  const h = wysokosc(s);
  const { L, B } = s.stopnie[0]!;
  const { pole } = wymiarySlupa(s.slup);
  const wyciete = s.stopnie.slice(1);
  const nad = s.glebokosc - h;
  return [
    krok('V_{Gk,1}', 'Ciężar stopy', 'Objętość betonu razy ciężar żelbetu.', c.beton, 'kN', String.raw`V_{Gk,1} = \sum L \cdot B \cdot h \cdot \gamma_b`,
      `(${s.stopnie.map((p) => String.raw`${t(p.L)} \cdot ${t(p.B)} \cdot ${t(p.h)}`).join(' + ')}) \\cdot ${t(ciezar)}`),
    ...(c.zasypka > 0 ? [krok('V_{Gk,2}', 'Ciężar gruntu na stopie', 'Zasypka leży na odsadzkach, wszędzie poza słupem.', c.zasypka, 'kN',
      wyciete.length > 0 ? String.raw`V_{Gk,2} = (L \cdot B \cdot (D - h_1) - V_{st} - A_c \cdot h_z) \cdot \gamma_z` : String.raw`V_{Gk,2} = (L \cdot B - A_c) \cdot h_z \cdot \gamma_z`,
      wyciete.length > 0
        ? String.raw`(${t(L)} \cdot ${t(B)} \cdot ${t(s.glebokosc - s.stopnie[0]!.h)} - ${t(wyciete.reduce((v, p) => v + p.L * p.B * p.h, 0), 3)} - ${t(pole, 3)} \cdot ${t(nad)}) \cdot ${t(s.zasypka)}`
        : String.raw`(${t(L)} \cdot ${t(B)} - ${t(pole, 3)}) \cdot ${t(nad)} \cdot ${t(s.zasypka)}`)] : []),
    ...(c.slup > 0 ? [krok('V_{Gk,3}', 'Ciężar słupa pod ziemią', 'Odcinek słupa od wierzchu stopy do miejsca, w którym podano siły.', c.slup, 'kN',
      String.raw`V_{Gk,3} = A_c \cdot h_c \cdot \gamma_b`, String.raw`${t(pole, 3)} \cdot ${t(ramieSil(dane) - h)} \cdot ${t(ciezar)}`)] : []),
    ...(c.naziom > 0 ? [krok('V_{Gk,4}', 'Posadzka nad stopą', 'Stałe obciążenie terenu nad stopą.', c.naziom, 'kN',
      String.raw`V_{Gk,4} = (L \cdot B - A_c) \cdot p`, String.raw`(${t(L)} \cdot ${t(B)} - ${t(pole, 3)}) \cdot ${t(s.naziom ?? 0)}`)] : []),
    ...(c.naziomZmienny.V > 0 ? [krok('V_{Qk,1}', 'Zmienne na posadzce', 'Waży na stopie, ale oporu gruntu nie podnosi, bo może go nie być.', c.naziomZmienny.V, 'kN',
      String.raw`V_{Qk,1} = (L \cdot B - A_c) \cdot q`, String.raw`(${t(L)} \cdot ${t(B)} - ${t(pole, 3)}) \cdot ${t(s.naziomZmienny ?? 0)}`)] : []),
    ...(c.wypor > 0 ? [krok('U_k', 'Wypór wody', 'Woda sięga ponad spód stopy i wypycha ją do góry.', c.wypor, 'kN', String.raw`U_k = L \cdot B \cdot (D - z_w) \cdot \gamma_w`,
      String.raw`${t(L)} \cdot ${t(B)} \cdot ${t(c.wypor / (L * B * CIEZAR_WODY))} \cdot ${t(CIEZAR_WODY)}`, 'EC7, 2.4.7.4')] : []),
  ];
}

/** Siły w spodzie stopy i mimośród. `litera` to indeks k albo d. */
export function krokiPodstawy(dane: DaneStopy, c: CiezarStopy, k: KombinacjaStopy, ktore: 'charakterystyczne' | 'obliczeniowe', efektywne: boolean): Krok[] {
  const s = k[ktore];
  const i = ktore === 'charakterystyczne' ? 'k' : 'd';
  const g = ktore === 'charakterystyczne' ? 1 : k.gammaCiezaru;
  const { V, M, e, odpor } = efektywne ? s.efektywne : s.calkowite;
  const wypor = efektywne ? g * c.wypor : 0;
  const zestaw = dane.zestawy[k.zestaw]!.sily;
  const m = ktore === 'charakterystyczne' ? (k.mnozniki ? { G: 1, Q: k.mnozniki.Q ? 1 : 0 } : null) : k.mnozniki;
  const suma = (f: (q: SilyStopy) => number): string => {
    if (zestaw.rodzaj === 'obliczeniowe' || !m) return t(f(s.slup));
    const czlon = (v: number, x: number) => (x === 1 ? t(v) : String.raw`${t(x, 4)} \cdot ${v < 0 ? `(${t(v)})` : t(v)}`);
    return m.Q ? `${czlon(f(zestaw.stale), m.G)} + ${czlon(f(zestaw.zmienne), m.Q)}` : czlon(f(zestaw.stale), m.G);
  };
  const rzut = dane.stopa.stopnie[0]!;
  const kroki = [
    krok(`V_${i}`, 'Siła pionowa w spodzie', wypor > 0 ? 'Siła ze słupa, ciężar stopy i gruntu, bez tego, co niesie woda.' : 'Siła ze słupa razem z ciężarem stopy i gruntu.', V, 'kN',
      `V_${i} = V_c + \\sum V_{G}${wypor > 0 ? ' - U' : ''}`, `(${suma((q) => q.V)}) + ${g === 1 ? '' : String.raw`${t(g, 4)} \cdot `}${t(c.razem)}${s.naziomZmienny.V > 0 ? ` + ${t(s.naziomZmienny.V)}` : ''}${wypor > 0 ? ` - ${t(wypor)}` : ''}`),
  ];
  for (const q of KIERUNKI_STOPY) {
    if (M[q] === 0 && s.slup.H[q] === 0) continue;
    const przesuniety = dane.stopa.przesuniecie[q] !== 0;
    kroki.push(
      krok(`M_{${i},${q}}`, `Moment w spodzie, kierunek ${q}`, `Siła pozioma działa ${pl(ramieSil(dane), 2)} m nad spodem, więc dokłada moment.${przesuniety ? ' Słup stoi z boku, więc siła pionowa też.' : ''}`, M[q], 'kNm',
        `M_{${i},${q}} = M_{${q}} + H_{${q}} \\cdot h${przesuniety ? String.raw` + V_c \cdot e_c + M_{G}` : ''}`,
        `(${suma((p) => p.M[q])}) + (${suma((p) => p.H[q])}) \\cdot ${t(ramieSil(dane))}${przesuniety ? String.raw` + ${t(s.slup.V)} \cdot (${t(dane.stopa.przesuniecie[q], 3)}) + (${t(g * c.M[q] + s.naziomZmienny.M[q])})` : ''}`),
      krok(`e_{${q}}`, `Mimośród, kierunek ${q}`, 'Tak daleko od środka podstawy działa wypadkowa.', e[q], 'm', `e_{${q}} = \\frac{M_{${i},${q}}}{V_${i}}`, `\\frac{${tex(M[q], 2)}}{${tex(V, 2)}}`),
    );
  }
  const [u, w] = [Math.abs(e.L) / rzut.L, Math.abs(e.B) / rzut.B];
  kroki.push(krok(String.raw`\frac{|e_L|}{L} + \frac{|e_B|}{B}`, 'Czy siła jest w rdzeniu', odpor?.udzial === 1
    ? 'Nie więcej niż 1/6, więc siła jest w rdzeniu i cała podstawa dociska grunt.' : 'Więcej niż 1/6, więc siła jest poza rdzeniem. Grunt nie ciągnie, dlatego część podstawy się odrywa.', u + w, '',
  String.raw`\frac{|e_L|}{L} + \frac{|e_B|}{B} \le \frac{1}{6}`, String.raw`\frac{${tex(Math.abs(e.L), 3)}}{${t(rzut.L)}} + \frac{${tex(Math.abs(e.B), 3)}}{${t(rzut.B)}}`));
  if (odpor) kroki.push(...krokiOdporu(rzut, odpor));
  return kroki;
}

function krokiOdporu({ L, B }: WKierunkach<number>, { V, e, max, min, udzial }: Odpor): Krok[] {
  const [u, w] = [Math.abs(e.L) / L, Math.abs(e.B) / B];
  if (udzial === 1) {
    const wzor = (znak: string) => String.raw`\frac{V}{L \cdot B} \cdot \left(1 ${znak} \frac{6 \cdot |e_L|}{L} ${znak} \frac{6 \cdot |e_B|}{B}\right)`;
    const liczby = (znak: string) => String.raw`\frac{${tex(V, 1)}}{${t(L)} \cdot ${t(B)}} \cdot (1 ${znak} ${tex(6 * u, 3)} ${znak} ${tex(6 * w, 3)})`;
    return [
      krok('q_{max}', 'Największe naprężenie pod stopą', 'W narożu, ku któremu przesunęła się siła.', max, 'kPa', `q_{max} = ${wzor('+')}`, liczby('+')),
      krok('q_{min}', 'Najmniejsze naprężenie pod stopą', 'W przeciwległym narożu.', min, 'kPa', `q_{min} = ${wzor('-')}`, liczby('-')),
    ];
  }
  if (u === 0 || w === 0) {
    const [k, a, b, ek] = u > 0 ? ['L', L, B, Math.abs(e.L)] as const : ['B', B, L, Math.abs(e.B)] as const;
    const c = 3 * (a / 2 - ek);
    return [
      krok('c', 'Jak długo podstawa dociska grunt', 'Wykres jest trójkątem, a jego środek ciężkości leży pod siłą, w jednej trzeciej długości od krawędzi.', c, 'm',
        String.raw`c = 3 \cdot \left(\frac{${k}}{2} - |e_{${k}}|\right)`, String.raw`3 \cdot (\frac{${t(a)}}{2} - ${tex(ek, 3)})`),
      krok('q_{max}', 'Największe naprężenie pod stopą', 'Pole trójkąta razy szerokość stopy musi dać całą siłę.', max, 'kPa',
        String.raw`q_{max} = \frac{2 \cdot V}{c \cdot ${k === 'L' ? 'B' : 'L'}}`, String.raw`\frac{2 \cdot ${tex(V, 1)}}{${tex(c, 3)} \cdot ${t(b)}}`),
    ];
  }
  return [krok('q_{max}', 'Największe naprężenie pod stopą', `Stopa odrywa się na ukos, więc gotowego wzoru nie ma. Program szuka płaszczyzny, przy której odpór równoważy siłę i oba momenty. Dociska ${pl(100 * udzial)}% podstawy.`, max, 'kPa',
    String.raw`\iint q\,dA = V,\quad \iint q \cdot x\,dA = V \cdot e`, String.raw`q_{max}(V = ${tex(V, 1)}; \frac{e_L}{L} = ${tex(u, 3)}; \frac{e_B}{B} = ${tex(w, 3)})`)];
}

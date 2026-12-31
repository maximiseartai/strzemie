import { bezResztek, najwiekszyModul } from '@strzemie/uklady';

export type WolnyKoniec = 'zBoku' | 'naGorze';

export type KierunekNaLuku = 'poziomo' | 'pionowo' | 'obrot';

export interface SilyNaKoncu {
  poziomoKN: number;
  pionowoKN: number;
  momentKNm: number;
}

export interface Luk {
  promienM: number;
  katStopnie: number;
  EI: number;
  wolnyKoniec: WolnyKoniec;
  sily: SilyNaKoncu;
  podpartyNaKoncu: Exclude<KierunekNaLuku, 'obrot'> | null;
}

export interface MomentLuku {
  stala: number;
  sinus: number;
  cosinus: number;
}

export type FunkcjaKata = '1' | 'sin' | 'cos' | 'sin2' | 'cos2' | 'sincos';

export interface WyrazCalki {
  funkcja: FunkcjaKata;
  wspolczynnik: number;
  calka: number;
}

export interface CalkaLuku {
  wyrazy: WyrazCalki[];
  razyEI: number;
}

export interface RozwiazanieLuku {
  odSil: MomentLuku;
  nadliczbowa: { odJedynki: MomentLuku; delta11: CalkaLuku; delta1P: CalkaLuku; X: number } | null;
  ostateczny: MomentLuku;
}

const NA_RADIANY = Math.PI / 180;

export const katLuku = ({ katStopnie }: Pick<Luk, 'katStopnie'>): number => katStopnie * NA_RADIANY;

const JEDYNKI: Record<KierunekNaLuku, SilyNaKoncu> = {
  poziomo: { poziomoKN: 1, pionowoKN: 0, momentKNm: 0 }, pionowo: { poziomoKN: 0, pionowoKN: 1, momentKNm: 0 }, obrot: { poziomoKN: 0, pionowoKN: 0, momentKNm: 1 },
};

export function momentOdSil({ promienM: R, wolnyKoniec }: Pick<Luk, 'promienM' | 'wolnyKoniec'>, { poziomoKN: H, pionowoKN: V, momentKNm: M }: SilyNaKoncu): MomentLuku {
  return wolnyKoniec === 'zBoku' ? { stala: -V * R - M, sinus: H * R, cosinus: V * R } : { stala: H * R + M, sinus: -V * R, cosinus: -H * R };
}

export const momentOdJedynki = (luk: Pick<Luk, 'promienM' | 'wolnyKoniec'>, kierunek: KierunekNaLuku): MomentLuku => momentOdSil(luk, JEDYNKI[kierunek]);

export const momentNaLuku = ({ stala, sinus, cosinus }: MomentLuku, fi: number): number => stala + sinus * Math.sin(fi) + cosinus * Math.cos(fi);

export function calkaFunkcji(funkcja: FunkcjaKata, alfa: number): number {
  switch (funkcja) {
    case '1': return alfa;
    case 'sin': return 1 - Math.cos(alfa);
    case 'cos': return Math.sin(alfa);
    case 'sin2': return alfa / 2 - Math.sin(2 * alfa) / 4;
    case 'cos2': return alfa / 2 + Math.sin(2 * alfa) / 4;
    case 'sincos': return Math.sin(alfa) ** 2 / 2;
    default: return funkcja satisfies never;
  }
}

export function calkaIloczynu(a: MomentLuku, b: MomentLuku, luk: Pick<Luk, 'promienM' | 'katStopnie'>): CalkaLuku {
  const alfa = katLuku(luk);

  const wspolczynniki: Record<FunkcjaKata, number> = {
    1: a.stala * b.stala, sin: a.stala * b.sinus + a.sinus * b.stala, cos: a.stala * b.cosinus + a.cosinus * b.stala, sin2: a.sinus * b.sinus, cos2: a.cosinus * b.cosinus, sincos: a.sinus * b.cosinus + a.cosinus * b.sinus,
  };

  const wyrazy = (['1', 'sin', 'cos', 'sin2', 'cos2', 'sincos'] as const).flatMap((funkcja): WyrazCalki[] => (wspolczynniki[funkcja] === 0 ? [] : [{ funkcja, wspolczynnik: wspolczynniki[funkcja], calka: calkaFunkcji(funkcja, alfa) }]));

  const iloczyny = wyrazy.map((q) => q.wspolczynnik * q.calka);

  return { wyrazy, razyEI: luk.promienM * bezResztek(iloczyny.reduce((s, v) => s + v, 0), najwiekszyModul(iloczyny)) };
}

const nalozone = (a: MomentLuku, b: MomentLuku, X: number): MomentLuku => ({ stala: a.stala + X * b.stala, sinus: a.sinus + X * b.sinus, cosinus: a.cosinus + X * b.cosinus });

export function rozwiazLuk(luk: Luk): RozwiazanieLuku {
  const odSil = momentOdSil(luk, luk.sily);

  if (luk.podpartyNaKoncu === null) return { odSil, nadliczbowa: null, ostateczny: odSil };

  const odJedynki = momentOdJedynki(luk, luk.podpartyNaKoncu);
  const [delta11, delta1P] = [calkaIloczynu(odJedynki, odJedynki, luk), calkaIloczynu(odSil, odJedynki, luk)];
  const X = -delta1P.razyEI / delta11.razyEI;

  return { odSil, nadliczbowa: { odJedynki, delta11, delta1P, X }, ostateczny: nalozone(odSil, odJedynki, X) };
}

export const przemieszczenieKonca = (luk: Luk, { ostateczny }: RozwiazanieLuku, kierunek: KierunekNaLuku): CalkaLuku => calkaIloczynu(ostateczny, momentOdJedynki(luk, kierunek), luk);

export interface PunktLuku {
  fi: number;
  x: number;
  y: number;
}

export function punktLuku({ promienM: R, wolnyKoniec }: Pick<Luk, 'promienM' | 'wolnyKoniec'>, fi: number): PunktLuku {
  return wolnyKoniec === 'zBoku' ? { fi, x: R * Math.cos(fi), y: R * Math.sin(fi) } : { fi, x: R * Math.sin(fi), y: R * Math.cos(fi) };
}

export function odksztalconyLuk(luk: Luk, { ostateczny }: RozwiazanieLuku, ile: number): (PunktLuku & { u: number; v: number; obrot: number })[] {
  const [alfa, znak] = [katLuku(luk), luk.wolnyKoniec === 'zBoku' ? -1 : 1];
  const d = alfa / ile;
  let [u, v, obrot] = [0, 0, 0];
  const punkty = [{ ...punktLuku(luk, alfa), u, v, obrot }];

  for (let i = ile - 1; i >= 0; i--) {
    const [stad, dotad] = [punktLuku(luk, (i + 1) * d), punktLuku(luk, i * d)];
    const srodek = punktLuku(luk, (i + 0.5) * d);
    const przyrost = (znak * momentNaLuku(ostateczny, srodek.fi) * luk.promienM * d) / luk.EI;

    u += obrot * (dotad.y - stad.y) + przyrost * (dotad.y - srodek.y);
    v += obrot * (dotad.x - stad.x) + przyrost * (dotad.x - srodek.x);
    obrot += przyrost;
    punkty.push({ ...dotad, u, v, obrot });
  }

  return punkty.toReversed();
}

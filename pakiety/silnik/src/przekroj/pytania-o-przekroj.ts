import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { miejscaDlaCyfr, texKrotko } from '../zapis.ts';
import type { Zlozony } from './klocki.ts';
import type { PrzekrojKlockow } from './naprezenia-klockow.ts';
import { skrecanieKlockow } from './scinanie-klockow.ts';
import { najblizszaZmianaZnaku } from './zmiana-znaku.ts';

const t = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 4));

const wNawiasie = (v: number): string => (v < 0 ? `(${t(v)})` : t(v));

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string): Krok => ({ ...Z_MECHANIKI, symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie });

const STOPNI_W_RADIANIE = 180 / Math.PI;

const TO_SAMO = 1e-9;

export interface RowneMomenty {
  wartosc: number;
  przekroj: Zlozony;
  osieGlowne: boolean;
}

export function rowneMomenty(przekrojPrzy: (v: number) => Zlozony | null, teraz: number): RowneMomenty | null {
  const znaleziona = najblizszaZmianaZnaku((v) => {
    const p = przekrojPrzy(v);

    return p && p.Iy - p.Ix;
  }, teraz);

  if (!znaleziona) return null;

  const przekroj = przekrojPrzy(znaleziona.wartosc);

  return przekroj && { wartosc: znaleziona.wartosc, przekroj, osieGlowne: Math.abs(przekroj.Ixy) < TO_SAMO * przekroj.Ix };
}

export function krokiRownychMomentow({ przekroj: { A, Ix, Iy, wklady }, wartosc }: RowneMomenty, szukanyRozstaw: boolean): Krok[] {
  const [Iy4, Iz4] = [Ix / 1e4, Iy / 1e4];
  const wlasne = wklady.reduce((s, w) => s + w.wlasnyIy, 0) / 1e4;
  const [pierwszy] = wklady;
  const jednakowe = wklady.every((w) => pierwszy !== undefined && Math.abs(w.A - pierwszy.A) < TO_SAMO * A);

  const rozstaw = szukanyRozstaw && jednakowe ? [
    krok('I_z', 'Moment w bok zależy od odległości', 'Własne momenty klocków i ich pola razy kwadrat odległości od wspólnego środka.', Iz4, 'cm⁴', 'I_z = \\sum I_{z,i} + A\\,d^2', `${t(wlasne)} + ${t(A / 100)} \\cdot ${t(wartosc / 10)}^2`),
    krok('d', 'Odległość z warunku I_z = I_y', 'Tyle ma być od wspólnej osi do środka każdego klocka.', wartosc / 10, 'cm', 'd = \\sqrt{\\frac{I_y - \\sum I_{z,i}}{A}}', `\\sqrt{\\frac{${t(Iy4)} - ${t(wlasne)}}{${t(A / 100)}}}`),
  ] : [krok('I_z', 'Moment w bok przy tym wymiarze', 'Program zmienia wymiar, aż oba momenty będą równe. Tu sprawdzenie.', Iz4, 'cm⁴', 'I_z = \\sum \\left(I_{z,i} + A_i\\,d_i^2\\right)', wklady.map((w) => t((w.wlasnyIy + w.steinerIy) / 1e4)).join(' + '))];

  return [krok('I_y', 'Moment w pionie', 'Do tej liczby ma się zrównać drugi moment.', Iy4, 'cm⁴', 'I_y = \\sum \\left(I_{y,i} + A_i\\,d_i^2\\right)', wklady.map((w) => t((w.wlasnyIx + w.steinerIx) / 1e4)).join(' + ')), ...rozstaw];
}

export interface KatRownychNaprezen {
  katStopnie: number;
  kroki: Krok[];
}

export function katRownychNaprezen(p: PrzekrojKlockow): KatRownychNaprezen | null {
  if (Math.abs(p.Ixy) > TO_SAMO * p.Ix) return null;

  const [zMax, yMax] = [Math.max(...p.sprezysty.otoczka.map((q) => Math.abs(q.y - p.y))) / 10, Math.max(...p.sprezysty.otoczka.map((q) => Math.abs(-q.z - p.x))) / 10];
  const [Wy, Wz] = [p.Ix / 1e4 / zMax, p.Iy / 1e4 / yMax];
  const katStopnie = Math.atan(Wz / Wy) * STOPNI_W_RADIANIE;

  return {
    katStopnie,
    kroki: [
      krok('W_y', 'Wskaźnik w pionie', 'Siła pod kątem α do pionu daje moment M·cos α, który zgina wokół osi y.', Wy, 'cm³', '\\sigma_{(y)} = \\frac{M\\cos\\alpha}{W_y},\\quad W_y = \\frac{I_y}{z_{max}}', `\\frac{${t(p.Ix / 1e4)}}{${t(zMax)}}`),
      krok('W_z', 'Wskaźnik w bok', 'Druga część, M·sin α, zgina wokół osi z.', Wz, 'cm³', '\\sigma_{(z)} = \\frac{M\\sin\\alpha}{W_z},\\quad W_z = \\frac{I_z}{y_{max}}', `\\frac{${t(p.Iy / 1e4)}}{${t(yMax)}}`),
      krok('\\alpha', 'Kąt przy równych naprężeniach', 'M się skraca, więc kąt zależy tylko od przekroju. W prostokącie to stosunek szerokości do wysokości.', katStopnie, '°', '\\frac{\\cos\\alpha}{W_y} = \\frac{\\sin\\alpha}{W_z} \\;\\Rightarrow\\; \\operatorname{tg}\\alpha = \\frac{W_z}{W_y}', `\\operatorname{arctg}\\frac{${t(Wz)}}{${t(Wy)}}`),
    ],
  };
}

export interface ZmianaOsi {
  poleCm2: number;
  znanyCm4: number;
  odZnanejCm: number;
  odSzukanejCm: number;
}

export interface MomentPoZmianieOsi {
  srodkowyCm4: number;
  szukanyCm4: number;
  kroki: Krok[];
}

export function momentPoZmianieOsi({ poleCm2, znanyCm4, odZnanejCm, odSzukanejCm }: ZmianaOsi): MomentPoZmianieOsi | null {
  const srodkowyCm4 = znanyCm4 - poleCm2 * odZnanejCm ** 2;

  if (srodkowyCm4 <= 0) return null;

  const szukanyCm4 = srodkowyCm4 + poleCm2 * odSzukanejCm ** 2;

  return {
    srodkowyCm4, szukanyCm4,
    kroki: [
      krok('I_c', 'Najpierw oś przez środek', 'Twierdzenie Steinera łączy dowolną oś tylko z osią przez środek ciężkości. Dlatego między dwiema innymi osiami idzie się przez nią.', srodkowyCm4, 'cm⁴', 'I_c = I_1 - A\\,d_1^2', `${t(znanyCm4)} - ${t(poleCm2)} \\cdot ${t(odZnanejCm)}^2`),
      krok('I_2', 'Potem oś szukana', 'Moment względem osi przez środek jest najmniejszy, więc teraz się dodaje.', szukanyCm4, 'cm⁴', 'I_2 = I_c + A\\,d_2^2', `${t(srodkowyCm4)} + ${t(poleCm2)} \\cdot ${t(odSzukanejCm)}^2`),
    ],
  };
}

export interface SkrecanieOdSily {
  ramieMm: number;
  MsKNm: number;
  kroki: Krok[];
}

export function skrecanieOdSily(p: PrzekrojKlockow, VkN: number, silaXmm: number): SkrecanieOdSily | null {
  const s = skrecanieKlockow(p);

  if (!s) return null;

  const rozmiar = Math.sqrt(p.A);
  const ramieMm = Math.abs(silaXmm - s.srodek.x) < 1e-3 * rozmiar ? 0 : silaXmm - s.srodek.x;
  const MsKNm = -(VkN * ramieMm) / 1e3 || 0;

  return {
    ramieMm, MsKNm,
    kroki: [
      krok('e', 'Ramię względem środka ścinania', 'Siła, której linia przechodzi przez środek ścinania S, tylko zgina. Liczy się odległość od niego, a nie od środka ciężkości.', ramieMm / 10, 'cm', 'e = y_V - y_S', `${t(silaXmm / 10)} - ${wNawiasie(s.srodek.x / 10)}`),
      krok('M_s', 'Moment skręcający', 'Dodatni kręci na rysunku przeciwnie do zegara. Siła w dół po prawej stronie S kręci zgodnie z nim, stąd minus.', MsKNm, 'kNm', 'M_s = -V\\,e', `-${t(VkN)} \\cdot ${wNawiasie(ramieMm / 1e3)}`),
    ],
  };
}

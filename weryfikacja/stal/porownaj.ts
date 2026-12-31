import { readFileSync } from 'node:fs';
import { KOMBINACJA_PL } from '../../pakiety/silnik/src/wspolne.ts';
import { belkaZProfilem, policzBelke, przekrojDwuteowy, zwichrzenieZEnergii, type GatunekStali, type KtoTrzymaPas } from '../../pakiety/stal/src/index.ts';

const TOLERANCJE = {
  'A, I_y, I_z, W_el, W_pl': 0.001, I_t: 0.05, I_w: 0.05, 'obciążenie i siły': 0.001, 'nośność przekroju': 0.001, ugięcie: 0.001, 'zginanie ze ścinaniem': 0.001,
  M_cr: 0.005, 'smukłość i χ_LT': 0.005, 'M_b,Rd': 0.005, 'M_cr, CalculiX, sztywny kontur': 0.025,
} as const;

type Wielkosc = keyof typeof TOLERANCJE;

type Przekroj = Record<'A' | 'Iy' | 'Iz' | 'It' | 'Iw' | 'WelY' | 'WplY', number> & { nazwa: string };

interface Belka {
  id: string; profil: string; gatunek: GatunekStali; L: number; rozstaw: number; stale: number; zmienne: number; trzyma: 'plyta' | number[]; naPasie: boolean; metoda: 'walcowane' | 'ogolna';
  wynik: { klasa: number; qEd: number; MEd: number; VEd: number; McRd: number; VplRd: number; w: number; zeScinaniem?: number; Mcr: number | null; lambda?: number; chi?: number; MbRd: number };
}

interface BelkaZBryl {
  nazwa: string; L: number; obciazenie: 'gora' | 'os' | 'dol'; stezenia: number[]; cechy: { h: number; Iz: number; It: number; Iw: number; G: number }; Mcr: number; McrSztywnyKontur: number;
}

const wczytaj = (plik: string): string => readFileSync(new URL(plik, import.meta.url), 'utf8');

const { przekroje, belki } = JSON.parse(wczytaj('./stal.json')) as { przekroje: Przekroj[]; belki: Belka[] };

const { belki: zBryl } = JSON.parse(wczytaj('./bryly.json')) as { belki: BelkaZBryl[] };

const wpisy: { wielkosc: Wielkosc; id: string; silnik: number; odniesienie: number; odchylka: number }[] = [];

const rozbieznosci: string[] = [];

const dodaj = (wielkosc: Wielkosc, id: string, silnik: number, odniesienie: number): void => {
  wpisy.push({ wielkosc, id, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik / odniesienie - 1) : Infinity });
};

for (const q of przekroje) {
  const p = przekrojDwuteowy(q.nazwa)!;

  for (const k of ['A', 'Iy', 'Iz', 'WelY', 'WplY'] as const) dodaj('A, I_y, I_z, W_el, W_pl', `${q.nazwa} ${k}`, p[k], q[k]);

  dodaj('I_t', q.nazwa, p.It, q.It);
  dodaj('I_w', q.nazwa, p.Iw, q.Iw);
}

const ktoTrzyma = (trzyma: Belka['trzyma']): KtoTrzymaPas => (trzyma === 'plyta' ? { rodzaj: 'plyta' } : trzyma.length === 0 ? { rodzaj: 'nikt' } : { rodzaj: 'belki', gdzieM: trzyma });

for (const b of belki) {
  const { belka } = belkaZProfilem({
    rozpietoscM: b.L, gatunek: b.gatunek, ktoTrzyma: ktoTrzyma(b.trzyma), obciazenieNa: b.naPasie ? 'gornyPas' : 'os', metoda: b.metoda, ugiecieGraniczne: 250,
    skladniki: [{ dzialanie: 'G', kNm: b.stale * b.rozstaw }, { dzialanie: 'B', kNm: b.zmienne * b.rozstaw }], parametry: KOMBINACJA_PL,
  }, przekrojDwuteowy(b.profil)!);

  const policzona = policzBelke(belka);

  if (!policzona.ok || b.wynik.klasa === 4) {
    if (policzona.ok || b.wynik.klasa !== 4) rozbieznosci.push(`${b.id}: tylko jedna strona widzi klasę 4`);
    continue;
  }

  const w = policzona.wynik;

  if (w.klasa.klasa !== b.wynik.klasa) rozbieznosci.push(`${b.id}: klasa ${w.klasa.klasa} wobec ${b.wynik.klasa}`);

  for (const [silnik, odniesienie] of [[belka.obliczenioweKNm, b.wynik.qEd], [w.MEdKNm, b.wynik.MEd], [w.VEdKN, b.wynik.VEd]] as const) dodaj('obciążenie i siły', b.id, silnik, odniesienie);

  dodaj('nośność przekroju', b.id, w.McRdKNm, b.wynik.McRd);
  dodaj('nośność przekroju', b.id, w.VplRdKN, b.wynik.VplRd);
  dodaj('ugięcie', b.id, w.ugiecieMm, b.wynik.w);

  if ((w.zeScinaniem === null) !== (b.wynik.zeScinaniem === undefined)) rozbieznosci.push(`${b.id}: tylko jedna strona widzi interakcję ze ścinaniem`);

  if (w.zeScinaniem && b.wynik.zeScinaniem !== undefined) dodaj('zginanie ze ścinaniem', b.id, w.zeScinaniem.MEdKNm / w.zeScinaniem.MVRdKNm, b.wynik.zeScinaniem);

  if ((w.zwichrzenie === null) !== (b.wynik.Mcr === null)) rozbieznosci.push(`${b.id}: tylko jedna strona widzi zwichrzenie`);

  if (w.zwichrzenie && b.wynik.Mcr !== null) {
    dodaj('M_cr', b.id, w.zwichrzenie.McrKNm, b.wynik.Mcr);
    dodaj('smukłość i χ_LT', b.id, w.zwichrzenie.lambda, b.wynik.lambda!);
    dodaj('smukłość i χ_LT', b.id, w.zwichrzenie.chiMod, b.wynik.chi!);
  }

  dodaj('M_b,Rd', b.id, w.MbRdKNm, b.wynik.MbRd);
}

const E = 210_000;

const NAJWIECEJ_ODKSZTALCA_SIE_KONTUR = 0.06;

for (const b of zBryl) {
  const L = b.L * 1000;
  const { h, Iz, It, Iw, G } = b.cechy;

  const { mnoznik } = zwichrzenieZEnergii({
    L, sztywnosci: { EIz: E * Iz, GIt: G * It, EIw: E * Iw }, moment: (x) => (x * (L - x)) / 2, obciazenie: { q: () => 1, wysokosc: { gora: h / 2, os: 0, dol: -h / 2 }[b.obciazenie] }, sily: [],
    trzymanie: b.stezenia.length > 0 ? { wysokosc: h / 2, gdzie: b.stezenia.map((s) => s * 1000) } : null,
  }, 1e6, h / 2)!;

  const Mcr = (mnoznik * L ** 2) / 8e6;
  const id = `${b.nazwa}, ${b.L} m, ${b.stezenia.length} stężeń`;
  dodaj('M_cr, CalculiX, sztywny kontur', id, Mcr, b.McrSztywnyKontur);
  const nadPrawdziwa = Mcr / b.Mcr - 1;

  if (nadPrawdziwa < 0 || nadPrawdziwa > NAJWIECEJ_ODKSZTALCA_SIE_KONTUR) rozbieznosci.push(`${id}: energia daje ${(100 * nadPrawdziwa).toFixed(1)}% więcej niż bryły ze stali`);
}

const zle = wpisy.filter((w) => w.odchylka > TOLERANCJE[w.wielkosc]);

for (const [wielkosc, tolerancja] of Object.entries(TOLERANCJE)) {
  const swoje = wpisy.filter((w) => w.wielkosc === wielkosc);
  const najgorszy = swoje.reduce((a, b) => (b.odchylka > a.odchylka ? b : a));
  console.log(`${wielkosc.padEnd(32)} ${String(swoje.length).padStart(5)}  najwięcej ${(100 * najgorszy.odchylka).toFixed(4)}%  tolerancja ${100 * tolerancja}%  ${najgorszy.id}`);
}

for (const w of zle.slice(0, 12)) console.log(`PRZEKROCZONE ${w.wielkosc}, ${w.id}: silnik ${w.silnik}, odniesienie ${w.odniesienie}`);

for (const r of rozbieznosci.slice(0, 12)) console.log(`ROZBIEŻNE ${r}`);

console.log(zle.length + rozbieznosci.length === 0 ? 'ZGODNE' : `NIEZGODNE: ${zle.length + rozbieznosci.length}`);

process.exit(zle.length + rozbieznosci.length === 0 ? 0 : 1);

/** Obliczenia słupa: każdy zestaw sił w obu kierunkach i ukośnie, krzywe nośności i lista sprawdzeń. */
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { nieDotyczy, pl, sprawdzenie, stosunek } from '../sgn/wspolne.ts';
import { krokPelzaniaZTekstu, pelzanie } from '../sgu/reologia.ts';
import { wgNormy, type SprawdzenieZeZrodlem } from '../normy.ts';
import type { Krok, Sprawdzenie, Sytuacja, Uwaga } from '../wyniki.ts';
import type { DaneSlupa, ZestawSil } from './dane.ts';
import { ogienSlupa, type SlupWTablicy } from '../pozar/plyty-i-slupy.ts';
import type { KlasaTablicy } from '../pozar/tablice.ts';
import { warunkiKonstrukcyjne } from './konstrukcja.ts';
import { momentyKierunku, type KontekstMomentow, type MomentyKierunku } from './momenty.ts';
import { krzywaMN, najwiekszaSila, nosnoscPrzySile, type KrzywaMN, type NosnoscPrzySile } from './nosnosc.ts';
import { geometriaSlupa, materialySlupa, type GeometriaSlupa } from './przekroj.ts';
import { scinanieSlupa, type ScinanieSlupa } from './scinanie.ts';
import { skrecanieSlupa, type SkrecanieSlupa } from './skrecanie.ts';
import { rysySlupa, silyDlugotrwale, skrocenieSlupa, type RysaSlupa, type SkrocenieSlupa } from './uzytkowanie.ts';

/** Zginanie w jednym kierunku, gdy w drugim nic się nie dzieje. */
export interface WynikKierunku extends MomentyKierunku {
  /** Po której stronie jest gorzej: 1 = rozciągany `dol` albo `przod`. */
  strona: 1 | -1;
  /** Punkty na wykresie M-N ze znakiem strony, kNm: z samych obciążeń i razem z imperfekcją i drugim rzędem. */
  M0: number;
  MEd: number;
  MRd: number;
  wytezenie: number;
}

export interface UkosneSlupa {
  /** (5.38a) i (5.38b). Gdy oba są spełnione, zginania ukośnego nie trzeba sprawdzać. */
  smuklosci: number;
  mimosrody: number;
  wolnoPominac: boolean;
  /** W którym kierunku stoi imperfekcja w gorszym układzie. */
  imperfekcja: Plaszczyzna;
  MEd: Record<Plaszczyzna, number>;
  /** Wzór przybliżony (5.39). `suma` ≤ 1 = spełniony. */
  NRd: number;
  a: number;
  MRd: Record<Plaszczyzna, number>;
  suma: number;
  /** Nośność dokładna w kierunku momentu wypadkowego, kNm, i wytężenie. */
  MRdUkosny: number;
  wytezenie: number;
}

export interface WynikZestawu {
  zestaw: ZestawSil;
  /** Czy przekrój przenosi samą siłę: N_Ed względem największej. */
  sila: number;
  kierunki: Record<Plaszczyzna, WynikKierunku>;
  ukosne: UkosneSlupa;
  /** Największe z powyższych: jak blisko krzywej nośności stoi punkt z siłą i momentem. */
  wytezenie: number;
  /** Osobne pytanie, więc nie wchodzi do `wytezenie`. */
  scinanie: Record<Plaszczyzna, ScinanieSlupa>;
  skrecanie: SkrecanieSlupa | null;
  rysa: RysaSlupa | null;
}

export interface WynikSlupa {
  geometria: GeometriaSlupa;
  /** φ(∞,t₀). */
  pelzanie: number;
  skrocenie: SkrocenieSlupa;
  /** W sytuacji trwałej. Przy samych zestawach wyjątkowych w wyjątkowej. */
  krzywe: Record<Plaszczyzna, KrzywaMN>;
  zestawy: WynikZestawu[];
  /** Numer zestawu, który decyduje. */
  miarodajny: number;
  sprawdzenia: SprawdzenieZeZrodlem[];
  uwagi: Uwaga[];
}

export const KIERUNKI = ['pion', 'bok'] as const;
/** Siła poprzeczna działa w poprzek osi, wokół której zgina jej moment. */
export const kierunekSily = (zginania: string): string => ({ 'wokół osi y': 'wzdłuż osi z', 'wokół osi z': 'wzdłuż osi y' })[zginania] ?? zginania;

interface Kontekst extends KontekstMomentow {
  dane: DaneSlupa;
  rysa: ReturnType<typeof rysySlupa>;
}

export function przygotuj(dane: DaneSlupa, sytuacja: Sytuacja, g = geometriaSlupa(dane), slad?: Krok[]): Kontekst {
  const { beton, beton28, srodowisko, cement, opcje, l } = dane;
  const otoczenie = { fcm: beton28.fcm, t0: srodowisko.wiekObciazenia, RH: srodowisko.wilgotnosc, h0: (2 * g.A) / g.u, cement };
  const policzone = pelzanie(otoczenie);

  if (opcje.pelzanie === null) slad?.push(krokPelzaniaZTekstu(policzone, otoczenie));

  const fi = opcje.pelzanie ?? policzone.phi;
  return { dane, g, m: materialySlupa(dane, sytuacja), fck: beton.fck, Ecm: beton.Ecm, fi, l, opcje, rysa: rysySlupa(dane, g, fi) };
}

/** 5.8.9(4): wykładnik zależny od siły, w kole 2. */
const wykladnik = (kolo: boolean, n: number): number => (kolo ? 2 : n <= 0.1 ? 1 : n <= 0.7 ? 1 + (0.5 * (n - 0.1)) / 0.6 : Math.min(2, 1.5 + (0.5 * (n - 0.7)) / 0.3));

export const wektor = (kierunek: Plaszczyzna, M: number): readonly [number, number] => (kierunek === 'pion' ? [M, 0] : [0, M]);
/** Zerowy moment nie wymaga nośności, a nieskończonego nie przeniesie żadna. */
const wytezenieMomentu = (M: number, { MRd }: NosnoscPrzySile): number => (M === Infinity ? Infinity : stosunek(M, MRd));

function kierunekZestawu(k: Kontekst, zestaw: ZestawSil, kierunek: Plaszczyzna): WynikKierunku {
  const { g, m, dane } = k;
  const r = momentyKierunku(k, kierunek, dane.kierunki[kierunek], zestaw, zestaw.prawieStale);
  const strony = ([1, -1] as const).map((strona, i) => {
    const { MEd } = r.zImperfekcja[i]!;
    const nosnosc = nosnoscPrzySile(g, m, zestaw.N, ...wektor(kierunek, strona));
    return { strona, MEd, MRd: nosnosc.MRd, wytezenie: wytezenieMomentu(MEd, nosnosc) };
  });
  const [a, b] = strony as [(typeof strony)[number], (typeof strony)[number]];
  // Przy równym wytężeniu pokazujemy stronę, którą rozciągają obciążenia.
  const { strona, MEd, MRd, wytezenie } = b.wytezenie > a.wytezenie * (1 + 1e-9) || (Math.abs(b.wytezenie - a.wytezenie) <= 1e-9 * a.wytezenie && r.bezImperfekcji[1].M02 > r.bezImperfekcji[0].M02) ? b : a;
  const { poczatek, koniec, miedzy } = zestaw[kierunek];
  const M0 = strona * Math.max(...[poczatek, koniec, ...(miedzy ? [miedzy.min, miedzy.max] : [])].map((v) => strona * v));
  return { ...r, strona, M0, MEd: strona * MEd, MRd: strona * MRd, wytezenie };
}

function ukosne(k: Kontekst, zestaw: ZestawSil, { pion, bok }: Record<Plaszczyzna, WynikKierunku>): UkosneSlupa {
  const { g, m, dane: { przekroj } } = k;
  const [ly, lz] = [pion.smuklosc.lambda, bok.smuklosc.lambda];
  const smuklosci = Math.max(ly / lz, lz / ly);
  const NRd = (g.A * m.fcd + g.As * m.fyd) / 1e3;
  const a = wykladnik(przekroj.ksztalt === 'kolo', Math.max(0, zestaw.N) / NRd);
  // Przy takich samych prętach po obu stronach wystarczy strona z większym momentem.
  const strony = ({ zImperfekcja: [p, q] }: WynikKierunku, symetria: boolean): readonly (0 | 1)[] => (symetria ? [q.bezMinimum > p.bezMinimum ? 1 : 0] : [0, 1]);
  const znak = (i: 0 | 1): 1 | -1 => (i === 0 ? 1 : -1);
  let naj: UkosneSlupa | null = null;
  // Imperfekcję norma każe brać tylko w jednym, gorszym kierunku, 5.8.9(2).
  for (const i of strony(pion, g.symetria.pion)) {
    for (const j of strony(bok, g.symetria.bok)) {
      const MRd = { pion: nosnoscPrzySile(g, m, zestaw.N, znak(i), 0).MRd, bok: nosnoscPrzySile(g, m, zestaw.N, 0, znak(j)).MRd };
      for (const imperfekcja of KIERUNKI) {
        const moment = (w: WynikKierunku, s: 0 | 1) => (imperfekcja === w.kierunek ? w.zImperfekcja : w.bezImperfekcji)[s].bezMinimum;
        const MEd = { pion: znak(i) * moment(pion, i), bok: znak(j) * moment(bok, j) };
        const wypadkowy = Math.hypot(MEd.pion, MEd.bok);
        const MRdUkosny = Number.isFinite(wypadkowy) && wypadkowy > 0 ? nosnoscPrzySile(g, m, zestaw.N, MEd.pion, MEd.bok).MRd : 0;
        const wytezenie = Number.isFinite(wypadkowy) ? stosunek(wypadkowy, MRdUkosny) : Infinity;
        if (naj && wytezenie <= naj.wytezenie * (1 + 1e-9)) continue;
        // (5.38b): e_y/h_eq względem e_z/b_eq, gdzie e_y towarzyszy momentowi wokół osi z.
        const [ey, ez] = [Math.abs(MEd.bok) / g.b, Math.abs(MEd.pion) / g.h];
        const mimosrody = Number.isFinite(wypadkowy) ? Math.min(ey, ez) / Math.max(ey, ez, 1e-300) : 1;
        naj = {
          smuklosci, mimosrody, wolnoPominac: smuklosci <= 2 && mimosrody <= 0.2, imperfekcja, MEd, NRd, a, MRd,
          suma: stosunek(Math.abs(MEd.pion), MRd.pion) ** a + stosunek(Math.abs(MEd.bok), MRd.bok) ** a, MRdUkosny, wytezenie,
        };
      }
    }
  }
  return naj!;
}

function policzZestaw(k: Kontekst, zestaw: ZestawSil): WynikZestawu {
  const kierunki = { pion: kierunekZestawu(k, zestaw, 'pion'), bok: kierunekZestawu(k, zestaw, 'bok') };
  const u = ukosne(k, zestaw, kierunki);
  const sila = Math.abs(zestaw.N) / najwiekszaSila(k.g, k.m, zestaw.N >= 0 ? 'sciskanie' : 'rozciaganie');
  const scinanie = { pion: scinanieSlupa(k.dane, k.g, zestaw, 'pion', kierunki.pion.strona), bok: scinanieSlupa(k.dane, k.g, zestaw, 'bok', kierunki.bok.strona) };
  const skrecanie = skrecanieSlupa(k, zestaw, { momenty: [{ pion: kierunki.pion.MEd, bok: 0 }, { pion: 0, bok: kierunki.bok.MEd }, u.MEd], scinanie });

  const rysa = zestaw.sytuacja === 'wyjatkowa' ? null : k.rysa(silyDlugotrwale(k.dane, zestaw, kierunki));

  return { zestaw, sila, kierunki, ukosne: u, wytezenie: Math.max(sila, kierunki.pion.wytezenie, kierunki.bok.wytezenie, u.wytezenie), scinanie, skrecanie, rysa };
}

/** Liczy dowolny zestaw sił w tym samym słupie. To, co od sił nie zależy, liczy się raz. */
export function ocenaZestawow(dane: DaneSlupa, g = geometriaSlupa(dane)): (zestaw: ZestawSil) => WynikZestawu {
  const konteksty = { trwala: przygotuj(dane, 'trwala', g), wyjatkowa: przygotuj(dane, 'wyjatkowa', g) };
  return (zestaw) => policzZestaw(konteksty[zestaw.sytuacja], zestaw);
}

/** Najgorsze wykorzystanie nośności w zestawie, razem ze ścinaniem i skręcaniem. */
export const wykorzystanieZestawu = ({ wytezenie, scinanie, skrecanie }: WynikZestawu): number => Math.max(wytezenie, skrecanie?.wytezenie ?? 0, ...KIERUNKI.map((q) => stosunek(scinanie[q].VEd, scinanie[q].VRd)));

export function slupWOgniu(dane: DaneSlupa, g: GeometriaSlupa, zestawy: readonly WynikZestawu[], wymagana: KlasaTablicy): SlupWTablicy {
  const najblizejBoku = g.prety.reduce((a, b) => (b.srednica < a.srednica ? b : a));
  const mimosrod = (z: WynikZestawu, q: Plaszczyzna) => (Math.abs(z.kierunki[q].M0) * 1e3) / Math.max(Math.abs(z.zestaw.N), 1e-9) / (q === 'pion' ? g.h : g.b);
  const dluzszy = KIERUNKI.reduce((a, q) => (dane.kierunki[q].l0 > dane.kierunki[a].l0 ? q : a));
  return {
    b: Math.min(g.b, g.h), otulina: dane.zbrojenie.otulina, strzemie: dane.zbrojenie.strzemiona.srednica, srednica: najblizejBoku.srednica, pretow: g.prety.length, zbrojenie: g.As / g.A,
    l0: dane.kierunki[dluzszy].l0, l: dane.l, stezony: KIERUNKI.every((q) => dane.kierunki[q].stezony), mimosrod: Math.max(...zestawy.flatMap((z) => KIERUNKI.map((q) => mimosrod(z, q)))), wymagana,
  };
}

/** Same zestawy, bez krzywych, dla doboru. */
export function ocenSlup(dane: DaneSlupa, g = geometriaSlupa(dane)): { geometria: GeometriaSlupa; pelzanie: number; skrocenie: SkrocenieSlupa; zestawy: WynikZestawu[]; miarodajny: number; sprawdzenia: SprawdzenieZeZrodlem[] } {
  const konteksty = { trwala: przygotuj(dane, 'trwala', g), wyjatkowa: przygotuj(dane, 'wyjatkowa', g) };
  const zestawy = dane.zestawy.map((z) => policzZestaw(konteksty[z.sytuacja], z));
  const najgorszy = (f: (z: WynikZestawu) => number) => zestawy.reduce((naj, z, i) => (f(z) > f(zestawy[naj]!) ? i : naj), 0);
  const nosnosc = (id: string, nazwa: string, punkt: string, f: (z: WynikZestawu) => { wartosc: number; granica: number; wytezenie: number }, opis: { dobrze: string; zle: string }): Sprawdzenie => {
    const z = zestawy[najgorszy((q) => f(q).wytezenie)]!;
    return sprawdzenie({ id, nazwa, grupa: 'nosnosc', punkt, warunek: 'max', jednostka: 'kNm', x: null, ...f(z), opis, ...(z.zestaw.sytuacja === 'wyjatkowa' && { sytuacja: 'wyjatkowa' }) });
  };
  const wKierunku = (kierunek: Plaszczyzna) => (z: WynikZestawu) => ({ wartosc: Math.abs(z.kierunki[kierunek].MEd), granica: Math.abs(z.kierunki[kierunek].MRd), wytezenie: z.kierunki[kierunek].wytezenie });
  const zN = zestawy[najgorszy((z) => z.sila)]!;
  const rysy = zestawy.flatMap((z) => (z.rysa ? [z.rysa] : []));

  const skrocenie = skrocenieSlupa(dane, g, konteksty.trwala.fi, rysy.map((r) => r.sily));

  const RADA = 'Dodaj pręty, powiększ przekrój albo weź mocniejszy beton.';
  return {
    geometria: g, pelzanie: konteksty.trwala.fi, skrocenie, zestawy, miarodajny: najgorszy((z) => z.wytezenie),
    sprawdzenia: wgNormy('EC2-1-1:2008', [
      sprawdzenie({
        id: 'silaSlupa', nazwa: 'Siła podłużna', grupa: 'nosnosc', punkt: '6.1(5)', warunek: 'max', jednostka: 'kN', x: null, wartosc: Math.abs(zN.zestaw.N), granica: Math.abs(zN.zestaw.N) / Math.max(zN.sila, 1e-12), wytezenie: zN.sila,
        opis: { dobrze: 'Przekrój przenosi samą siłę.', zle: `Sama siła jest większa, niż przeniesie przekrój. ${RADA}` },
      }),
      ...KIERUNKI.map((q) => nosnosc(`zginanieSlupa-${q}`, `Zginanie ${dane.kierunki[q].nazwa}`, '6.1, 5.8.8', wKierunku(q), {
        dobrze: 'Punkt z siłą i momentem leży wewnątrz krzywej nośności.', zle: `Punkt z siłą i momentem wychodzi poza krzywą nośności. ${RADA}`,
      })),
      nosnosc('zginanieUkosneSlupa', 'Zginanie w obu kierunkach naraz', '5.8.9, 6.1', (z) => ({ wartosc: Math.hypot(z.ukosne.MEd.pion, z.ukosne.MEd.bok), granica: z.ukosne.MRdUkosny, wytezenie: z.ukosne.wytezenie }), {
        dobrze: 'Naroże słupa też wytrzymuje.', zle: `Oba momenty naraz są za duże dla naroża słupa. ${RADA}`,
      }),
      ...KIERUNKI.map((q) => ({
        ...nosnosc(`scinanieSlupa-${q}`, `Ścinanie ${kierunekSily(dane.kierunki[q].nazwa)}`, '6.2', (z) => { const s = z.scinanie[q]; return { wartosc: s.VEd, granica: s.VRd, wytezenie: stosunek(s.VEd, s.VRd) }; }, {
          dobrze: 'Beton ze strzemionami przenosi siłę poprzeczną.', zle: 'Siła poprzeczna jest za duża. Zagęść strzemiona, weź grubsze albo powiększ przekrój.',
        }), jednostka: 'kN',
      })),
      ...(zestawy.some((z) => z.skrecanie) ? [{
        ...nosnosc('skrecanieSlupa', 'Skręcanie razem ze ścinaniem i zginaniem', '6.3.2', ({ skrecanie }) => ({ wartosc: skrecanie?.wytezenie ?? 0, granica: 1, wytezenie: skrecanie?.wytezenie ?? 0 }), {
          dobrze: 'Słup przenosi skręcanie razem z pozostałymi siłami.', zle: 'Skręcanie z pozostałymi siłami to za dużo. Zagęść strzemiona, dodaj pręty albo powiększ przekrój.',
        }), jednostka: '',
      }] : []),
      sprawdzenieRysy(rysy, dane.parametry.wMax),
      sprawdzenieSkrocenia(skrocenie),
      ...warunkiKonstrukcyjne(dane, g, Math.max(...dane.zestawy.map((z) => z.N))),
      ...(dane.odpornosc === undefined ? [] : [ogienSlupa(slupWOgniu(dane, g, zestawy, dane.odpornosc))]),
    ]),
  };
}

function sprawdzenieRysy(rysy: readonly RysaSlupa[], wMax: number): Sprawdzenie {
  const wspolne = { id: 'rysySlupa', nazwa: 'Szerokość rys', grupa: 'uzytkowalnosc', warunek: 'max', jednostka: 'mm', x: null } as const;

  const [pierwsza, ...reszta] = rysy;

  if (!pierwsza) return nieDotyczy({ ...wspolne, punkt: '7.3.4 (7.8)', opis: 'Są tylko obciążenia wyjątkowe, a rysy liczy się od zwykłych.' });

  const { w, sciana } = reszta.reduce((a, b) => (b.w > a.w ? b : a), pierwsza);

  return sprawdzenie({
    ...wspolne, punkt: '7.3.4 (7.8), tabl. 7.1N', wartosc: w, granica: wMax,
    opis: { dobrze: sciana === null ? 'Pręty są ściskane, więc słup nie ma rys.' : 'Rysy są wąskie, więc wilgoć nie dojdzie do prętów.', zle: 'Rysy są za szerokie. Dodaj pręty po rozciąganej stronie, weź cieńsze albo powiększ przekrój.' },
  });
}

export function rysujeSieZaBardzo(dane: DaneSlupa, g: GeometriaSlupa): boolean {
  const k = przygotuj(dane, 'trwala', g);

  return dane.zestawy.some((zestaw) => {
    if (zestaw.sytuacja === 'wyjatkowa') return false;

    const [pion, bok] = [momentyKierunku(k, 'pion', dane.kierunki.pion, zestaw, zestaw.prawieStale), momentyKierunku(k, 'bok', dane.kierunki.bok, zestaw, zestaw.prawieStale)];

    return sprawdzenieRysy([k.rysa(silyDlugotrwale(dane, zestaw, { pion, bok }))], dane.parametry.wMax).status === 'przekroczone';
  });
}

const sprawdzenieSkrocenia = ({ skrocenie, granica }: SkrocenieSlupa): Sprawdzenie => sprawdzenie({
  id: 'skrocenieSlupa', nazwa: 'Skrócenie po latach', grupa: 'uzytkowalnosc', punkt: '3.1.4(6), 7.4.3(5)', warunek: 'max', jednostka: 'mm', x: null, wartosc: skrocenie, granica,
  opis: {
    dobrze: 'Strop na tym słupie nie przekosi się bardziej, niż wolno przy nierównym osiadaniu. Granica 1/500 wysokości to przyjęcie, bo norma jej nie podaje.',
    zle: 'Słup skróci się tak bardzo, że może popękać to, co na nim stoi. Powiększ przekrój. Granica 1/500 wysokości to przyjęcie, bo norma jej nie podaje.',
  },
});

/** @param dane co najmniej jeden zestaw sił */
export function policzSlup(dane: DaneSlupa): WynikSlupa {
  const ocena = ocenSlup(dane);
  const m = materialySlupa(dane, dane.zestawy.some((z) => z.sytuacja === 'trwala') ? 'trwala' : 'wyjatkowa');
  const { geometria: g } = ocena;
  const uwagi: Uwaga[] = [];
  if (dane.l < (3 * Math.max(g.h, g.b)) / 1e3) uwagi.push({ poziom: 'ostrzezenie', pole: '', tresc: 'Słup jest niższy niż trzy szerokości przekroju, więc 5.3.1(7) nie nazywa go już słupem. Siły idą w nim inaczej, niż zakładają te wzory.' });
  const smuklosc = Math.max(...ocena.zestawy.flatMap((z) => KIERUNKI.map((q) => z.kierunki[q].smuklosc.lambda)));
  if (smuklosc > 100 && dane.opcje.metoda === 'krzywizna') uwagi.push({ poziom: 'informacja', pole: '', tresc: `Smukłość ${pl(smuklosc)} jest bardzo duża. Porównaj obie metody drugiego rzędu, bo w takim słupie potrafią się różnić.` });
  return { ...ocena, krzywe: { pion: krzywaMN(g, m, 'pion'), bok: krzywaMN(g, m, 'bok') }, uwagi };
}

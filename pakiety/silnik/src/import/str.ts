/**
 * Plik tekstowy `.str` z Robota, sama składnia: węzły, pręty, podpory, zwolnienia, przekroje i obciążenia tak, jak stoją w pliku.
 * Co z tego wynika dla belki, rozstrzyga `z-robota.ts`.
 *
 * Format nie ma publicznego opisu. Czytnik powstał z przykładów dostępnych w sieci (docs/ROZNICA.md) i rozumie słowa po polsku, angielsku
 * i francusku. Robot rozpoznaje słowo po pierwszych literach, zapisanych wielkimi, np. `WĘZły`, `NODes`, `NOEuds`. Średnik zaczyna komentarz.
 * Linii, której nie zna, nie zgaduje: oddaje ją z numerem i powodem.
 */
import { naLiczbe, uprosc, type Niezrozumiany } from './typy.ts';

export type RuchRobota = 'UX' | 'UY' | 'UZ' | 'RX' | 'RY' | 'RZ';

export interface WezelStr { nr: number; x: number; y: number; z: number; linia: number }
export interface PretStr { nr: number; poczatek: number; koniec: number; linia: number }
export interface PrzekrojStr { prety: number[]; nazwa: string; material: string; linia: number }
export interface PodporaStr {
  wezly: number[];
  /** Ruchy, które podpora ZOSTAWIA. Pusta lista to utwierdzenie. Tak zapisuje to Robot, choć łatwo wziąć je za zablokowane. */
  wolne: RuchRobota[];
  /** Sprężystość w tych kierunkach, kN/m i kNm/rad. */
  sprezyste: Partial<Record<RuchRobota, number>>;
  linia: number;
}
export interface ZwolnienieStr { prety: number[]; koniec: 'poczatek' | 'koniec'; ruchy: RuchRobota[]; linia: number }

/** Obciążenie w układzie globalnym albo lokalnym pręta. Siły w kN, momenty w kNm, obciążenie rozłożone w kN/m, położenia jak w pliku. */
export type ObciazenieStr = { linia: number } & (
  | { rodzaj: 'ciezar'; prety: number[]; razy: number }
  | { rodzaj: 'wezel'; wezly: number[]; sily: Partial<Record<string, number>> }
  | { rodzaj: 'sila'; prety: number[]; sily: Partial<Record<string, number>>; x: number; wzgledne: boolean; lokalne: boolean }
  /** Jeden punkt to obciążenie równomierne na całym pręcie. */
  | { rodzaj: 'rozlozone'; prety: number[]; punkty: { x: number; sily: Partial<Record<string, number>> }[]; wzgledne: boolean; lokalne: boolean }
  | { rodzaj: 'temperatura'; prety: number[]; stopnie: Partial<Record<'TX' | 'TY' | 'TZ', number>> }
  | { rodzaj: 'ruchPodpory'; wezly: number[]; ruch: Partial<Record<RuchRobota, number>> }
);
export interface PrzypadekStr { nr: number; nazwa: string; obciazenia: ObciazenieStr[]; linia: number }
export interface KombinacjaStr { nr: number; nazwa: string; skladniki: { przypadek: number; razy: number }[]; linia: number }

export interface ModelStr {
  plaski: boolean;
  kratownica: boolean;
  /** Ile metrów i kiloniutonów ma jednostka z pliku. Wszystkie liczby w modelu są już przeliczone. */
  jednostki: { dlugosc: number; sila: number };
  wezly: WezelStr[];
  prety: PretStr[];
  przekroje: PrzekrojStr[];
  podpory: PodporaStr[];
  zwolnienia: ZwolnienieStr[];
  przypadki: PrzypadekStr[];
  kombinacje: KombinacjaStr[];
  niezrozumiane: Niezrozumiany[];
}

type Sekcja = 'naglowek' | 'jednostki' | 'wezly' | 'prety' | 'przekroje' | 'podpory' | 'zwolnienia' | 'obciazenia' | 'kombinacja' | 'pomijana';

/** Najkrótszy zapis słowa, które otwiera część pliku. Kolejność ma znaczenie tylko tam, gdzie jedno zaczyna się od drugiego. */
const SEKCJE: readonly (readonly [string, Sekcja | 'koniec' | 'rama' | 'numeracja'])[] = [
  ['WEZ', 'wezly'], ['NOD', 'wezly'], ['NOE', 'wezly'],
  ['ELE', 'prety'], ['PRE', 'prety'], ['BAR', 'prety'],
  ['CHARG', 'obciazenia'], ['CHA', 'przekroje'], ['PROP', 'przekroje'], ['CAR', 'przekroje'],
  ['POD', 'podpory'], ['SUP', 'podpory'], ['APP', 'podpory'],
  ['ZWO', 'zwolnienia'], ['REL', 'zwolnienia'],
  ['OBC', 'obciazenia'], ['LOA', 'obciazenia'],
  ['JED', 'jednostki'], ['UNI', 'jednostki'],
  ['RAM', 'rama'], ['FRA', 'rama'], ['POR', 'rama'], ['STR', 'rama'], ['KRA', 'rama'], ['TRU', 'rama'], ['TRE', 'rama'], ['KON', 'koniec'], ['END', 'koniec'], ['FIN', 'koniec'], ['NUM', 'numeracja'],
  // Rzeczy, które belki nie dotyczą. Czytnik mówi o nich raz, a nie w każdej linii.
  ['ANA', 'pomijana'], ['RES', 'pomijana'], ['WYN', 'pomijana'], ['MAS', 'pomijana'], ['DYN', 'pomijana'], ['PAN', 'pomijana'], ['GRU', 'pomijana'], ['GRO', 'pomijana'], ['OFF', 'pomijana'],
];
const zaczyna = (slowo: string, ...skroty: string[]) => skroty.some((s) => slowo.startsWith(s));
const RUCHY: readonly RuchRobota[] = ['UX', 'UY', 'UZ', 'RX', 'RY', 'RZ'];

const DLUGOSCI: Record<string, number> = { M: 1, CM: 0.01, MM: 0.001, DM: 0.1, KM: 1000, FT: 0.3048, IN: 0.0254 };
const SILY: Record<string, number> = { N: 1e-3, DAN: 1e-2, KN: 1, MN: 1e3, KG: 9.80665e-3, KGF: 9.80665e-3, T: 9.80665, TF: 9.80665, LB: 4.4482216e-3, KIP: 4.4482216 };

/** null = to nie jest plik z Robota. */
export function czytajStr(tekst: string): ModelStr | null {
  const m: ModelStr = {
    plaski: false, kratownica: false, jednostki: { dlugosc: 1, sila: 1 }, wezly: [], prety: [], przekroje: [], podpory: [], zwolnienia: [], przypadki: [], kombinacje: [], niezrozumiane: [],
  };
  let sekcja: Sekcja = 'naglowek';
  let material = '';
  let przypadek: PrzypadekStr | null = null;
  let kombinacja: KombinacjaStr | null = null;
  let grupa: 'wezly' | 'prety' | 'ciezar' | 'inne' | null = null;
  let znany = false;
  let maJednostki = false;
  /** Pręty z poprzedniej linii, gdy lista była za długa i obciążenie stoi dopiero w następnej. */
  let zaczeta: number[] = [];
  let obcyNaglowek: Niezrozumiany | null = null;

  const linie = tekst.split(/\r\n|\r|\n/);
  for (let i = 0; i < linie.length; i++) {
    const surowa = linie[i]!;
    const linia = i + 1;
    const nieRozumiem = (powod: string) => m.niezrozumiane.push({ linia, tekst: surowa.trim().slice(0, 200), powod });
    const t = surowa.split(';')[0]!.trim();
    if (t === '') continue;
    if (/^ROBOT\s*97$/i.test(t)) { znany = true; continue; }
    const slowa = t.split(/\s+/);
    const pierwsze = uprosc(slowa[0]!);
    const [d, F] = [m.jednostki.dlugosc, m.jednostki.sila];

    // ---- liczniki z nagłówka: „NODes 4 ELEments 3”
    if (slowa.length >= 4 && zaczyna(pierwsze, 'NOD', 'WEZ', 'NOE') && /^\d+$/.test(slowa[1]!) && zaczyna(uprosc(slowa[2]!), 'ELE', 'PRE', 'BAR')) continue;

    if (sekcja === 'jednostki' && t.includes('=')) {
      for (const [, klucz, wartosc] of t.matchAll(/([^\s=]+)\s*=\s*([^\s=]+)/g)) {
        const [k, w] = [uprosc(klucz!), uprosc(wartosc!)];
        if (zaczyna(k, 'LEN', 'DLU', 'LON') && DLUGOSCI[w]) m.jednostki.dlugosc = DLUGOSCI[w];
        else if (zaczyna(k, 'FOR', 'SIL', 'EFF') && SILY[w]) m.jednostki.sila = SILY[w];
        else nieRozumiem(`Nie znam jednostki „${wartosc}”.`);
      }
      maJednostki = true;
      continue;
    }

    // ---- przypadki i kombinacje
    if (zaczyna(pierwsze, 'PRZ', 'CAS')) {
      const { nr, nazwa } = numerINazwa(slowa.slice(1));
      if (!Number.isFinite(nr)) { nieRozumiem('Przypadek obciążenia nie ma numeru.'); continue; }
      m.przypadki.push((przypadek = { nr, nazwa, obciazenia: [], linia }));
      [sekcja, grupa, zaczeta, kombinacja] = ['obciazenia', null, [], null];
      continue;
    }
    if (zaczyna(pierwsze, 'KOM', 'COM')) {
      const { nr, nazwa } = numerINazwa(slowa.slice(1));
      if (!Number.isFinite(nr)) { nieRozumiem('Kombinacja nie ma numeru.'); continue; }
      m.kombinacje.push((kombinacja = { nr, nazwa, skladniki: [], linia }));
      [sekcja, przypadek] = ['kombinacja', null];
      continue;
    }
    if (sekcja === 'kombinacja' && kombinacja) {
      const liczby = slowa.map(naLiczbe);
      if (liczby.length % 2 === 0 && liczby.every(Number.isFinite)) for (let k = 0; k < liczby.length; k += 2) kombinacja.skladniki.push({ przypadek: liczby[k]!, razy: liczby[k + 1]! });
      else if (!/^[A-Z]{2,4}$/.test(pierwsze) && !SEKCJE.some(([s]) => pierwsze.startsWith(s))) nieRozumiem('Spodziewam się par: numer przypadku i mnożnik.');
      if (liczby.every(Number.isFinite) || /^(?:ULS|SLS|ALS|SGN|SGU|ELU|ELS|ACC|WYJ)/.test(pierwsze)) continue;
    }

    // ---- w przypadku obciążenia słowa „ELEmenty” i „WĘZły” mówią, na co działa to, co niżej
    if (sekcja === 'obciazenia' && przypadek && !/^\d/.test(t)) {
      const nowa = zaczyna(pierwsze, 'ELE', 'PRE', 'BAR') ? 'prety' : zaczyna(pierwsze, 'WEZ', 'NOD', 'NOE') ? 'wezly' : zaczyna(pierwsze, 'CIE', 'SEL', 'POI') ? 'ciezar' : null;
      if (nowa) {
        [grupa, zaczeta] = [nowa, []];
        // Bez listy prętów ciężar własny dotyczy całej konstrukcji. Gdy lista jest, stoi w następnej linii.
        const dalej = linie.slice(i + 1).find((l) => l.split(';')[0]!.trim() !== '');
        if (nowa === 'ciezar' && !/^\s*\d/.test(dalej ?? '')) przypadek.obciazenia.push({ rodzaj: 'ciezar', prety: [], razy: 1, linia });
        continue;
      }
    }

    const klucz = !/^\d/.test(t) && !t.startsWith('"') ? SEKCJE.find(([s]) => pierwsze.startsWith(s))?.[1] : undefined;
    if (klucz === 'koniec') break;
    if (klucz === 'rama') {
      m.plaski = slowa.slice(1).some((s) => zaczyna(uprosc(s), 'PLA'));
      m.kratownica = zaczyna(pierwsze, 'KRA', 'TRU', 'TRE');
      znany = true;
      continue;
    }
    if (klucz === 'numeracja') continue;
    // „ZWOlnienia” otwierają część, a niżej każda linia zaczyna się od „ELEmenty 3 POCzątek RY”.
    if (klucz && !(sekcja === 'zwolnienia' && klucz === 'prety')) {
      if (klucz === 'pomijana') nieRozumiem(`Tej części pliku nie czytam, bo nie dotyczy belki: „${slowa[0]}”.`);
      [sekcja, grupa, zaczeta] = [klucz, null, []];
      if (klucz !== 'obciazenia') przypadek = null;
      continue;
    }

    switch (sekcja) {
      case 'wezly': {
        const v = slowa.map(naLiczbe);
        // W ramie płaskiej druga współrzędna to wysokość.
        if (v.length === (m.plaski ? 3 : 4) && v.every(Number.isFinite)) m.wezly.push({ nr: v[0]!, x: v[1]! * d, y: m.plaski ? 0 : v[2]! * d, z: v.at(-1)! * d, linia });
        else if (!m.plaski && v.length === 3 && v.every(Number.isFinite)) m.wezly.push({ nr: v[0]!, x: v[1]! * d, y: 0, z: v[2]! * d, linia });
        else nieRozumiem(`Węzeł to numer i ${m.plaski ? 'dwie współrzędne' : 'trzy współrzędne'}.`);
        break;
      }
      case 'prety': {
        const v = slowa.map(naLiczbe);
        if (v.length === 3 && v.every(Number.isInteger)) m.prety.push({ nr: v[0]!, poczatek: v[1]!, koniec: v[2]!, linia });
        else nieRozumiem(v.length > 3 && v.every(Number.isInteger) ? 'To element powierzchniowy, a nie pręt.' : 'Pręt to numer i dwa węzły.');
        break;
      }
      case 'przekroje': {
        if (t.startsWith('"')) { material = t.replaceAll('"', '').trim(); break; }
        const { numery, reszta } = lista(slowa);
        if (numery.length === 0) nieRozumiem('Spodziewam się numerów prętów i nazwy przekroju.');
        else if (reszta.length === 0) zaczeta.push(...numery);
        else { m.przekroje.push({ prety: [...zaczeta, ...numery], nazwa: reszta.join(' '), material, linia }); zaczeta = []; }
        break;
      }
      case 'podpory': {
        const { numery, reszta } = lista(slowa);
        const p: PodporaStr = { wezly: [...zaczeta, ...numery], wolne: [], sprezyste: {}, linia };
        zaczeta = [];
        const obce: string[] = [];
        for (const s of reszta) {
          const u = uprosc(s).replace(/,$/, '');
          const sprezyna = /^([KH])([XYZ])=(.+)$/.exec(u);
          const v = sprezyna ? naLiczbe(sprezyna[3]!) : NaN;
          if (RUCHY.includes(u as RuchRobota)) p.wolne.push(u as RuchRobota);
          else if (sprezyna && v > 0) p.sprezyste[`${sprezyna[1] === 'K' ? 'U' : 'R'}${sprezyna[2]!}` as RuchRobota] = sprezyna[1] === 'K' ? (v * F) / d : v * F * d;
          else obce.push(s);
        }
        if (p.wezly.length === 0) nieRozumiem('Podpora nie ma numeru węzła.');
        else {
          m.podpory.push(p);
          if (obce.length > 0) nieRozumiem(`Przy podporze nie znam „${obce.join(' ')}”. Resztę linii przyjąłem.`);
        }
        break;
      }
      case 'zwolnienia': {
        const { numery, reszta } = lista(zaczyna(pierwsze, 'ELE', 'PRE', 'BAR') ? [...(/\d/.exec(slowa[0]!) ? [slowa[0]!.replace(/^\D+/, '')] : []), ...slowa.slice(1)] : slowa);
        let koniec: ZwolnienieStr['koniec'] | null = null;
        const zebrane: Record<ZwolnienieStr['koniec'], RuchRobota[]> = { poczatek: [], koniec: [] };
        const obce: string[] = [];
        for (const s of reszta) {
          const u = uprosc(s).replace(/,$/, '');
          if (zaczyna(u, 'POC', 'ORI')) koniec = 'poczatek';
          else if (zaczyna(u, 'KON', 'END', 'EXT', 'FIN')) koniec = 'koniec';
          else if (koniec && RUCHY.includes(u as RuchRobota)) zebrane[koniec].push(u as RuchRobota);
          else obce.push(s);
        }
        if (numery.length === 0 || (zebrane.poczatek.length === 0 && zebrane.koniec.length === 0)) nieRozumiem('Zwolnienie to numery prętów, „początek” albo „koniec” i uwolnione ruchy.');
        else {
          for (const k of ['poczatek', 'koniec'] as const) if (zebrane[k].length > 0) m.zwolnienia.push({ prety: numery, koniec: k, ruchy: zebrane[k], linia });
          if (obce.length > 0) nieRozumiem(`Przy zwolnieniu nie znam „${obce.join(' ')}”. Resztę linii przyjąłem.`);
        }
        break;
      }
      case 'obciazenia': {
        if (!przypadek) { nieRozumiem('Obciążenie stoi przed pierwszym przypadkiem.'); break; }
        if (!/^\d/.test(t)) {
          grupa = 'inne';
          obcyNaglowek = { linia, tekst: surowa.trim().slice(0, 200), powod: `Tego rodzaju obciążenia nie znam: „${slowa[0]}”.` };
          break;
        }
        const { numery, reszta } = lista(slowa);
        const zWartosci = temperaturaAlboRuch([...zaczeta, ...numery], reszta, { linia, d });

        if (zWartosci) {
          przypadek.obciazenia.push(zWartosci);
          zaczeta = [];
          break;
        }

        if (grupa === 'inne' && obcyNaglowek) {
          m.niezrozumiane.push(obcyNaglowek);
          obcyNaglowek = null;
        }

        if (grupa === 'inne' || grupa === null) { nieRozumiem('Nie wiem, czy to obciążenie węzłów, czy prętów.'); break; }
        const wszystkie = [...zaczeta, ...numery];
        if (reszta.length === 0 && grupa !== 'ciezar') { zaczeta = wszystkie; break; }
        zaczeta = [];
        const o = obciazenie(grupa, wszystkie, reszta, { linia, d, F });
        if (typeof o === 'string') nieRozumiem(o);
        else przypadek.obciazenia.push(...o);
        break;
      }
      case 'naglowek':
      case 'jednostki':
      case 'kombinacja':
      case 'pomijana':
        nieRozumiem('Nie znam tego słowa.');
    }
  }
  if (!znany && m.wezly.length === 0) return null;
  if (!maJednostki && m.wezly.length > 0) m.niezrozumiane.push({ linia: 0, tekst: '', powod: 'Plik nie podaje jednostek. Przyjąłem metry i kiloniutony.' });
  return m;
}

function numerINazwa(slowa: readonly string[]): { nr: number; nazwa: string } {
  const bez = slowa.filter((s) => s !== '#').map((s, i) => (i === 0 ? s.replace(/^#/, '') : s));
  return { nr: naLiczbe(bez[0] ?? ''), nazwa: bez.slice(1).join(' ') };
}

/** `1 2 3`, `1do4`, `8to29By3`, `6DO10K2`, `4P3K2` i `1do58 BEZ 44 49`. Lista kończy się na pierwszym słowie, które nią nie jest. */
export function lista(slowa: readonly string[]): { numery: number[]; reszta: string[] } {
  const numery: number[] = [];
  let bez = false;
  let k = 0;
  for (; k < slowa.length; k++) {
    const s = uprosc(slowa[k]!).replace(/,$/, '');
    if (/^(?:BEZ|EXC|SAUF)/.test(s) && numery.length > 0) { bez = true; continue; }
    const zakres = /^(\d+)(?:DO|TO|A)(\d+)(?:(?:K|BY|PAS|P)(\d+))?$/.exec(s);
    const powtorz = /^(\d+)[PR](\d+)(?:K(\d+))?$/.exec(s);
    let nowe: number[];
    if (/^\d+$/.test(s)) nowe = [Number(s)];
    else if (zakres) {
      const [od, doo, krok] = [Number(zakres[1]), Number(zakres[2]), Math.max(1, Number(zakres[3] ?? 1))];
      if (doo < od || (doo - od) / krok > 100_000) break;
      nowe = Array.from({ length: Math.floor((doo - od) / krok) + 1 }, (_, i) => od + i * krok);
    } else if (powtorz) nowe = Array.from({ length: Math.min(Number(powtorz[2]), 100_000) + 1 }, (_, i) => Number(powtorz[1]) + i * Number(powtorz[3] ?? 1));
    else break;
    if (bez) for (const n of nowe) { const i = numery.indexOf(n); if (i >= 0) numery.splice(i, 1); }
    else numery.push(...nowe);
  }
  return { numery, reszta: slowa.slice(k) };
}

const TEMPERATURA = /^T([XYZ]?)=(.+)$/;

const RUCH_PODPORY = /^([UR][XYZ])=(.+)$/;

function temperaturaAlboRuch(numery: readonly number[], slowa: readonly string[], { linia, d }: { linia: number; d: number }): ObciazenieStr | null {
  if (numery.length === 0 || slowa.length === 0) return null;
  const stopnie: Partial<Record<'TX' | 'TY' | 'TZ', number>> = {};
  const ruch: Partial<Record<RuchRobota, number>> = {};

  for (const s of slowa.map(uprosc)) {
    const [t, r] = [TEMPERATURA.exec(s), RUCH_PODPORY.exec(s)];
    const v = naLiczbe(t?.[2] ?? r?.[2] ?? '');

    if (!Number.isFinite(v)) return null;

    if (t) stopnie[`T${t[1] || 'X'}` as 'TX'] = v;
    else if (r) ruch[r[1] as RuchRobota] = r[1]!.startsWith('U') ? v * d : v;
  }

  const [ileStopni, ileRuchow] = [Object.keys(stopnie).length, Object.keys(ruch).length];

  if (ileStopni > 0 && ileRuchow > 0) return null;

  return ileStopni > 0 ? { rodzaj: 'temperatura', prety: [...numery], stopnie, linia } : { rodzaj: 'ruchPodpory', wezly: [...numery], ruch, linia };
}

/** Jedna linia obciążenia. Tekst = powód, dla którego jej nie rozumiemy. */
function obciazenie(grupa: 'wezly' | 'prety' | 'ciezar', numery: number[], slowa: readonly string[], { linia, d, F }: { linia: number; d: number; F: number }): ObciazenieStr[] | string {
  if (numery.length === 0) return 'Obciążenie nie ma listy prętów ani węzłów.';
  if (grupa === 'ciezar') {
    let razy = 1;
    for (const s of slowa.map(uprosc)) {
      const wsp = /^(?:COE|WSP)[A-Z.]*=(.+)$/.exec(s);
      if (wsp && Number.isFinite(naLiczbe(wsp[1]!))) razy *= naLiczbe(wsp[1]!);
      else if (zaczyna(s, 'PLU')) razy = -razy;
      else if (!/^P?Z$/.test(s) && !zaczyna(s, 'MIN', 'MOI')) return `Ciężar własny umiem tylko w pionie, a tu jest „${s}”.`;
    }
    return [{ rodzaj: 'ciezar', prety: numery, razy, linia }];
  }
  let [wzgledne, lokalne] = [false, false];
  const punkty: { x: number | null; sily: Partial<Record<string, number>> }[] = [{ x: null, sily: {} }];
  let doKonca = false;
  for (const s of slowa.map(uprosc)) {
    const para = /^([A-Z]+)=(.+)$/.exec(s);
    if (!para) {
      if (zaczyna(s, 'REL', 'WZG')) wzgledne = true;
      else if (zaczyna(s, 'LOC', 'LOK')) lokalne = true;
      else if (zaczyna(s, 'TIL', 'DO', 'JUS')) { doKonca = true; punkty.push({ x: null, sily: {} }); }
      else if (!zaczyna(s, 'ABS', 'BEZW', 'GLO')) return `Przy obciążeniu nie znam „${s}”.`;
      continue;
    }
    const [, k, w] = para;
    const v = naLiczbe(w!);
    if (!Number.isFinite(v)) return `„${w}” to nie jest liczba.`;
    // Kolejny X po wpisanych siłach to następny punkt tego samego obciążenia.
    if (k === 'X') {
      if (punkty.at(-1)!.x !== null || Object.keys(punkty.at(-1)!.sily).length > 0) punkty.push({ x: v, sily: {} });
      else punkty.at(-1)!.x = v;
    } else if (/^(?:F[XYZ]|P[XYZ]|M[XYZ]|C[XYZ])$/.test(k!)) punkty.at(-1)!.sily[k!] = v * (k![0] === 'F' ? F : k![0] === 'P' ? F / d : F * d);
    else if (/^(?:BE|GA|AL|DY|DZ|ALPHA|BETA|GAMMA)$/.test(k!) && v === 0) continue;
    else return `Przy obciążeniu nie znam „${k}=”.`;
  }
  // W „1 FZ=-10 X=0.5” położenie stoi za siłą, więc trafiło do osobnego punktu.
  const zlozone = punkty.reduce<typeof punkty>((s, p) => {
    const poprzedni = s.at(-1);
    if (poprzedni && poprzedni.x === null && Object.keys(p.sily).length === 0 && p.x !== null) poprzedni.x = p.x;
    else if (p.x !== null || Object.keys(p.sily).length > 0) s.push({ ...p });
    return s;
  }, []);
  const skala = wzgledne ? 1 : d;
  const rodzaje = new Set(zlozone.flatMap((p) => Object.keys(p.sily).map((k) => k[0])));
  if (rodzaje.size === 0) return 'W tej linii nie ma żadnej siły.';
  if (grupa === 'wezly') {
    if ([...rodzaje].some((r) => r === 'P') || zlozone.length > 1) return 'W węźle może stać tylko siła albo moment.';
    // Momenty w węźle zapisuje się jako MX, a przy pręcie jako CX.
    return [{ rodzaj: 'wezel', wezly: numery, linia, sily: Object.fromEntries(Object.entries(zlozone[0]!.sily).map(([k, v]) => [k.replace('C', 'M'), v])) }];
  }
  if (rodzaje.has('P')) {
    if (rodzaje.size > 1) return 'Siła i obciążenie rozłożone stoją w jednej linii.';
    if (zlozone.length > 1 && !doKonca) return 'Obciążenie zmienne na długości nie ma słowa „do”.';
    return [{ rodzaj: 'rozlozone', prety: numery, punkty: zlozone.map((p) => ({ x: (p.x ?? 0) * skala, sily: p.sily })), wzgledne, lokalne, linia }];
  }
  if (doKonca) return 'Momentu rozłożonego nie umiem przenieść.';
  if (zlozone.some((p) => p.x === null)) return 'Siła na pręcie nie ma położenia X.';
  return zlozone.map((p) => ({ rodzaj: 'sila', prety: numery, sily: Object.fromEntries(Object.entries(p.sily).map(([k, v]) => [k.replace('C', 'M'), v])), x: p.x! * skala, wzgledne, lokalne, linia }));
}

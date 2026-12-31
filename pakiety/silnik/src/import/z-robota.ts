/** Belka z modelu wczytanego z Robota: ciągi prętów leżące w jednej prostej i zamiana wybranego ciągu na projekt. */
import { nowyProjekt } from '../domyslne.ts';
import { przegubNadPodpora, type Podpora, type PrzegubBelki, type Wiez } from '../podpory.ts';
import { KLASY_BETONU, zProjekt, type IdOddzialywania, type KlasaBetonu, type Obciazenie, type Projekt, type Przekroj } from '../schemat.ts';
import type { Uwaga } from '../wyniki.ts';
import { zaokraglijX } from '../model.ts';
import type { ModelStr, RuchRobota } from './str.ts';
import { naLiczbe, uprosc, type Wczytane } from './typy.ts';
import { doCyfr, plKrotko } from '../zapis.ts';

export interface CiagPretow {
  /** Od lewej. `odwrocony` = pręt biegnie w pliku w przeciwną stronę. */
  prety: { nr: number; od: number; do: number; odwrocony: boolean }[];
  wezly: { nr: number; x: number }[];
  dlugosc: number;
  /** Kierunek w rzucie z góry, długości 1. */
  kierunek: readonly [number, number];
  /** Wysokość nad zerem, m. */
  poziom: number;
  /** Węzły, w których coś trzyma belkę: podpora albo inny pręt. */
  oparcia: number[];
}

const BLISKO = 1e-3;

/** Poziome proste odcinki konstrukcji, od najdłuższego. Pręty ukośne i pionowe nie są belką, więc ich tu nie ma. */
export function ciagiPretow(m: ModelStr): CiagPretow[] {
  const wezel = new Map(m.wezly.map((w) => [w.nr, w]));
  const przyWezle = new Map<number, number[]>();
  const poziome = new Map<number, { a: number; b: number; e: [number, number]; L: number }>();
  for (const p of m.prety) {
    const [a, b] = [wezel.get(p.poczatek), wezel.get(p.koniec)];
    for (const w of [p.poczatek, p.koniec]) przyWezle.set(w, [...(przyWezle.get(w) ?? []), p.nr]);
    if (!a || !b) continue;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const L = Math.hypot(dx, dy);
    if (L > BLISKO && Math.abs(b.z - a.z) < BLISKO * L) poziome.set(p.nr, { a: a.nr, b: b.nr, e: [dx / L, dy / L], L });
  }
  const uzyte = new Set<number>();
  const podparte = new Set(m.podpory.flatMap((p) => p.wezly));
  const ciagi: CiagPretow[] = [];
  for (const [nr, start] of poziome) {
    if (uzyte.has(nr)) continue;
    // Belkę czytamy od lewej, a tę wzdłuż drugiej osi od mniejszego y.
    const [ex, ey] = start.e;
    const wPrawo = ex > BLISKO || (Math.abs(ex) <= BLISKO && ey > 0);
    const kierunek: [number, number] = wPrawo ? [ex, ey] : [-ex, -ey];
    const nastepny = (w: number, znak: 1 | -1): number | undefined => (przyWezle.get(w) ?? []).find((q) => {
      const p = poziome.get(q);
      if (!p || uzyte.has(q)) return false;
      const zgodny = p.e[0] * kierunek[0] + p.e[1] * kierunek[1];
      // Następny pręt leży na tej samej prostej i zaczyna się tam, gdzie kończy się ten.
      return Math.abs(Math.abs(zgodny) - 1) < 1e-6 && ((zgodny > 0) === (znak > 0) ? p.a : p.b) === w;
    });
    uzyte.add(nr);
    const kolejne = [{ nr, odwrocony: !wPrawo }];
    let [lewy, prawy] = wPrawo ? [start.a, start.b] : [start.b, start.a];
    for (const znak of [1, -1] as const) {
      for (let q = nastepny(znak > 0 ? prawy : lewy, znak); q !== undefined; q = nastepny(znak > 0 ? prawy : lewy, znak)) {
        uzyte.add(q);
        const p = poziome.get(q)!;
        const odwrocony = p.e[0] * kierunek[0] + p.e[1] * kierunek[1] < 0;
        if (znak > 0) { kolejne.push({ nr: q, odwrocony }); prawy = odwrocony ? p.a : p.b; }
        else { kolejne.unshift({ nr: q, odwrocony }); lewy = odwrocony ? p.b : p.a; }
      }
    }
    let x = 0;
    const wezly = [{ nr: lewy, x: 0 }];
    const prety = kolejne.map(({ nr: q, odwrocony }) => {
      const p = poziome.get(q)!;
      const od = x;
      x = zaokraglijX(x + p.L);
      wezly.push({ nr: odwrocony ? p.a : p.b, x });
      return { nr: q, od, do: x, odwrocony };
    });
    const moje = new Set(prety.map((p) => p.nr));
    const oparcia = wezly.map((w) => w.nr).filter((w) => podparte.has(w) || przyWezle.get(w)!.some((q) => !moje.has(q)));
    ciagi.push({ prety, wezly, dlugosc: x, kierunek, poziom: wezel.get(lewy)!.z, oparcia });
  }
  return ciagi.sort((a, b) => b.dlugosc - a.dlugosc);
}

/** Rodzaj oddziaływania z nazwy przypadku. null = nazwa nic nie mówi i trzeba zapytać. Robot sam nazywa je STA1, EKSP1, SN1 albo WIATR1. */
export function dzialanieZNazwy(nazwa: string): IdOddzialywania | null {
  const n = uprosc(nazwa);
  if (/^(?:STA|CW|CIE|G(?![A-Z])|DL|DEAD|PERM|PP|POIDS)/.test(n)) return 'G';
  if (/^(?:SN|SNIEG|SNOW|NEIGE)/.test(n)) return 'snieg';
  if (/^(?:WIA|WIND|VENT)/.test(n)) return 'wiatr';
  if (/^(?:EKS|UZY|Q(?![A-Z])|LL|LIVE|EXPL|ZM)/.test(n)) return 'A';
  if (/^(?:TEMP)/.test(n)) return 'temperatura';

  if (/^(?:WYJ|ACC)/.test(n)) return 'wyjatkowe';
  return null;
}

export const cechyZOpisu = (opis: string): ReadonlyMap<string, number> => new Map([...opis.matchAll(/([A-Z]+)=([^\s]+)/gi)].map(([, k, v]) => [k!.toUpperCase(), naLiczbe(v!)]));

export function prostokatZOpisu(opis: string, metrow: number): { b: number; h: number } | null {
  const [b, h] = ['B', 'H'].map((k) => cechyZOpisu(opis).get(k));
  const wMm = (v: number): number => doCyfr(v * metrow * 1000, 12);

  return b && h ? { b: wMm(b), h: wMm(h) } : null;
}

/** Prostokąt z nazwy takiej jak „B 30x50”. Wymiary mniejsze niż 200 są w centymetrach. null = nazwa nie opisuje prostokąta z betonu. */
export function przekrojZNazwy(nazwa: string, material: string, metrow = 1): Przekroj | null {
  if (/STA|STEEL|ACIER|S\s?(?:235|275|355)/.test(uprosc(material))) return null;
  const zWymiarow = prostokatZOpisu(nazwa, metrow);

  if (zWymiarow) return { ksztalt: 'prostokat', ...zWymiarow };
  const w = /^(?:B|BR|B R|S|C|R|P|RECT|BETON)?\s*_?(\d+(?:[.,]\d+)?)\s*[X*×]\s*(\d+(?:[.,]\d+)?)$/i.exec(uprosc(nazwa).trim());
  if (!w) return null;
  const [b, h] = [w[1]!, w[2]!].map((v) => Number(v.replace(',', '.')));
  const razy = Math.max(b!, h!) < 200 ? 10 : 1;
  return b! * razy >= 80 && h! * razy >= 80 ? { ksztalt: 'prostokat', b: b! * razy, h: h! * razy } : null;
}

const DAWNE_KLASY: Record<string, KlasaBetonu> = { B15: 'C12/15', B20: 'C16/20', B25: 'C20/25', B30: 'C25/30', B37: 'C30/37', B45: 'C35/45', B50: 'C40/50', B55: 'C45/55' };
export function betonZNazwy(material: string): KlasaBetonu | null {
  const n = uprosc(material).replace(/\s/g, '');
  return KLASY_BETONU.find((k) => n.includes(k)) ?? DAWNE_KLASY[/B\d\d/.exec(n)?.[0] ?? ''] ?? null;
}

/** @param dzialania rodzaj oddziaływania każdego przypadku. Bez niego przypadek jest pomijany i mówi o tym uwaga */
export function belkaZRobota(m: ModelStr, ciag: CiagPretow, dzialania: ReadonlyMap<number, IdOddzialywania>, nazwa: string): Wczytane<Projekt> {
  const uwagi: Uwaga[] = [];
  const uwaga = (poziom: Uwaga['poziom'], pole: string, tresc: string) => uwagi.push({ poziom, pole, tresc });
  const nie = (tresc: string): Wczytane<Projekt> => ({ ok: false, uwagi: [...uwagi, { poziom: 'blad', pole: 'belka', tresc }] });
  const L = ciag.dlugosc;
  if (L > 60) return nie(`Ten ciąg ma ${pl(L)} m, a najdłuższa belka, którą liczę, ma 60 m.`);
  const p = nowyProjekt();
  p.nazwa = nazwa.slice(0, 120) || 'Belka z Robota';

  // ---------------------------------------------------------------- podpory

  /** Ruchy z pliku w osiach belki. Belka wzdłuż osi Y obraca się w pionie wokół osi X. */
  const wzdluzY = Math.abs(ciag.kierunek[1]) > Math.abs(ciag.kierunek[0]);
  const [UWzdluz, ROd]: [RuchRobota, RuchRobota] = wzdluzY ? ['UY', 'RX'] : ['UX', 'RY'];
  const podpory: Podpora[] = [];
  const bezPodpory = ciag.wezly.filter((w) => ciag.oparcia.includes(w.nr) && !m.podpory.some((q) => q.wezly.includes(w.nr)));
  if (bezPodpory.length > 0) {
    const [ostatni, reszta] = [bezPodpory.at(-1)!.nr, bezPodpory.slice(0, -1).map((w) => w.nr).join(', ')];
    uwaga('ostrzezenie', 'belka.podpory', `${reszta ? `W węzłach ${reszta} i ${ostatni}` : `W węźle ${ostatni}`} dochodzą inne pręty, a tu stoją w tych miejscach zwykłe podpory. Moment, który przechodzi na słup, i ugięcie belki pod spodem są pominięte.`);
  }
  for (const w of ciag.wezly) {
    const z = m.podpory.find((q) => q.wezly.includes(w.nr));
    if (!z && !ciag.oparcia.includes(w.nr)) continue;
    const wiez = (ruch: RuchRobota): Wiez => (!z ? (ruch === 'UZ' ? 'zablokowany' : 'wolny') : z.sprezyste[ruch] ? { sztywnosc: z.sprezyste[ruch] } : z.wolne.includes(ruch) ? 'wolny' : 'zablokowany');
    const wiezy = { pion: wiez('UZ'), wzdluz: wiez(UWzdluz), obrot: wiez(ROd) };
    if (wiezy.pion === 'wolny' && wiezy.obrot === 'wolny') {
      uwaga('informacja', 'belka.podpory', `Podpora w węźle ${w.nr} nie trzyma belki w pionie, więc jej nie przeniosłem.`);
      continue;
    }
    podpory.push({ id: litera(podpory.length), x: w.x, wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 });
  }
  if (podpory.length === 0) return nie('Ten ciąg prętów nie ma żadnej podpory.');
  if (podpory.length > 8) return nie(`Ten ciąg ma ${podpory.length} podpór, a belka może mieć najwyżej 8.`);
  // Bez podpory, która trzyma wzdłuż, belka mogłaby odjechać. W ramie trzymały ją słupy.
  if (podpory.every((q) => q.wiezy.wzdluz === 'wolny')) podpory[0]!.wiezy = { ...podpory[0]!.wiezy, wzdluz: 'zablokowany' };

  // ---------------------------------------------------------------- przeguby

  const przeguby = new Map<number, PrzegubBelki['zwalnia']>();
  for (const z of m.zwolnienia) for (const q of ciag.prety.filter((r) => z.prety.includes(r.nr))) {
    const x = (z.koniec === 'poczatek') !== q.odwrocony ? q.od : q.do;
    const obecne = przeguby.get(x) ?? { pion: false, wzdluz: false, obrot: false };
    przeguby.set(x, { pion: obecne.pion || z.ruchy.includes('UZ'), wzdluz: obecne.wzdluz || z.ruchy.includes('UX'), obrot: obecne.obrot || z.ruchy.includes('RY') });
  }
  const lista: PrzegubBelki[] = [];
  for (const [x, zwalnia] of [...przeguby].sort((a, b) => a[0] - b[0])) {
    if (!zwalnia.pion && !zwalnia.wzdluz && !zwalnia.obrot) continue;
    const podpora = podpory.find((q) => q.x === x);
    if (x === 0 || x === L) {
      // Zwolnienie na końcu belki zdejmuje z podpory to, czego pręt już jej nie przekaże.
      if (podpora && zwalnia.obrot) podpora.wiezy = { ...podpora.wiezy, obrot: 'wolny' };
      continue;
    }
    const g: PrzegubBelki = { id: String(lista.length + 1), x, zwalnia };
    if (podpora && !przegubNadPodpora(g, podpora)) return nie(`W x = ${pl(x)} m zwolnienie stoi przy podporze, która nie daje belce się obrócić. Tego połączenia nie umiem przenieść.`);
    lista.push(g);
  }
  if (lista.length > 8) return nie(`Ten ciąg ma ${lista.length} przegubów, a belka może mieć najwyżej 8.`);
  p.belka = { dlugosc: L, podpory, ...(lista.length > 0 && { przeguby: lista }) };

  // ---------------------------------------------------------------- obciążenia

  const moje = new Map(ciag.prety.map((q) => [q.nr, q]));
  const [ex, ey] = ciag.kierunek;
  p.obciazenia = [];
  p.ciezarWlasny = false;
  const pominieteKierunki = new Set<number>();
  for (const c of m.przypadki) {
    const dzialanie = dzialania.get(c.nr);
    const dotyczy = c.obciazenia.some((o) => ('wezly' in o ? o.wezly.some((w) => ciag.wezly.some((v) => v.nr === w)) : o.prety.length === 0 || o.prety.some((q) => moje.has(q))));
    if (!dotyczy) continue;
    if (!dzialanie && c.obciazenia.some((o) => o.rodzaj !== 'ciezar')) { uwaga('ostrzezenie', 'obciazenia', `Przypadek ${c.nr} „${c.nazwa}” nie ma wybranego rodzaju obciążenia, więc go pominąłem.`); continue; }
    const wspolne = { nazwa: (c.nazwa || `Przypadek ${c.nr}`).slice(0, 80), dzialanie: dzialanie ?? ('G' as const) };
    const zPlanu = (sily: Partial<Record<string, number>>) => {
      if (['FX', 'FY', 'PX', 'PY'].some((k) => sily[k]) || Math.abs((sily.MX ?? 0) * ex + (sily.MY ?? 0) * ey) > 1e-9 || sily.MZ) pominieteKierunki.add(c.nr);
      // Dodatni moment kręci zgodnie z zegarem, gdy patrzy się na belkę z boku, a oś X idzie w prawo.
      return { P: -(sily.FZ ?? 0), q: -(sily.PZ ?? 0), M: (sily.MY ?? 0) * ex - (sily.MX ?? 0) * ey };
    };
    const punktowe = (x: number, sily: Partial<Record<string, number>>) => {
      const { P, M } = zPlanu(sily);
      const gdzie = zaokraglijX(Math.min(Math.max(x, 0), L));
      if (P !== 0) p.obciazenia.push({ ...wspolne, id: '', rodzaj: 'sila', x: gdzie, P, mimosrod: 0 });
      if (M !== 0) p.obciazenia.push({ ...wspolne, id: '', rodzaj: 'moment', x: gdzie, M });
    };
    const rownomierne: Extract<Obciazenie, { rodzaj: 'liniowe' }>[] = [];
    for (const o of c.obciazenia) {
      if (o.rodzaj === 'ciezar') {
        const ile = o.prety.length === 0 ? moje.size : ciag.prety.filter((q) => o.prety.includes(q.nr)).length;
        if (ile > 0 && ile < moje.size) uwaga('ostrzezenie', 'ciezarWlasny', 'Ciężar własny w pliku mają tylko niektóre pręty belki. W Strzemieniu waży cała.');
        if (ile > 0) p.ciezarWlasny = true;
        if (ile > 0 && o.razy !== 1) uwaga('ostrzezenie', 'ciezarWlasny', `Ciężar własny ma w pliku mnożnik ${pl(o.razy)}, a tu liczy się raz.`);
        continue;
      }

      if (o.rodzaj === 'temperatura' || o.rodzaj === 'ruchPodpory') {
        uwaga('ostrzezenie', 'obciazenia', `Przypadek ${c.nr} ma ${o.rodzaj === 'temperatura' ? 'temperaturę' : 'osiadanie podpory'}. Do belki tego nie przeniosłem, otwórz plik jako ramę.`);
        continue;
      }
      if (o.rodzaj === 'wezel') {
        for (const w of ciag.wezly) if (o.wezly.includes(w.nr)) punktowe(w.x, o.sily);
        continue;
      }
      for (const nr of o.prety) {
        const q = moje.get(nr);
        if (!q) continue;
        const l = q.do - q.od;
        const naBelke = (x: number) => { const m1 = o.wzgledne ? x * l : x; return q.odwrocony ? q.do - m1 : q.od + m1; };
        if (o.rodzaj === 'sila') { punktowe(naBelke(o.x), o.sily); continue; }
        const punkty = o.punkty.length === 1 ? [{ x: q.od, q: zPlanu(o.punkty[0]!.sily).q }, { x: q.do, q: zPlanu(o.punkty[0]!.sily).q }]
          : o.punkty.map((v) => ({ x: naBelke(v.x), q: zPlanu(v.sily).q })).sort((a, b) => a.x - b.x);
        for (let k = 1; k < punkty.length; k++) {
          const [a, b] = [punkty[k - 1]!, punkty[k]!];
          if (b.x > a.x && (a.q !== 0 || b.q !== 0)) rownomierne.push({ ...wspolne, id: '', rodzaj: 'liniowe', x1: zaokraglijX(a.x), x2: zaokraglijX(b.x), q1: a.q, q2: b.q, mimosrod: 0 });
        }
      }
    }
    // To samo obciążenie na sąsiednich prętach jest w pliku osobno, a na belce jest jedno.
    for (const o of rownomierne.sort((a, b) => a.x1 - b.x1 || a.q1 - b.q1)) {
      const sasiad = p.obciazenia.find((r) => r.rodzaj === 'liniowe' && r.nazwa === o.nazwa && r.x2 === o.x1 && r.q1 === r.q2 && o.q1 === o.q2 && r.q2 === o.q1);
      if (sasiad?.rodzaj === 'liniowe') sasiad.x2 = o.x2;
      else p.obciazenia.push(o);
    }
  }
  if (p.obciazenia.length > 40) return nie(`Ta belka ma w pliku ${p.obciazenia.length} obciążeń, a mieści się najwyżej 40.`);
  p.obciazenia.forEach((o, i) => { o.id = `R${i + 1}`; });
  if (pominieteKierunki.size > 0) uwaga('ostrzezenie', 'obciazenia', 'Siły w bok i wzdłuż belki pominąłem. Przeniosłem tylko to, co zgina ją w pionie.');
  if (!p.ciezarWlasny) uwaga('informacja', 'ciezarWlasny', 'W pliku nie ma ciężaru własnego, więc tu też jest wyłączony.');

  // ---------------------------------------------------------------- przekrój i pręty

  const nazwy = [...new Set(ciag.prety.map((q) => m.przekroje.findLast((r) => r.prety.includes(q.nr))).filter((r) => r !== undefined))];
  const [pierwszy] = nazwy;
  const przekroj = pierwszy ? przekrojZNazwy(pierwszy.nazwa, pierwszy.material, m.jednostki.dlugosc) : null;
  if (przekroj) p.przekroj = przekroj;
  else uwaga('ostrzezenie', 'przekroj', `${pierwszy ? `Przekroju „${pierwszy.nazwa}” nie umiem przenieść` : 'W pliku nie ma przekroju tych prętów'}. Stoi prostokąt 300 × 500 mm, więc wpisz właściwy.`);
  if (new Set(nazwy.map((r) => r.nazwa)).size > 1) uwaga('ostrzezenie', 'przekroj', `Pręty mają w pliku różne przekroje: ${[...new Set(nazwy.map((r) => r.nazwa))].join(', ')}. Belka ma jeden, pierwszy z lewej.`);
  const beton = pierwszy ? betonZNazwy(pierwszy.material) : null;
  if (beton) p.materialy.beton = beton;
  else uwaga('ostrzezenie', 'materialy.beton', `${pierwszy?.material ? `Materiał „${pierwszy.material}” nie mówi, jaka to klasa betonu` : 'W pliku nie ma klasy betonu'}. Stoi ${p.materialy.beton}.`);
  const goraPracuje = podpory.length > 2 || podpory.some((q) => q.wiezy.obrot !== 'wolny') || podpory[0]!.x > 0 || podpory.at(-1)!.x < L;
  p.zbrojenie = {
    ...p.zbrojenie,
    prety: [
      { id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L },
      { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba: goraPracuje ? 4 : 2, srednica: goraPracuje ? 20 : 12, odX: 0, doX: L },
    ],
    strzemiona: [{ id: 's-1', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }],
  };
  uwaga('informacja', 'zbrojenie', `Plik z Robota nie ma prętów ani szerokości podpór. Stoją ${goraPracuje ? '4⌀20 dołem i górą' : '4⌀20 dołem i 2⌀12 górą'} i podpory po 250 mm.`);
  const zla = m.kombinacje.find((k) => k.skladniki.some((s) => Math.abs(s.razy - 1.35) < 1e-6) && k.skladniki.some((s) => Math.abs(s.razy - 1.5) < 1e-6));
  if (zla) uwaga('informacja', 'parametry.kombinacja', `Kombinacja ${zla.nr} w pliku ma mnożniki 1,35 i 1,5, czyli wzór 6.10. Strzemię bierze 6.10a i 6.10b, więc jego momenty będą trochę mniejsze.`);

  const wynik = zProjekt.safeParse(p);
  return wynik.success ? { ok: true, wartosc: wynik.data, uwagi } : nie('Z tych danych nie da się złożyć belki.');
}

/** Podpory z pliku nie mają nazw, więc dostają litery jak w Strzemieniu. */
const litera = (i: number): string => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? String(i + 1);
const pl = (v: number): string => plKrotko(v);


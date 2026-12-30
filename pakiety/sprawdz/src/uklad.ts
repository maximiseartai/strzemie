// Ze strony do wierszy w zapisie liniowym. Budowa wzoru, której nie ma w tekście, zostaje w znacznikach:
//   ⟨⟨a⟩/⟨b⟩⟩ ułamek z kreską, √⟨a⟩ pierwiastek z kreską, ^⟨a⟩ góra, _⟨a⟩ dół.
import type { Kreska, Napis, Rysa, Strona } from './pdf.ts';
import { czysty, doklejonyZnak, KAWALKI_NAWIASU, NIECZYTELNY } from './znaki.ts';

export type Ramka = [x0: number, y0: number, x1: number, y1: number];
export interface Wiersz { str: number; y: number; t: string; ramka: Ramka; pismo: number; podkreslony: boolean }

type Budowa = 'ulamek' | 'pierwiastek' | 'nawias';
interface El { x: number; w: number; r: number; t: string; baza: number; gora: number; dol: number; budowa?: Budowa; wykladnik?: boolean }

const koniec = (e: El): number => e.x + e.w;
const srodekX = (e: El): number => e.x + e.w / 2;
const sumaDlugosci = (el: El[]): number => el.reduce((s, e) => s + e.t.length, 0);

/** Stopień pisma, którym napisana jest większość tekstu. */
export function pismo(strony: Strona[]): number {
  const wagi = new Map<string, number>();
  for (const s of strony) for (const n of s.napisy) wagi.set(n.r.toFixed(1), (wagi.get(n.r.toFixed(1)) ?? 0) + n.t.length);
  return Number([...wagi].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11);
}

// Oś wzoru, czyli wysokość kreski ułamkowej i środka wysokiego nawiasu, leży tyle stopni pisma nad linią pisma.
const OS = 0.26;

// Wysokość nawiasu z fontu CMEX w stopniach pisma, rozpoznana po szerokości glifu. Linia pisma jest u góry glifu.
const wysokoscCmex = (szer: number): number => (szer < 0.45 ? 1.2 : szer < 0.5 ? 1.2 : szer < 0.62 ? 1.8 : szer < 0.76 ? 2.4 : 3);

function nawias(t: string, x0: number, x1: number, dol: number, gora: number, Rm: number): El {
  return { x: x0, w: x1 - x0, r: Rm, t, baza: (gora + dol) / 2 - OS * Rm, gora, dol, budowa: 'nawias' };
}

const SPACJA = 0.22;
const NAJWIECEJ_CZESCI = 12;
/** Nawiasy narysowane krótkimi kreskami: pionowy łańcuch rys, który u góry i u dołu odchyla się w tę samą stronę. */
function narysowaneNawiasy(rysy: Rysa[], Rm: number): El[] {
  const reszta = rysy.filter((r) => r.x1 - r.x0 < 0.7 * Rm && r.y1 - r.y0 > 0.9).sort((a, b) => a.y0 - b.y0);
  const odDolu = new Map<number, Rysa[]>();
  for (const r of reszta) { const k = Math.round(r.y0); odDolu.set(k, [...(odDolu.get(k) ?? []), r]); }
  const naWysokosci = (y: number): Rysa[] => [-1, 0, 1].flatMap((d) => odDolu.get(Math.round(y) + d) ?? []);
  const wynik: El[] = [];
  const uzyte = new Set<Rysa>();
  for (const start of reszta) {
    if (uzyte.has(start)) continue;
    const l = [start];
    while (l.length < NAJWIECEJ_CZESCI) {
      const o = l.at(-1)!;
      const n = naWysokosci(o.y1).find((r) => !uzyte.has(r) && !l.includes(r) && Math.abs(r.y0 - o.y1) < 0.4 && r.x0 < o.x1 + 0.4 && r.x1 > o.x0 - 0.4);
      if (!n) break;
      l.push(n);
    }
    if (l.length < 3) continue;
    const x0 = Math.min(...l.map((r) => r.x0)), x1 = Math.max(...l.map((r) => r.x1)), dol = start.y0, gora = l.at(-1)!.y1;
    if (gora - dol < 0.9 * Rm || x1 - x0 > 0.9 * Rm || x1 - x0 < 1) continue;
    const srodek = l[Math.floor(l.length / 2)]!, sx = (srodek.x0 + srodek.x1) / 2;
    l.forEach((r) => uzyte.add(r));
    wynik.push(nawias(sx < (x0 + x1) / 2 ? '(' : ')', x0, x1, dol, gora, Rm));
  }
  return wynik;
}

/**
 * Niektóre drukarki kładą tekst na zakładkę: „= 8,8” i obok „8 mm” z tą samą ósemką w tym samym miejscu. Powtórzony początek odpada.
 * Gdy napisy zachodzą na siebie, a tekst się nie powtarza, miejsce jest nieczytelne.
 */
function bezZakladek(napisy: Napis[]): Napis[] {
  const wynik: Napis[] = [];
  const wiersze = new Map<number, Napis[]>();
  const wPoblizu = (n: Napis): Napis[] => [-1, 0, 1].flatMap((d) => wiersze.get(Math.round(n.y) + d) ?? []);
  for (const n0 of napisy) {
    let n = n0;
    const obok = wPoblizu(n).filter((o) => Math.abs(o.y - n.y) < 0.6 && Math.abs(o.r - n.r) < 0.5);
    if (obok.some((o) => Math.abs(o.x - n.x) < 0.8 && Math.abs(o.w - n.w) < 1.5 && o.t.trim() === n.t.trim())) continue;
    const p = obok.find((o) => o.x < n.x + 0.5 && o.x + o.w - n.x > 0.35 * n.r && o.x + o.w < n.x + n.w + 1);
    if (p && /\d/.test(p.t + n.t)) {
      const zakladka = p.x + p.w - n.x, poprzedni = p.t.trimEnd(), nastepny = n.t.trimStart();
      let ile = 0;
      for (let k = 1; k <= Math.min(poprzedni.length, nastepny.length); k++) if (poprzedni.endsWith(nastepny.slice(0, k))) ile = k;
      n = ile > 0 ? { ...n, t: nastepny.slice(ile), x: p.x + p.w, w: Math.max(0.1, n.w - zakladka) } : { ...n, t: `${NIECZYTELNY}${n.t}` };
      if (!n.t.trim()) continue;
    }
    wynik.push(n);
    const k = Math.round(n.y);
    wiersze.set(k, [...(wiersze.get(k) ?? []), n]);
  }
  return wynik;
}

function elementy(strona: Strona, Rm: number): El[] {
  const el: El[] = [];
  const kawalki: { t: string; x0: number; x1: number; dol: number; gora: number }[] = [];
  let doklejony = '';
  for (const surowyNapis of bezZakladek(strona.napisy)) {
    const n = { ...surowyNapis, t: doklejony + surowyNapis.t };
    doklejony = doklejonyZnak(n.t);
    if (doklejony) n.t = n.t.trimEnd().slice(0, -doklejony.length);
    const surowy = n.t.trim();
    const kawalek = KAWALKI_NAWIASU[surowy];
    if (kawalek) {
      const k = kawalki.find((q) => q.t === kawalek && Math.abs(q.x0 - n.x) < 1.5 && n.y < q.gora + 1.2 * n.r && n.y > q.dol - 1.2 * n.r);
      const dol = n.y - 0.25 * n.r, gora = n.y + 0.75 * n.r;
      if (k) { k.dol = Math.min(k.dol, dol); k.gora = Math.max(k.gora, gora); } else kawalki.push({ t: kawalek, x0: n.x, x1: n.x + n.w, dol, gora });
      continue;
    }
    const t = czysty(n.t, n.font);
    if (!t.trim()) continue;
    if (/^CMEX/i.test(n.font) && /^[()[\]{}]$/.test(t.trim())) {
      el.push(nawias(t.trim(), n.x, n.x + n.w, n.y - wysokoscCmex(n.w / n.r) * n.r, n.y, Rm));
      continue;
    }
    // znak pierwiastka z CMEX wisi pod linią pisma, a kreska zaczyna się przy jego górze
    if (/^CMEX/i.test(n.font) && t.trim() === '√') { el.push({ x: n.x, w: n.w, r: n.r, t: '√', baza: n.y - 1.2 * n.r, gora: n.y, dol: n.y - 1.4 * n.r }); continue; }
    // spacje na brzegach napisu zajmują miejsce, a nic nie drukują
    const przed = t.length - t.trimStart().length, po = t.length - t.trimEnd().length;
    el.push({ x: n.x + przed * SPACJA * n.r, w: Math.max(0.1 * n.r, n.w - (przed + po) * SPACJA * n.r), r: n.r, t, baza: n.y, gora: n.y + 0.75 * n.r, dol: n.y - 0.22 * n.r });
  }
  return [...el, ...kawalki.map((k) => nawias(k.t, k.x0, k.x1, k.dol, k.gora, Rm)), ...narysowaneNawiasy(strona.rysy, Rm)];
}

// Przybliżona szerokość znaku w stopniach pisma. Plik podaje szerokość całego napisu, a nie położenie liter.
const szerokoscZnaku = (z: string): number => (/[√⟨⟩]/.test(z) ? 0 : /[.,;:'|()[\]{}/ ilj]/.test(z) ? 0.3 : /[mMWw=+@]/.test(z) ? 0.75 : 0.52);

/** Numer znaku, przed którym najlepiej przeciąć napis na wysokości `cel`. Nie przecina liczb ani symboli. */
function miejsceCiecia(e: El, cel: number): number {
  const t = [...e.t], wagi = t.map(szerokoscZnaku), skala = e.w / wagi.reduce((a, b) => a + b, 0);
  const czescSlowa = (z: string | undefined): boolean => !!z && /[\d.,A-Za-z_]/.test(z);
  let x = e.x, najlepszy = 0, blad = Math.abs(e.x - cel);
  t.forEach((_z, j) => {
    x += wagi[j]! * skala;
    if (czescSlowa(t[j]) && czescSlowa(t[j + 1])) return;
    if (Math.abs(x - cel) < blad) { blad = Math.abs(x - cel); najlepszy = j + 1; }
  });
  return najlepszy;
}

/** Znak √ w środku napisu, nad którego dalszą częścią biegnie kreska pierwiastka: napis dzieli się tam, gdzie kreska się zaczyna i kończy. */
function podzielPrzyPierwiastku(el: El[], kreski: Kreska[]): El[] {
  return el.flatMap((e) => {
    const i = e.t.lastIndexOf('√');
    if (i < 0 || i === e.t.trimEnd().length - 1) return [e];
    const k = kreski.find((q) => q.x0 > e.x && q.x0 < koniec(e) && q.y > e.baza + 0.4 * e.r && q.y < e.baza + 2.6 * e.r);
    if (!k) return [e];
    const znak: El = { ...e, t: e.t.slice(0, i + 1), w: k.x0 - e.x };
    const reszta: El = { ...e, t: e.t.slice(i + 1), x: k.x0 + 0.5, w: koniec(e) - k.x0 - 0.5 };
    if (koniec(reszta) < k.x1 + 3) return [znak, reszta];
    const j = miejsceCiecia(reszta, k.x1);
    return [znak, { ...reszta, t: reszta.t.slice(0, j), w: k.x1 - reszta.x - 0.5 }, { ...reszta, t: reszta.t.slice(j), x: k.x1 + 0.5, w: koniec(reszta) - k.x1 - 0.5 }].filter((q) => q.t.trim());
  });
}

/** Pierwiastek narysowany kreskami na zwykłym tekście: „1+200/208 =” z poziomą kreską nad „200/208” i pionową na jej początku. */
function narysowanePierwiastki(el: El[], strona: Strona): El[] {
  return strona.kreski.reduce((lista, k) => {
    if (!strona.rysy.some((r) => Math.abs(r.x1 - k.x0) < 1.2 && Math.abs(r.y1 - k.y) < 1.2 && r.y1 - r.y0 > 6 && r.x1 - r.x0 < 8)) return lista;
    const i = lista.findIndex((e) => !e.budowa && e.t.length > 3 && !/√(?!⟨)/.test(e.t) && e.x < k.x0 + 1 && koniec(e) > k.x0 + 3 && k.y - e.baza > 0.5 * e.r && k.y - e.baza < 1.8 * e.r);
    const e = lista[i];
    if (!e) return lista;
    const od = miejsceCiecia(e, k.x0), doo = miejsceCiecia(e, Math.min(k.x1, koniec(e))), t = [...e.t];
    if (doo <= od) return lista;
    return lista.with(i, { ...e, t: `${t.slice(0, od).join('')}√⟨${t.slice(od, doo).join('')}⟩${t.slice(doo).join('')}` });
  }, el);
}

/** Drobny ułamek w wykładniku: dwie małe cyfry jedna nad drugą, z kreską krótszą niż próg albo bez kreski. */
function drobneUlamki(el: El[], maly: number, kreski: Kreska[]): El[] {
  const cyfra = (e: El): boolean => e.r < maly && /^\d$/.test(e.t.trim());
  // cyfra, która ma własną kreskę, jest częścią innego ułamka, na przykład ⅓ z wiersza niżej
  const obokKreski = (e: El): boolean => kreski.some((k) => k.x0 < srodekX(e) && k.x1 > srodekX(e) && Math.abs(k.y - e.baza - 0.25 * e.r) < 1.2 * e.r);
  const maKreske = (g: El, d: El): boolean => obokKreski(g) || obokKreski(d);
  const zjedzone = new Set<El>();
  const nowe: El[] = [];
  for (const g of el.filter(cyfra)) {
    const d = el.find((e) => e !== g && cyfra(e) && !zjedzone.has(e) && Math.abs(e.x - g.x) < 1.2 && g.baza - e.baza > 0.6 * g.r && g.baza - e.baza < 1.5 * g.r);
    if (!d || zjedzone.has(g) || maKreske(g, d)) continue;
    zjedzone.add(g).add(d);
    nowe.push({ x: g.x, w: Math.max(g.w, d.w), r: g.r, t: `${g.t.trim()}/${d.t.trim()}`, wykladnik: true, baza: (g.baza + d.baza) / 2, gora: g.gora, dol: d.dol });
  }
  // licznik i mianownik drobnym pismem, jeden nad drugim, a kreski w pliku nie ma
  // wykładnik i indeks przylegają do liczby, a licznik i mianownik stoją osobno i nie mają obok żadnej kreski
  const wolny = (e: El): boolean => e.r < maly && !zjedzone.has(e) && !e.budowa
    && !el.some((o) => o !== e && o.r >= maly && Math.abs(koniec(o) - e.x) < 1.6 && Math.abs(o.baza - e.baza) < 0.9 * o.r)
    && !kreski.some((k) => k.x0 < srodekX(e) && k.x1 > srodekX(e) && Math.abs(k.y - e.baza) < 1.4 * e.r);
  for (const g of kreski.length < 3 ? el.filter(wolny) : []) {
    const d = el.find((e) => e !== g && wolny(e) && Math.abs(srodekX(e) - srodekX(g)) < 2 && g.baza - e.baza > 1.2 * g.r && g.baza - e.baza < 2 * g.r);
    if (!d || zjedzone.has(g) || maKreske(g, d)) continue;
    zjedzone.add(g).add(d);
    nowe.push({ x: Math.min(g.x, d.x), w: Math.max(g.w, d.w), r: maly, t: `⟨⟨${g.t.trim()}⟩/⟨${d.t.trim()}⟩⟩`, budowa: 'ulamek', baza: (g.baza + d.baza) / 2 - 0.1 * g.r, gora: g.gora, dol: d.dol });
  }
  return [...el.filter((e) => !zjedzone.has(e)), ...nowe];
}

/** Zbiera to, co leży nad kreską i pod nią, w jeden element. Kreski idą od najkrótszej, więc ułamek w ułamku składa się od środka. */
function zlozKreski(el0: El[], strona: Strona, Rm: number, maly: number): El[] {
  let el = el0;
  const uzyte: Kreska[] = [];
  const zasieg = (e: El): number => (e.r < maly ? 1.9 : 1.15) * e.r;
  const zlacz = (stare: El[], nowy: El): void => { el = el.filter((e) => !stare.includes(e)); el.push(nowy); };
  // przy równej długości najpierw kreska niższa: ułamek pod pierwiastkiem jest gotowy, zanim zamknie go pierwiastek
  for (const k of [...strona.kreski].sort((p, q) => Math.round(p.x1 - p.x0) - Math.round(q.x1 - q.x0) || p.y - q.y)) {
    if (uzyte.some((q) => Math.abs(q.x0 - k.x0) < 1.5 && Math.abs(q.x1 - k.x1) < 1.5 && Math.abs(q.y - k.y) < 1.5)) continue;
    uzyte.push(k);
    let w = el.filter((e) => srodekX(e) > k.x0 - 1 && srodekX(e) < k.x1 + 1 && e.x > k.x0 - 4 && koniec(e) < k.x1 + 4);
    // króciutka kreska drobnego ułamka nie sięga po cyfry z sąsiedniego wiersza
    const drobne = w.filter((e) => e.r < maly && Math.abs(e.baza + 0.25 * e.r - k.y) < 1.3 * e.r);
    if (k.x1 - k.x0 < 0.7 * Rm && drobne.some((e) => e.baza > k.y) && drobne.some((e) => e.baza < k.y)) w = drobne;
    // drobny znak należy do ułamka tylko razem z liczbą, przy której stoi, a nie z następnego wiersza
    const bezObcych = (g: El[]): El[] => g.filter((e) => e.r >= maly || e.t.trim().length > 2 || !g.some((q) => q.r >= maly) || g.some((q) => q.r >= maly && e.x > q.x && Math.abs(q.baza - e.baza) < 0.8 * q.r));
    let nad = bezObcych(w.filter((e) => e.dol > k.y - 2.5 && e.dol < k.y + zasieg(e)));
    let pod = bezObcych(w.filter((e) => e.gora < k.y + 2.5 && e.gora > k.y - Math.min(zasieg(e), 0.95 * Rm + (e.r < maly ? 6 : 0))));

    const znak = znakPierwiastka(el, strona.rysy, k);
    if (znak && pod.length && !nad.some((e) => e.dol < k.y + 1.5)) {
      // pod kreską stoi ułamek, a obok niego liczby niżej niż jego licznik
      const dno = Math.min(...pod.map((e) => e.dol));
      pod.push(...w.filter((e) => !pod.includes(e) && e.gora < k.y + 2 && e.dol > dno - 1));
      const N = linia(pod);
      if (!N) continue;
      const r = Math.max(...pod.map((e) => e.r));
      const wzorzec = pod.find((e) => e.r > 0.82 * r && !e.budowa) ?? pod[0]!;
      const stopien = el.find((e) => e !== znak.el && e.r < 0.8 * Rm && /^\d$/.test(e.t.trim()) && e.baza > wzorzec.baza + 0.3 * Rm && e.baza < k.y + 0.2 * Rm && e.x > k.x0 - 1.4 * Rm && koniec(e) < k.x0
        && !el.some((o) => o.r >= 0.8 * Rm && o !== znak.el && /[\dA-Za-z)\]]\s*$/.test(o.t) && Math.abs(koniec(o) - e.x) < 2 && e.baza > o.baza && e.baza - o.baza < 0.8 * o.r));
      zlacz([...(znak.el ? [znak.el] : []), ...(stopien ? [stopien] : []), ...pod], {
        x: znak.x, w: k.x1 - znak.x, r, t: `${znak.przed}√${stopien ? `[${stopien.t.trim()}]` : ''}⟨${N}⟩`,
        budowa: 'pierwiastek', baza: wzorzec.baza, gora: k.y, dol: Math.min(...pod.map((e) => e.dol)),
      });
      continue;
    }
    // licznik i mianownik to po jednym wierszu: to, co leży już za nim, należy do następnego wzoru
    const duze = (g: El[]): El[] => { const r = Math.max(...g.map((e) => e.r)); return g.filter((e) => e.r > 0.82 * r); };
    const blizszy = nad.length ? Math.min(...duze(nad).map((e) => e.dol)) : 0, gornyPod = pod.length ? Math.max(...duze(pod).map((e) => e.gora)) : 0;
    const wierszNad = duze(nad).filter((e) => e.dol - blizszy < 1e-6), wierszPod = duze(pod).filter((e) => gornyPod - e.gora < 1e-6);
    nad = nad.filter((e) => e.dol < Math.max(...wierszNad.map((q) => q.gora)) - 0.1 * e.r);
    pod = pod.filter((e) => e.gora > Math.min(...wierszPod.map((q) => q.dol)) + 0.1 * e.r);
    if (!nad.length || !pod.length) continue;
    const R0 = Math.max(...nad.map((e) => e.r)), szczyt = Math.max(...nad.map((e) => e.gora)), dno = Math.min(...pod.map((e) => e.dol));
    for (const e of w) {
      if (nad.includes(e) || pod.includes(e) || e.r >= 0.82 * R0) continue;
      const przylega = [...nad, ...pod].some((q) => e.x - koniec(q) > -1.5 && e.x - koniec(q) < 0.45 * R0);
      if (!przylega) continue;
      if (e.dol > k.y && e.dol < szczyt + 2) nad.push(e);
      else if (e.gora < k.y && e.gora > dno - 2) pod.push(e);
    }
    // wykładnik w mianowniku podnosi się bliżej kreski niż liczba, do której należy
    for (const grupa of [nad, pod]) {
      for (const e of w) {
        if (nad.includes(e) || pod.includes(e) || (e.baza > k.y) !== (grupa === nad)) continue;
        const przesuniecie = (q: El): number => Math.abs(q.baza - e.baza) / e.r;
        if (e.r < 0.82 * R0 || Math.abs(e.baza - k.y) > 2.2 * R0) continue;
        if (grupa.some((q) => (q.t.trim().length < 3 || e.t.trim().length < 3) && przesuniecie(q) > 0.3 && przesuniecie(q) < 0.72 && (Math.abs(q.x - koniec(e)) < 0.4 * e.r || Math.abs(e.x - koniec(q)) < 0.4 * e.r))) grupa.push(e);
      }
    }
    const L = linia(nad), M = linia(pod);
    // kreska tabeli albo podkreślony tytuł, nie ułamek
    const tytul = /[A-Za-zÀ-ž]{4,}/.test(L.replace(/_⟨[^⟩]*⟩/g, '')) && !/\d/.test(L);
    if (!L || !M || L.includes('=') || M.includes('=') || tytul) continue;
    zlacz([...nad, ...pod], {
      x: k.x0, w: k.x1 - k.x0, r: Math.max(...nad.map((e) => e.r), ...pod.map((e) => e.r)), t: `⟨⟨${L}⟩/⟨${M}⟩⟩`,
      budowa: 'ulamek', baza: k.y - OS * Rm, gora: Math.max(...nad.map((e) => e.gora)), dol: Math.min(...pod.map((e) => e.dol)),
    });
  }
  return el;
}

/** Znak pierwiastka tuż przed kreską: litera √ albo ukośna rysa, która dochodzi do początku kreski od dołu. */
function znakPierwiastka(el: El[], rysy: Rysa[], k: Kreska): { x: number; przed: string; el?: El } | null {
  // kreska ułamka stojącego za √ też zaczyna się przy znaku, ale leży na osi wzoru, a nie nad nim
  const e = el.find((q) => q.t.trim().endsWith('√') && Math.abs(koniec(q) - k.x0) < 5 && q.gora > k.y - 2.2 * q.r && k.y - q.baza > 0.45 * q.r && q.dol < k.y + 4);
  if (e) return { x: e.x, przed: e.t.trim().replace(/√$/, ''), el: e };
  const r = rysy.find((q) => Math.abs(q.x1 - k.x0) < 1 && Math.abs(q.y1 - k.y) < 1 && q.y1 - q.y0 > 6 && q.x1 - q.x0 > 0.5);
  return r ? { x: r.x0 - 2, przed: '' } : null;
}

export function wiersze(strona: Strona, Rm: number = pismo([strona])): Wiersz[] {
  const maly = 0.8 * Rm;
  const el = zlozKreski(drobneUlamki(podzielPrzyPierwiastku(narysowanePierwiastki(elementy(strona, Rm), strona), strona.kreski), maly, strona.kreski), strona, Rm, maly);
  // tekst drobniejszy niż reszta pracy, na przykład w tabeli, też tworzy własne wiersze, jeżeli nie przylega do większego
  const samodzielny = (e: El): boolean => e.t.trim().length > 3 && !el.some((o) => o.r > 1.2 * e.r && Math.abs(o.baza - e.baza) < 0.9 * o.r && (Math.abs(koniec(o) - e.x) < 0.5 * o.r || Math.abs(o.x - koniec(e)) < 0.5 * o.r));
  const glowny = (e: El): boolean => e.r >= maly || (!!e.budowa && e.r >= 0.6 * Rm) || (!e.budowa && samodzielny(e));
  const grupy: { baza: number; el: El[]; zBudowy: boolean }[] = [];
  // najpierw tekst wyznacza linie, potem ułamki i nawiasy dołączają do najbliższej
  for (const e of el.filter(glowny).sort((a, b) => Number(!!a.budowa) - Number(!!b.budowa) || b.baza - a.baza)) {
    const g = grupy.filter((q) => Math.abs(q.baza - e.baza) < (e.budowa || q.zBudowy ? 0.33 : 0.22) * e.r)
      .sort((p, q) => (e.budowa ? Math.abs(p.baza - e.baza) - Math.abs(q.baza - e.baza) : 0))[0];
    if (!g) grupy.push({ baza: e.baza, el: [e], zBudowy: !!e.budowa });
    else { g.el.push(e); if (g.zBudowy && !e.budowa) { g.baza = e.baza; g.zBudowy = false; } }
  }
  for (const e of el.filter((q) => !glowny(q))) {
    // indeks nie może leżeć na literach wiersza, do którego dołącza
    const zakryty = (g: { el: El[] }): boolean => g.el.some((q) => !q.budowa && q.x < e.x + 0.5 && koniec(q) > koniec(e) - 0.5);
    const kandydaci = grupy.filter((g) => !zakryty(g)).map((g) => ({
      g, d: Math.abs(g.baza - e.baza),
      styka: g.el.some((q) => Math.abs(koniec(q) - e.x) < (e.baza > g.baza ? 9 : 6) || (q.x < e.x && koniec(q) > e.x)),
      przyWysokim: g.el.some((q) => (q.budowa || /[()]/.test(q.t)) && Math.abs(koniec(q) - e.x) < 14 && e.dol < q.gora + 6 && e.gora > q.dol - 2),
    })).filter((z) => z.d < (z.styka ? (e.wykladnik ? 1.4 : 1) : 0.7) * Rm || (z.przyWysokim && z.d < 26));
    kandydaci.sort((a, b) => Number(b.styka) - Number(a.styka) || a.d - b.d);
    if (kandydaci[0]) kandydaci[0].g.el.push(e);
    else grupy.push({ baza: e.baza, el: [e], zBudowy: false });
  }
  dolaczIndeksy(grupy, Rm);
  const pionowe = strona.rysy.filter((r) => r.x1 - r.x0 < 1.5 && r.y1 - r.y0 > 0.9 * Rm);
  return grupy.map((g) => {
    const x0 = Math.min(...g.el.map((e) => e.x)), x1 = Math.max(...g.el.map(koniec));
    // komórka z kreską pod spodem to licznik ułamka złożonego z dwóch wierszy arkusza
    const podkreslony = strona.kreski.some((k) => g.baza - k.y > 0.12 * Rm && g.baza - k.y < 0.5 * Rm && k.x0 > x0 - 6 && k.x1 < x1 - 20 && k.x1 - k.x0 > 45);
    return { str: strona.nr, y: g.baza, pismo: Rm, podkreslony, t: linia(g.el, pionowe.filter((r) => r.y0 < g.baza && r.y1 > g.baza + 0.3 * Rm).map((r) => (r.x0 + r.x1) / 2)), ramka: [x0, Math.min(...g.el.map((e) => e.dol)), x1, Math.max(...g.el.map((e) => e.gora))] as Ramka };
  }).sort((a, b) => b.y - a.y);
}

/** Indeks i wykładnik drukowane tym samym stopniem pisma, tylko wyżej albo niżej: każdy przylega z prawej do czegoś w głównym wierszu. */
function dolaczIndeksy(grupy: { baza: number; el: El[] }[], Rm: number): void {
  for (const g of [...grupy].sort((a, b) => sumaDlugosci(a.el) - sumaDlugosci(b.el))) {
    if (g.el.some((e) => (e.budowa && !(e.budowa === 'ulamek' && e.r < 0.82 * Rm)) || (e.budowa ? e.t.length > 14 : e.t.trim().length > (e.r < 0.82 * Rm ? 8 : 4)))) continue;
    const h = grupy.find((q) => q !== g && sumaDlugosci(q.el) >= sumaDlugosci(g.el) && g.el.every((e) => {
      const s = q.el.find((o) => e.x - koniec(o) > -1.5 && e.x - koniec(o) < 0.35 * Rm);
      if (!s || q.el.some((o) => o !== s && o.x < koniec(e) - 1 && koniec(o) > e.x + 1)) return false;
      const d = e.baza - q.baza;
      // nawias za ułamkiem jest tak wysoki jak ułamek, choć plik podaje dla niego zwykły stopień pisma
      const wysoki = s.budowa ? s : /[)\]}]$/.test(s.t.trim()) ? q.el.find((o) => o.budowa && Math.abs(koniec(o) - s.x) < 4) : undefined;
      return Math.abs(d) < 0.8 * Rm || (!!wysoki && d > 0 && e.dol < wysoki.gora + 6 && e.dol > (wysoki.gora + wysoki.dol) / 2);
    }));
    if (h) { h.el.push(...g.el); grupy.splice(grupy.indexOf(g), 1); }
  }
}

/** Linia pisma, na której leży najwięcej znaków. */
function glownaBaza(el: El[]): number {
  return el.map((e) => ({ b: e.baza, n: sumaDlugosci(el.filter((q) => Math.abs(q.baza - e.baza) < 0.12 * e.r)) })).sort((a, b) => b.n - a.n)[0]!.b;
}

/** Szeroka przerwa w wierszu: tu często kończy się jeden wzór, a zaczyna następny albo komentarz. */
export const PRZERWA_ZNAK = '\u2003';
/** Puste miejsce po znaku działania, szersze niż odstęp: w pliku mogło zabraknąć nawiasu albo pierwiastka. */
export const LUKA_ZNAK = '\u2005';
const LUKA = 0.6;
const PRZERWA = 1.6;

/** `granice` to pionowe linie tabeli przecinające wiersz: po obu stronach są osobne komórki. */
function linia(el: El[], granice: number[] = []): string {
  const s = [...el].sort((a, b) => a.x - b.x);
  // same nawiasy bywają drukowane większym pismem niż wzór między nimi
  const zwykle = s.filter((e) => !e.budowa && !/^[()[\]{}|]$/.test(e.t.trim()));
  const R = Math.max(...zwykle.map((e) => e.r), 0) || s[0]!.r;
  const duze = zwykle.filter((e) => e.r > 0.82 * R);
  const baza = duze.length ? glownaBaza(duze) : s[0]!.baza;
  let out = '', kon: number | null = null, stan = 0;
  for (const e of s) {
    const przes = e.baza - baza;
    const maly = !e.budowa && (e.r < 0.82 * R || (e.r < 0.92 * R && Math.abs(przes) > 0.18 * R));
    let poziom = 0;
    if (/^[()[\]{}|]$/.test(e.t.trim()) && Math.abs(przes) < 0.3 * R) poziom = 0;
    else if (e.budowa) poziom = e.budowa !== 'nawias' && e.r < 0.82 * R && przes > 0.2 * R ? 1 : 0;
    else if (e.wykladnik && Math.abs(przes) < 0.2 * R) poziom = 0;
    else if (maly) poziom = przes > 0.18 * R ? 1 : -1;
    else if (Math.abs(przes) > 0.27 * R) poziom = Math.sign(przes);
    const t = e.t.trim();
    if (kon !== null && granice.some((x) => x > kon! - 1 && x < e.x + 1)) {
      if (stan !== 0) out += '⟩';
      stan = 0;
      out += ' │ ';
    }
    // drobny napis daleko w prawo to osobny tekst, a nie wykładnik
    if (kon !== null && poziom !== 0 && poziom !== stan && e.x - kon > 1.5 * R) { out += `${stan !== 0 ? '⟩' : ''}${PRZERWA_ZNAK}`; stan = 0; poziom = 0; }
    if (poziom !== stan) {
      if (stan !== 0) out += '⟩';
      if (poziom !== 0) out += poziom === 1 ? '^⟨' : '_⟨';
      stan = poziom;
    } else if (kon !== null && e.x - kon > 0.16 * e.r) out += e.x - kon > PRZERWA * R ? PRZERWA_ZNAK : e.x - kon > LUKA * R && /[-+*/(]\s*$/.test(out) && !/^[(]/.test(t) ? LUKA_ZNAK : ' ';
    out += poziom === -1 ? t.replace(/[⟨⟩]/g, '') : `${/^\s/.test(e.t) ? ' ' : ''}${t}${/\s$/.test(e.t) ? ' ' : ''}`;
    kon = koniec(e);
  }
  if (stan !== 0) out += '⟩';
  // „0 ,0993” to jedna liczba rozsunięta przez wyrównanie
  // „10⁻4”: minus podniesiony, a cyfra nie
  return out.replace(/ +/g, ' ').replace(/10\s*\^⟨\s*-\s*⟩\s*(\d)(?![\d.,])/g, '10^⟨-$1⟩').replace(/(^|[^\d.,])(\d+) ([.,]\d+)(?![.,]?\d)/g, '$1$2$3').trim();
}

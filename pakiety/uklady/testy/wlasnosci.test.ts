/** Prawa mechaniki na losowych układach. Żadne z nich nie potrzebuje znanego wyniku. */
import { describe, expect, it } from 'vitest';
import {
  katyKierunku, kierunekSily, obciazenieWiezi, osiePodpory, osiePreta, osMomentu, policzUklad, pracaWirtualna, przedzialyPreta, RUCHY, RUCHY_PRETA, wartosc, wiersz, WIELKOSCI,
  wstawWezel, zdejmijWiez, zlozStany, type ObciazenieUkladu, type Policzony, type Stan, type Uklad, type WiezUkladu, type Wektor,
} from '../src/index.ts';
import { losowe } from './pomoc.ts';
import { losowyUklad } from './losowy-uklad.ts';

const RODZAJE = [
  { nazwa: 'ramy płaskie', przestrzen: false }, { nazwa: 'ramy przestrzenne', przestrzen: true },
  { nazwa: 'kratownice płaskie', przestrzen: false, kratownica: true }, { nazwa: 'kratownice przestrzenne', przestrzen: true, kratownica: true },
] as const;

/** Pierwsze `ile` układów, które stoją. */
function stojace(ile: number, opcje: Parameters<typeof losowyUklad>[1], start = 1): { u: Uklad; wynik: Policzony; ziarno: number }[] {
  const lista = [];
  for (let ziarno = start; lista.length < ile; ziarno++) {
    if (ziarno > start + 60 * ile) throw new Error('Za mało układów, które stoją.');
    const u = losowyUklad(ziarno, opcje);
    const wynik = policzUklad(u);
    // Mechanizm prawie złapany bardzo miękkim połączeniem stoi, ale jego przemieszczenia mają kilometry.
    if (wynik.ok && wynik.stany.every((s) => s.ruch.every((v) => Math.abs(v) < 5))) lista.push({ u, wynik, ziarno });
  }
  return lista;
}

const najwieksza = (...t: ArrayLike<number>[]) => t.reduce((m, v) => Array.from(v).reduce((n, x) => Math.max(n, Math.abs(x)), m), 0);
function zgodne(a: ArrayLike<number>, b: ArrayLike<number>, dokladnosc: number, co: string, skala = najwieksza(a, b)): void {
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++) if (!(Math.abs(a[i]! - b[i]!) <= dokladnosc * skala + 1e-12)) expect.fail(`${co} [${i}]: ${a[i]} i ${b[i]}, skala ${skala}`);
}

const dodaj = (a: number[], w: Wektor, c: number, od: number) => w.forEach((v, k) => { a[od + k]! += c * v; });
const krzyz = (a: Wektor, b: Wektor): Wektor => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Wypadkowa obciążeń przypadku względem początku układu, policzona wprost z dokumentu. */
function wypadkowa(u: Uklad, przypadek: string): number[] {
  const s = [0, 0, 0, 0, 0, 0];
  const wezel = (id: string) => u.wezly.find((q) => q.id === id)!;
  const pret = (id: string) => { const p = u.prety.find((q) => q.id === id)!; const [a, b] = [wezel(p.od), wezel(p.do)]; return { p, a, ...osiePreta(a, b, p.obrot) }; };
  const sila = (F: Wektor, gdzie: Wektor) => { dodaj(s, F, 1, 0); dodaj(s, krzyz(gdzie, F), 1, 3); };
  const naOsi = ({ a, osie }: ReturnType<typeof pret>, x: number): Wektor => [a.x + osie[0]! * x, a.y + osie[1]! * x, a.z + osie[2]! * x];
  const wOsiach = (osie: Float64Array, v: Wektor): Wektor => [0, 1, 2].map((k) => v[0] * osie[k]! + v[1] * osie[3 + k]! + v[2] * osie[6 + k]!) as unknown as Wektor;
  if (u.przypadki.find((c) => c.id === przypadek)!.ciezarWlasny) {
    for (const { id } of u.prety) {
      const q = pret(id);
      const e = u.przekroje.find((k) => k.id === q.p.przekroj)!;
      if (e.rodzaj === 'wlasny') sila([0, -e.A * 1e-4 * 25 * q.L, 0], naOsi(q, q.L / 2));
    }
  }
  for (const o of u.obciazenia) {
    if (o.przypadek !== przypadek) continue;
    switch (o.rodzaj) {
      case 'silaWezla': { const v = wezel(o.wezel); sila(kierunekSily(o).map((k) => k * o.P) as unknown as Wektor, [v.x, v.y, v.z]); break; }
      case 'momentWezla': dodaj(s, osMomentu(o), o.M, 3); break;
      case 'sila': { const q = pret(o.prety[0]!); const e = o.wzgledem === 'preta' ? wOsiach(q.osie, kierunekSily(o)) : kierunekSily(o); sila(e.map((k) => k * o.P) as unknown as Wektor, naOsi(q, o.x)); break; }
      case 'liniowe': {
        const q = pret(o.prety[0]!);
        const e = o.wzgledem === 'preta' ? wOsiach(q.osie, kierunekSily(o)) : kierunekSily(o);
        const c = o.naRzut ? Math.hypot(...krzyz(e, wiersz(q.osie, 0))) : 1;
        // Trapez to dwa trójkąty.
        const d = (o.x2 - o.x1) / 2;
        sila(e.map((k) => k * c * o.q1 * d) as unknown as Wektor, naOsi(q, o.x1 + (2 * d) / 3));
        sila(e.map((k) => k * c * o.q2 * d) as unknown as Wektor, naOsi(q, o.x1 + (4 * d) / 3));
        break;
      }
      case 'moment': { const q = pret(o.prety[0]!); const e = osMomentu({ kat: o.kat }); dodaj(s, o.wzgledem === 'preta' ? wOsiach(q.osie, e) : e, o.M, 3); break; }
      case 'skrecajacy': dodaj(s, wiersz(pret(o.prety[0]!).osie, 0), o.T, 3); break;
      case 'skrecajace_liniowe': dodaj(s, wiersz(pret(o.prety[0]!).osie, 0), ((o.t1 + o.t2) * (o.x2 - o.x1)) / 2, 3); break;
      case 'temperatura':
      case 'osiadanie': break;
      case 'pojazd': throw new Error('Losowanie nie zna pojazdu.');
    }
  }
  return s;
}

describe.each(RODZAJE)('$nazwa', (opcje) => {
  const uklady = stojace(60, opcje);

  it('reakcje równoważą obciążenia', () => {
    for (const { u, wynik, ziarno } of uklady) {
      expect(wynik.niedokladnosc, `ziarno ${ziarno}`).toBeLessThan(1e-6);
      wynik.stany.forEach((stan, k) => {
        const s = wypadkowa(u, u.przypadki[k]!.id);
        const skala = Math.max(najwieksza(s), najwieksza(stan.reakcje));
        u.wezly.forEach((v, i) => {
          const R = stan.reakcje.subarray(6 * i, 6 * i + 3) as unknown as Wektor;
          dodaj(s, R, 1, 0);
          dodaj(s, krzyz([v.x, v.y, v.z], R), 1, 3);
          dodaj(s, stan.reakcje.subarray(6 * i + 3, 6 * i + 6) as unknown as Wektor, 1, 3);
        });
        const [x, y, , , , mz] = s;
        zgodne(opcje.przestrzen ? s : [x!, y!, mz!], new Float64Array(opcje.przestrzen ? 6 : 3), 1e-6, `ziarno ${ziarno}`, 20 * Math.max(skala, 1e-3));
      });
    }
  });

  it('wykres kończy się siłami i ruchem końca pręta', () => {
    for (const { wynik, ziarno } of uklady) {
      for (const stan of wynik.stany) {
        const [sily, ruchy] = [najwieksza(stan.konce), najwieksza(stan.ruch)];
        wynik.model.prety.forEach((p, nr) => {
          const k = stan.konce.subarray(12 * nr, 12 * nr + 12);
          const koncowe = [k[6]!, -k[7]!, k[11]!, k[9]!, k[8]!, k[10]!];
          const naKoncu = WIELKOSCI.map((q) => { const o = przedzialyPreta(wynik, stan, nr, q).at(-1)!; return wartosc(o.a, o.do - o.od); });
          // Siła przyłożona w samym końcu działa już na węzeł, więc takie pręty pomijamy.
          zgodne(naKoncu.slice(0, 6), koncowe, 1e-7, `ziarno ${ziarno}, pręt ${p.dane.id}`, 10 * sily);
          const w = stan.ruch.subarray(6 * p.do, 6 * p.do + 6);
          const os = (i: 0 | 1 | 2, od: number) => wiersz(p.osie, i).reduce((s, v, j) => s + v * w[od + j]!, 0);
          const wezla = [os(0, 0), -os(1, 0), os(2, 0), os(0, 3)];
          [0, 1, 2, 3].forEach((i) => {
            if (p.konce[6 + i] === Infinity && [p.dziala.wzdluz, p.dziala.pion, p.dziala.bok, p.dziala.skret][i]) zgodne([naKoncu[6 + i]!], [wezla[i]!], 1e-6, `ziarno ${ziarno}, pręt ${p.dane.id}, ruch ${RUCHY_PRETA[i]}`, ruchy);
          });
        });
      }
    }
  });

  it('przemieszczenie z pracy wirtualnej jest takie jak z równań', () => {
    for (const { u, ziarno } of uklady) {
      const r = losowe(ziarno);
      const wezel = r.z(u.wezly);
      const k = r.z(opcje.przestrzen ? [0, 1, 2] : [0, 1]);
      const os = [0, 1, 2].map((i) => Number(i === k)) as unknown as Wektor;
      const zJedynka: Uklad = { ...u, przypadki: [...u.przypadki, { id: 'J', nazwa: '', dzialanie: 'G' }], obciazenia: [...u.obciazenia, { id: 'J', przypadek: 'J', rodzaj: 'silaWezla', wezel: wezel.id, P: 1, ...katyKierunku(os) }] };
      const wynik = policzUklad(zJedynka);
      if (!wynik.ok) throw new Error();
      const w = wynik.model.numerWezla.get(wezel.id)!;
      for (const c of [0, 1]) {
        const s = pracaWirtualna(wynik, 2, c);
        zgodne([s.razem], [wynik.stany[c]!.ruch[6 * w + k]!], 1e-6, `ziarno ${ziarno}`, Math.max(najwieksza(wynik.stany[c]!.ruch), 1e-9));
      }
    }
  });

  it('metoda sił z losowo zdjętymi więziami daje te same nadliczbowe', () => {
    let sprawdzone = 0;
    for (const { u, wynik, ziarno } of uklady) {
      const n = wynik.wyznaczalnosc.stopien;
      if (n === 0 || n > 12) continue;
      const r = losowe(ziarno * 3);
      const kandydaci: WiezUkladu[] = [
        ...u.wezly.flatMap((v) => (v.podpora ? RUCHY.filter((q) => wynik.model.ruchy[RUCHY.indexOf(q)] && v.podpora!.wiezy[q] !== 'wolny').map((ruch): WiezUkladu => ({ co: 'podpora', wezel: v.id, ruch })) : [])),
        ...wynik.model.prety.flatMap((p) => (['od', 'do'] as const).flatMap((koniec) => RUCHY_PRETA.filter((_, i) => p.konce[(koniec === 'od' ? 0 : 6) + i]! > 0
          && [p.dziala.wzdluz, p.dziala.pion, p.dziala.bok, p.dziala.skret, p.dziala.bok, p.dziala.pion][i]).map((ruch): WiezUkladu => ({ co: 'koniec', pret: p.dane.id, koniec, ruch })))),
      ].map((v) => ({ v, los: r.los() })).sort((a, b) => a.los - b.los).map(({ v }) => v);
      let podstawowy: Uklad = { ...u, wezly: u.wezly.map((v) => ({ ...v })) };
      const zdjete: WiezUkladu[] = [];
      let stopien = n;
      for (const v of kandydaci) {
        if (stopien === 0) break;
        const proba = policzUklad(zdejmijWiez(podstawowy, v));
        if (!proba.ok || proba.wyznaczalnosc.stopien !== stopien - 1 || proba.stany.some((s) => najwieksza(s.ruch) > 50)) continue;
        podstawowy = zdejmijWiez(podstawowy, v);
        zdjete.push(v);
        stopien--;
      }
      if (stopien > 0) continue;
      const stany = zdjete.map((_, i) => `X${i}`);
      const zX = policzUklad({
        ...podstawowy, przypadki: [...u.przypadki, ...stany.map((id) => ({ id, nazwa: id, dzialanie: 'G' as const }))],
        obciazenia: [...u.obciazenia, ...zdjete.flatMap((v, i): ObciazenieUkladu[] => obciazenieWiezi(podstawowy, v, stany[i]!))],
      });
      if (!zX.ok) throw new Error(`ziarno ${ziarno}: ${zX.uwagi[0]!.tresc}`);
      const podatnosc = (v: WiezUkladu): number => {
        if (v.co === 'lacznik') return 0;
        const k = v.co === 'podpora' ? u.wezly.find((q) => q.id === v.wezel)!.podpora!.wiezy[v.ruch] : u.prety.find((q) => q.id === v.pret)![v.koniec === 'od' ? 'koniecOd' : 'koniecDo']?.[v.ruch];
        return typeof k === 'object' ? 1 / k.sztywnosc : 0;
      };
      const delta = zdjete.map((v, i) => zdjete.map((_, j) => pracaWirtualna(zX, 2 + i, 2 + j).razem + (i === j ? podatnosc(v) : 0)));
      for (const c of [0, 1]) {
        // Zdjęta podpora mogła osiadać, a wtedy jej ruch nie jest zerem.
        const osiadania = zdjete.map((v) => u.obciazenia.reduce((s, o) => (o.rodzaj === 'osiadanie' && o.przypadek === u.przypadki[c]!.id && v.co === 'podpora' && o.wezel === v.wezel ? s + (o.ruch[v.ruch] ?? 0) / 1000 : s), 0));
        const X = rozwiazGestym(delta, zdjete.map((_, i) => osiadania[i]! - pracaWirtualna(zX, 2 + i, c).razem));
        const zlozony = zlozStany(zX.stany, zX.stany.map((_, k) => (k < 2 ? Number(k === c) : X[k - 2]!)));
        // Zdjęta siła wraca jako obciążenie tuż przy węźle, więc porównujemy wykresy, a nie siły od węzłów.
        wynik.model.prety.forEach((_, nr) => WIELKOSCI.slice(0, 6).forEach((q) => {
          const konce = (w2: Policzony, stan: Stan) => przedzialyPreta(w2, stan, nr, q).flatMap(({ od, do: dokad, a }) => [a[0]!, wartosc(a, dokad - od)]);
          zgodne(konce(zX, zlozony), konce(wynik, wynik.stany[c]!), 1e-5, `ziarno ${ziarno}, przypadek ${c}, pręt ${nr}, ${q}`, Math.max(1e-3, najwieksza(wynik.stany[c]!.konce)));
        }));
      }
      sprawdzone++;
    }
    expect(sprawdzone).toBeGreaterThan(opcje.przestrzen ? 8 : 15);
  });

  it('obrót całego układu niczego nie zmienia', () => {
    for (const { u, wynik, ziarno } of uklady.filter(({ u: v }) => !v.przypadki[0]!.ciezarWlasny)) {
      const obrocony = policzUklad(obroc(u, ziarno, opcje.przestrzen));
      if (!obrocony.ok) throw new Error(`ziarno ${ziarno}: ${obrocony.uwagi[0]!.tresc}`);
      wynik.stany.forEach((s, k) => zgodne(obrocony.stany[k]!.konce, s.konce, 1e-6, `ziarno ${ziarno}`));
      expect(obrocony.wyznaczalnosc).toEqual(wynik.wyznaczalnosc);
    }
  });

  it('węzeł wstawiony w pręt niczego nie zmienia', () => {
    for (const { u, wynik, ziarno } of uklady) {
      const r = losowe(ziarno);
      const p = r.z(wynik.model.prety);
      const podzielony = policzUklad(wstawWezel(u, p.dane.id, p.L * r.miedzy(0.2, 0.8), 'nowy'));
      if (!podzielony.ok) throw new Error(`ziarno ${ziarno}: ${podzielony.uwagi[0]!.tresc}`);
      wynik.stany.forEach((s, k) => {
        const t = podzielony.stany[k]!;
        zgodne(t.ruch.subarray(0, s.ruch.length), s.ruch, 1e-6, `ruch, ziarno ${ziarno}`);
        zgodne(t.reakcje.subarray(0, s.reakcje.length), s.reakcje, 1e-6, `reakcje, ziarno ${ziarno}`, najwieksza(s.konce));
      });
      expect(podzielony.wyznaczalnosc.stopien).toBe(wynik.wyznaczalnosc.stopien);
    }
  });
});

it('twierdzenie Maxwella: przemieszczenie i od siły j jest takie jak j od siły i', () => {
  for (const { u, ziarno } of [...stojace(40, { przestrzen: true, sameSily: true }, 500), ...stojace(20, { przestrzen: true, kratownica: true, sameSily: true }, 500)]) {
    const r = losowe(ziarno);
    const miejsca = [0, 1].map(() => ({ wezel: r.z(u.wezly).id, kat: r.miedzy(-180, 180), pochylenie: r.miedzy(-90, 90) }));
    const wynik = policzUklad({
      ...u, przypadki: ['i', 'j'].map((id) => ({ id, nazwa: id, dzialanie: 'G' })), obciazenia: miejsca.map((m, k): ObciazenieUkladu => ({ id: `s${k}`, przypadek: 'ij'[k]!, rodzaj: 'silaWezla', P: 1, ...m })),
    });
    if (!wynik.ok) throw new Error();
    const ruch = (stan: number, m: (typeof miejsca)[number]) => kierunekSily(m).reduce((s, v, k) => s + v * wynik.stany[stan]!.ruch[6 * wynik.model.numerWezla.get(m.wezel)! + k]!, 0);
    zgodne([ruch(0, miejsca[1]!)], [ruch(1, miejsca[0]!)], 1e-7, `ziarno ${ziarno}`, najwieksza(wynik.stany[0]!.ruch, wynik.stany[1]!.ruch));
  }
});

function rozwiazGestym(A: number[][], b: number[]): number[] {
  const n = b.length;
  const m = A.map((w, i) => [...w, b[i]!]);
  for (let k = 0; k < n; k++) {
    const g = m.slice(k).reduce((naj, w, i) => (Math.abs(w[k]!) > Math.abs(m[naj]![k]!) ? i + k : naj), k);
    [m[k], m[g]] = [m[g]!, m[k]!];
    for (let i = 0; i < n; i++) if (i !== k) { const q = m[i]![k]! / m[k]![k]!; for (let j = k; j <= n; j++) m[i]![j]! -= q * m[k]![j]!; }
  }
  return m.map((w, i) => w[n]! / w[i]!);
}

/** Ten sam układ obrócony razem z podporami, przekrojami i obciążeniami. Płaski obraca się w płaszczyźnie rysunku. */
function obroc(u: Uklad, ziarno: number, przestrzen: boolean): Uklad {
  const r = losowe(ziarno * 11);
  const R = osiePodpory({ obrot: przestrzen ? { x: r.miedzy(-180, 180), y: r.miedzy(-90, 90), z: r.miedzy(-180, 180) } : { z: r.miedzy(-180, 180) } })!;
  // Wiersze R to nowe osie, więc obrócony wektor jest ich kombinacją.
  const obr = (v: Wektor): Wektor => [0, 1, 2].map((k) => v[0] * R[k]! + v[1] * R[3 + k]! + v[2] * R[6 + k]!) as unknown as Wektor;
  const stopnie = (v: number) => (v * 180) / Math.PI;
  const wezly = u.wezly.map((v) => {
    const [x, y, z] = obr([v.x, v.y, v.z]);
    if (!v.podpora) return { ...v, x, y, z };
    const stare = osiePodpory(v.podpora) ?? Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
    const [e, f, g] = [wiersz(stare, 0), wiersz(stare, 1), wiersz(stare, 2)].map(obr) as [Wektor, Wektor, Wektor];
    return { ...v, x, y, z, podpora: { ...v.podpora, obrot: { z: stopnie(Math.atan2(e[1], e[0])), y: stopnie(Math.asin(Math.max(-1, Math.min(1, -e[2])))), x: stopnie(Math.atan2(f[2], g[2])) } } };
  });
  const wezel = new Map(wezly.map((v) => [v.id, v]));
  const stary = new Map(u.wezly.map((v) => [v.id, v]));
  const prety = u.prety.map((p) => {
    const y = obr(wiersz(osiePreta(stary.get(p.od)!, stary.get(p.do)!, p.obrot).osie, 1));
    const { osie } = osiePreta(wezel.get(p.od)!, wezel.get(p.do)!);
    const na = (k: 1 | 2) => wiersz(osie, k).reduce((s, v, i) => s + v * y[i]!, 0);
    return { ...p, obrot: stopnie(Math.atan2(-na(2), na(1))) };
  });
  // Osiadania są zapisane w osiach podpory, więc obracają się razem z nią.
  const obciazenia = u.obciazenia.flatMap((o): ObciazenieUkladu | ObciazenieUkladu[] => {
    switch (o.rodzaj) {
      case 'silaWezla': return { ...o, ...katyKierunku(obr(kierunekSily(o))) };
      case 'momentWezla': { const [a, b, c] = obr(osMomentu(o)); return { ...o, ...katyKierunku([a, c, -b]) }; }
      case 'sila':
      case 'liniowe': return o.wzgledem === 'preta' ? o : { ...o, ...katyKierunku(obr(kierunekSily(o))) };
      case 'moment': {
        if (o.wzgledem === 'preta') return o;
        // Moment pręta nie ma pochylenia, więc po obrocie zapisujemy go względem pręta, a część wzdłuż niego jako skręcanie.
        const p = u.prety.find((q) => q.id === o.prety[0])!;
        const { osie } = osiePreta(stary.get(p.od)!, stary.get(p.do)!, p.obrot);
        const v = osMomentu({ kat: o.kat });
        const na = (k: 0 | 1 | 2) => wiersz(osie, k).reduce((s, q, i) => s + q * v[i]!, 0);
        const { id, przypadek, prety: ciag, x } = o;
        return [
          { ...o, wzgledem: 'preta', M: o.M * Math.hypot(na(1), na(2)), kat: stopnie(Math.atan2(-na(1), -na(2))) },
          { id: `${id}-T`, przypadek, prety: ciag, x, rodzaj: 'skrecajacy', T: o.M * na(0) },
        ];
      }
      case 'skrecajacy':
      case 'skrecajace_liniowe':
      case 'pojazd':
      case 'temperatura':
      case 'osiadanie': return o;
    }
  });
  return { ...u, wezly, prety, obciazenia };
}

/**
 * Ręka, która rysuje konstrukcję prawdziwą myszą i klawiaturą i liczy, ile to kosztuje. Czas to szacunek z modelu naciśnięć i ruchów (KLM z prawem
 * Fittsa), ten sam co w research/24, dla kogoś, kto już zna program. To nie jest pomiar na ludziach.
 */
import type { Locator, Page } from '@playwright/test';
import { RODZAJE_PODPOR, type IdRodzajuPodpory, type RodzajPodpory } from '@strzemie/silnik';
import { jestObok } from './lista.ts';
import { jestCienki, miejsce, pionowy, punkt, type Gdzie, type Schemat } from './schematy.ts';
import { ustoi } from './zaplecze.ts';

type Px = [number, number];
interface Punkt { x: number; y: number; z: number }
interface Kamera { az: number; el: number; s: number; srodek: Punkt; cx: number; cy: number }

export const rysunek = (page: Page): Locator => page.getByRole('group', { name: /^Rysunek konstrukcji/ });
export const narzedzie = (page: Page, nazwa: 'Pręt' | 'Podpora' | 'Przegub' | 'Siła' | 'Obciążenie' | 'Moment'): Locator => page.getByRole('group', { name: 'Narzędzia' }).getByRole('button', { name: nazwa });

/** Gdzie na ekranie jest punkt konstrukcji, z tej samej kamery, którą widać. */
export async function naRysunku(gdzie: Locator, p: Punkt): Promise<Px> {
  await ustoi(gdzie.page(), () => gdzie.getAttribute('data-kamera'));

  const [k, r] = await gdzie.evaluate((el) => [JSON.parse(el.getAttribute('data-kamera')!), el.getBoundingClientRect().toJSON()] as [Kamera, { x: number; y: number }]);
  const [sa, ca, se, ce] = [Math.sin(k.az), Math.cos(k.az), Math.sin(k.el), Math.cos(k.el)];
  const [dx, dy, dz] = [p.x - k.srodek.x, p.y - k.srodek.y, p.z - k.srodek.z];
  return [r.x + k.cx + k.s * (ca * dx - sa * dz), r.y + k.cy - k.s * (-sa * se * dx + ce * dy - ca * se * dz)];
}

export const naEkranie = (page: Page, p: Punkt): Promise<Px> => naRysunku(rysunek(page), p);

export const obrazStoi = (gdzie: Locator): Promise<string> => ustoi(gdzie.page(), () => gdzie.innerHTML());

async function skala(page: Page): Promise<number> {
  return (JSON.parse((await rysunek(page).getAttribute('data-kamera'))!) as Kamera).s;
}

export class Reka {
  klikniecia = 0;
  klawisze = 0;
  czas = 0;
  private x = 700;
  private y = 450;
  private gdzie: 'mysz' | 'klawiatura' = 'mysz';
  readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }
  private dlon(g: 'mysz' | 'klawiatura'): void {
    if (this.gdzie !== g) this.czas += 0.4;
    this.gdzie = g;
  }
  /** Namysł przed każdą nową rzeczą. */
  mysl(): void {
    this.czas += 1.35;
  }
  private async ruch(x: number, y: number, cel: number, kroki = 3): Promise<void> {
    this.czas += 0.23 + 0.166 * Math.log2(Math.hypot(x - this.x, y - this.y) / cel + 1);
    [this.x, this.y] = [x, y];
    await this.page.mouse.move(x, y, { steps: kroki });
  }
  async kliknij([x, y]: Px, cel = 28): Promise<void> {
    this.dlon('mysz');
    await this.ruch(x, y, cel);
    this.czas += 0.2;
    this.klikniecia++;
    await this.page.mouse.down();
    await this.page.mouse.up();
  }
  async najedz([x, y]: Px): Promise<void> {
    this.dlon('mysz');
    await this.ruch(x, y, 28);
  }
  async pociagnij(a: Px, b: Px): Promise<void> {
    this.dlon('mysz');
    await this.ruch(...a, 28);
    await this.page.mouse.down();
    await this.ruch(...b, 28, 6);
    this.czas += 0.2;
    this.klikniecia++;
    await this.page.mouse.up();
  }
  async klawisz(k: string): Promise<void> {
    this.dlon('klawiatura');
    this.klawisze++;
    this.czas += 0.28;
    await this.page.keyboard.press(k);
  }
  async pisz(t: string): Promise<void> {
    for (const z of t) await this.klawisz(z === ' ' ? 'Space' : z);
  }
  async przycisk(l: Locator): Promise<void> {
    await l.scrollIntoViewIfNeeded();
    const r = (await l.boundingBox())!;
    await this.kliknij([r.x + r.width / 2, r.y + r.height / 2], Math.min(r.width, r.height));
  }
}

const pl = (v: number): string => String(Math.round(v * 1000) / 1000).replace('.', ',');
const roznica = (a: Punkt, b: Punkt): number => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

/** Rozkłada pręty na ciągi: nowy węzeł prowadzi dalej, a koniec na czymś, co już stoi, zamyka ciąg. */
function ciagi(s: Schemat, prety: readonly (readonly [number, number])[]): number[][] {
  const zostalo = new Set(prety.keys());
  const stoi = new Set<number>();
  const wynik: number[][] = [];
  const prosto = (a: number, b: number, c: number): number => {
    const [A, B, C] = [a, b, c].map((i) => punkt(s.wezly[i]!)) as [Punkt, Punkt, Punkt];
    return ((B.x - A.x) * (C.x - B.x) + (B.y - A.y) * (C.y - B.y) + (B.z - A.z) * (C.z - B.z)) / roznica(A, B) / roznica(B, C);
  };
  const idz = (start: number): { trasa: number[]; uzyte: number[] } => {
    const [z, w, trasa, uzyte] = [new Set(zostalo), new Set(stoi).add(start), [start], [] as number[]];
    for (;;) {
      const tu = trasa.at(-1)!;
      const dalej = [...z].filter((i) => prety[i]!.includes(tu)).map((i) => [i, prety[i]![0] === tu ? prety[i]![1] : prety[i]![0]] as const)
        .sort((a, b) => Number(w.has(a[1])) - Number(w.has(b[1])) || (trasa.length > 1 ? prosto(trasa.at(-2)!, tu, b[1]) - prosto(trasa.at(-2)!, tu, a[1]) : 0))[0];
      if (!dalej) return { trasa, uzyte };
      z.delete(dalej[0]);
      uzyte.push(dalej[0]);
      trasa.push(dalej[1]);
      if (w.has(dalej[1])) return { trasa, uzyte };
      w.add(dalej[1]);
    }
  };
  while (zostalo.size > 0) {
    const ocena = ({ trasa }: { trasa: number[] }) => trasa.length - (stoi.has(trasa[0]!) || stoi.size === 0 ? 0 : 0.5);
    const naj = s.wezly.map((_, i) => idz(i)).filter((t) => t.trasa.length > 1).reduce((a, b) => (ocena(b) > ocena(a) ? b : a));
    naj.uzyte.forEach((i) => zostalo.delete(i));
    naj.trasa.forEach((w) => stoi.add(w));
    wynik.push(naj.trasa);
  }
  return wynik;
}

export async function narysuj(r: Reka, s: Schemat): Promise<void> {
  const { page } = r;
  const E = (p: Punkt) => naEkranie(page, p);
  const przestrzen = s.wezly.some(([, , z = 0]) => z !== 0);
  /** Czy w to miejsce da się trafić kliknięciem, czy trzeba je wpisać. */
  const naSiatce = async (p: Punkt) => {
    const s1 = await skala(page);
    const krok = [0.1, 0.25, 0.5, 1, 2, 5].find((v) => v * s1 >= 18)!;
    return [p.x, p.y, p.z].every((v) => Math.abs(v / krok - Math.round(v / krok)) < 1e-6);
  };
  if (s.kratownica) {
    r.mysl();
    await r.przycisk(page.getByRole('button', { name: 'Kratownica', exact: true }));
  }
  if (przestrzen) {
    r.mysl();
    await r.przycisk(page.getByRole('button', { name: 'Z ukosa' }));
  }

  // Pręty leżące na sobie rysuje się każdy osobno, od końca do końca.
  const prety = s.naSobie ? [[4, 5], [6, 7], [0, 3]] as const : s.prety;
  const stoi = new Set<number>();
  for (const c of ciagi(s, prety)) {
    r.mysl();
    const W = (i: number) => punkt(s.wezly[c[i]!]!);
    if (c.length === 2 && stoi.has(c[0]!) && stoi.has(c[1]!)) {
      await r.pociagnij(await E(W(0)), await E(W(1)));
      continue;
    }
    await r.kliknij(await E(W(0)));
    stoi.add(c[0]!);
    for (let i = 1; i < c.length; i++) {
      const [x, y] = await E(W(i));
      const widac = x > 340 && x < 1420 && y > 76 && y < 880;
      if (stoi.has(c[i]!) || ((await naSiatce(W(i))) && widac)) await r.kliknij([x, y]);
      else {
        // Miejsce spoza siatki wpisuje się tak, jak podaje je zadanie: ile w prawo i ile w górę.
        r.mysl();
        const [ox, oy] = await E(W(i - 1));
        await page.mouse.move(ox + 40, oy - 30, { steps: 2 });
        const [prawo, gora, glab] = [W(i).x - W(i - 1).x, W(i).y - W(i - 1).y, W(i - 1).z - W(i).z];
        await r.pisz((przestrzen ? [prawo, glab, gora] : [prawo, gora]).map(pl).join(' '));
        await r.klawisz('Enter');
      }
      if (i === c.length - 1 && !stoi.has(c[i]!)) await r.klawisz('Escape');
      stoi.add(c[i]!);
    }
    c.forEach((w) => stoi.add(w));
  }
  if (s.naSobie) {
    await r.klawisz('Escape');
    for (const w of s.naSobie) {
      r.mysl();
      await r.kliknij(await E(punkt(s.wezly[w]!)));
      await r.przycisk(page.getByRole('button', { name: 'Połóż jeden na drugim' }));
    }
  }

  // Podpory po kolei, każdy rodzaj raz wybrany.
  let rodzaj: IdRodzajuPodpory | null = null;
  for (const [i, [nowy, kat = 0, wBok]] of Object.entries(s.podpory).toSorted((a, b) => a[1][0].localeCompare(b[1][0]))) {
    if (rodzaj !== nowy) {
      r.mysl();
      await r.klawisz('u');
      if (nowy !== 'przegubowaNieprzesuwna' || rodzaj) {
        const { nazwa, inaczej }: RodzajPodpory = RODZAJE_PODPOR[nowy];
        const kafelek = page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: inaczej ? `${nazwa}, ${inaczej}` : nazwa, exact: true });
        if (!(await jestObok(page.getByRole('group', { name: 'Rodzaj podpory' }), kafelek))) await r.przycisk(page.getByRole('button', { name: 'Rzadsze podpory' }));
        await r.przycisk(kafelek);
      }
      rodzaj = nowy;
    }
    await r.kliknij(await E(punkt(s.wezly[Number(i)]!)));
    for (let k = 0; k < kat; k += 90) await r.przycisk(page.getByRole('button', { name: 'Obróć o 90°' }));
    if (wBok) await r.przycisk(page.getByRole('checkbox', { name: 'Trzyma też w bok' }));
  }
  if (s.przeguby || s.przegubyPreta) {
    r.mysl();
    await r.klawisz('g');
    for (const w of s.przeguby ?? []) await r.kliknij(await E(punkt(s.wezly[w]!)));
    for (const [p, w] of s.przegubyPreta ?? []) await r.kliknij(await E(miejsce(s, { pret: p, t: s.prety[p]![0] === w ? 0.2 : 0.8 })));
  }

  const poloz = async (co: readonly { gdzie: Punkt; k: readonly number[]; v: number; potem?: () => Promise<void> }[]) => {
    let [ostatnia, kierunek] = [10, '0,-1,0'];
    for (const { gdzie, k, v, potem } of [...co].sort((a, b) => a.v - b.v)) {
      const a = await E(gdzie);
      if (String(k) === kierunek) await r.kliknij(a);
      else {
        // Pierwszą siłę w nowym kierunku ciągnie się tam, gdzie ma pchać.
        const b = await E({ x: gdzie.x + k[0]!, y: gdzie.y + k[1]!, z: gdzie.z + k[2]! });
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        await r.pociagnij(a, [a[0] + ((b[0] - a[0]) / d) * 60, a[1] + ((b[1] - a[1]) / d) * 60]);
        kierunek = String(k);
      }
      if (v !== ostatnia) {
        r.mysl();
        await r.pisz(pl(v));
        await r.klawisz('Enter');
        ostatnia = v;
      }
      await potem?.();
    }
  };
  /** Miejsce siły na pręcie, gdy nie stoi ona w połowie. */
  const odPoczatku = (g: Exclude<Gdzie, number>) => async () => {
    const [a, b] = [miejsce(s, g, 0), miejsce(s, g, 1)];
    r.mysl();
    const pole = page.getByRole('region', { name: /^Siła/ }).getByRole('textbox', { name: /^Od / });
    await r.przycisk(pole);
    await r.klawisz('ControlOrMeta+a');
    await r.pisz(pl(roznica(a, b) * g.t));
    await r.klawisz('Enter');
  };
  if (s.sily) {
    r.mysl();
    await r.klawisz('s');
    await poloz(s.sily.map(([g, k, v]) => (typeof g === 'number' ? { gdzie: miejsce(s, g), k, v } : { gdzie: miejsce(s, g, 0.5), k, v, ...(g.t !== 0.5 && { potem: odPoczatku(g) }) })));
  }
  if (s.rozlozone) {
    r.mysl();
    await r.klawisz('q');
    await poloz(s.rozlozone.map(([p, k, v]) => ({ gdzie: miejsce(s, { pret: p, t: 0.4 }), k, v })));
  }
  if (s.momenty) {
    r.mysl();
    await r.przycisk(narzedzie(page, 'Moment'));
    await poloz(s.momenty.map(([w, v]) => ({ gdzie: punkt(s.wezly[w]!), k: [0, -1, 0], v })));
  }
  if (!s.kratownica) {
    for (const [i] of s.prety.entries()) {
      // Program sam daje słupom 300 × 300, a pozostałym 300 × 500.
      if (jestCienki(s, i) === pionowy(s, i)) continue;
      r.mysl();
      await r.najedz(await E(miejsce(s, { pret: i, t: 0.33 })));
      await r.klawisz('t');
    }
  }
}

export function gestySchematu(s: Schemat): string[] {
  const stoi = new Set<number>();

  const zamyka = ciagi(s, s.prety).some((c) => {
    const stalo = c.length === 2 && c.every((w) => stoi.has(w));

    c.forEach((w) => stoi.add(w));

    return stalo;
  });

  const wymagane: readonly (readonly [boolean, string])[] = [
    [zamyka, 'pręt pociągnięty między węzłami'],
    [s.wezly.some((w) => w.some((v = 0) => v % 0.5 !== 0)), 'wymiar wpisany z klawiatury'],
    [s.wezly.some(([, , z = 0]) => z !== 0), 'rysowanie w głąb'],
    [s.kratownica ?? false, 'kratownica'],
    [s.naSobie !== undefined, 'pręt położony na drugim'],
    [Object.values(s.podpory).some(([, , wBok]) => wBok), 'podpora trzyma w bok'],
    [Object.values(s.podpory).some(([, kat = 0]) => kat > 0), 'podpora obrócona'],
    [s.przeguby !== undefined, 'przegub w węźle'],
    [s.przegubyPreta?.some(([p, w]) => s.prety[p]?.[0] === w) ?? false, 'przegub na początku jednego pręta'],
    [s.przegubyPreta?.some(([p, w]) => s.prety[p]?.[1] === w) ?? false, 'przegub na końcu jednego pręta'],
    [s.momenty !== undefined, 'moment'],
    [s.rozlozone !== undefined, 'obciążenie rozłożone'],
    [s.sily?.some(([g]) => !(g instanceof Object)) ?? false, 'siła w węźle'],
    [s.sily?.some(([g]) => g instanceof Object && g.t === 0.5) ?? false, 'siła w połowie pręta'],
    [s.sily?.some(([g]) => g instanceof Object && g.t !== 0.5) ?? false, 'siła w podanym miejscu pręta'],
    [!s.kratownica && s.prety.some((_, i) => jestCienki(s, i) !== pionowy(s, i)), 'inny przekrój pręta'],
  ];

  return [
    ...wymagane.flatMap(([jest, nazwa]) => (jest ? [nazwa] : [])),
    ...Object.values(s.podpory).map(([rodzaj]) => `podpora ${rodzaj}`),
    ...[...(s.sily ?? []), ...(s.rozlozone ?? [])].map(([, kierunek]) => `kierunek ${kierunek.join(' ')}`),
  ];
}

export function schematyNaKazdyGest(schematy: readonly Schemat[]): Schemat[] {
  const brakuje = new Set(schematy.flatMap(gestySchematu));

  const wybrane: Schemat[] = [];

  while (brakuje.size > 0) {
    const nowych = (s: Schemat) => new Set(gestySchematu(s).filter((gest) => brakuje.has(gest))).size;

    const najlepszy = schematy.reduce((a, b) => (nowych(b) > nowych(a) ? b : a));

    wybrane.push(najlepszy);
    gestySchematu(najlepszy).forEach((gest) => brakuje.delete(gest));
  }

  return wybrane.toSorted((a, b) => a.nr - b.nr);
}

/** Wspólna podstawa skryptów eksperymentu: plan, pliki zbiorów i skróty SHA-256. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { FORMATY, IDY_ZAKRESOW, jsonNaZestaw, NAZWY_WARIANTU, WARIANTY, WEJSCIA, WIELKOSCI, zProgi, type Format, type IdZbioru, type Nazwy, type Wariant, type Zestaw } from '@strzemie/zestaw';
import { generujZestaw, metodaZPliku, type MetodaDoOceny } from '@strzemie/zestaw/node';

/** Katalog z planem i wynikami. Zmienna środowiskowa pozwala przećwiczyć cały przebieg na kopii. */
const KATALOG = process.env.STRZEMIE_EKSPERYMENT ?? import.meta.dirname;
export const plik = (...czesci: string[]): string => join(KATALOG, ...czesci);

export const sha256 = (tresc: string): string => createHash('sha256').update(tresc).digest('hex');
export const czytaj = (sciezka: string): string => readFileSync(sciezka, 'utf8');
export function zapisz(sciezka: string, tresc: string): void {
  mkdirSync(dirname(sciezka), { recursive: true });
  writeFileSync(sciezka, tresc);
}
export const naJson = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/** Kończy skrypt zdaniem dla człowieka zamiast śladu stosu. */
export function przerwij(powod: string, kod = 1): never {
  console.error(powod);
  process.exit(kod);
}

// --- Plan ---

const ZBIORY_JAWNE = ['pokazowy', 'sprawdzajacy', 'kalibracyjny'] as const;
const ZBIORY_TESTOWE = ['testowy', 'poza_zakresem', 'trudny'] as const;
export type ZbiorJawny = (typeof ZBIORY_JAWNE)[number];
export type ZbiorTestowy = (typeof ZBIORY_TESTOWE)[number];

/** Wariant polecenia, a po nim liczba belek w tabeli. `A` widział cały zbiór pokazowy, `A60` jego pierwszych 60 belek. */
const zIdWariantu = z.string().regex(/^[ABC]([1-9]\d*)?$/);
export interface OpisWariantu {
  wariant: Wariant;
  /** null = cały zbiór pokazowy. */
  belek: number | null;
}
export const opisWariantu = (id: string): OpisWariantu => ({ wariant: zIdWariantu.parse(id)[0] as Wariant, belek: id.length > 1 ? Number(id.slice(1)) : null });
export const nazwyWariantu = (id: string): Nazwy => NAZWY_WARIANTU[opisWariantu(id).wariant];

const zOdniesienie = z.strictObject({
  /** Katalog zamkniętego eksperymentu, liczony od katalogu z planem. */
  katalog: z.string(),
  zamrozenie: z.string(),
  wariant: z.enum(WARIANTY),
});

const zPlan = z.strictObject({
  model: z.string(),
  wysilek: z.string(),
  /** Niezależne próby na wariant i najwięcej rund poprawek w próbie. */
  prob: z.number().int().positive(),
  poprawek: z.record(zIdWariantu, z.number().int().nonnegative()),
  /** Próby, które mają mniej poprawek niż reszta, np. `A60-5`. */
  wyjatki: z.record(z.string(), z.number().int().nonnegative()).optional(),
  /** Najwięcej zapytań do modelu w całym eksperymencie, razem z kontrolą. Pilnuje tego `sesja.ts`. */
  zapytan: z.number().int().positive().optional(),
  /** Zamknięty eksperyment, z którego bierzemy polecenia i kod do porównania. */
  odniesienie: zOdniesienie.optional(),
  /** Ziarna zbiorów testowych nie są w planie, bo biorą się ze skrótu zamrożonego kodu. */
  ziarna: z.record(z.enum(ZBIORY_JAWNE), z.number().int()),
  zbiory: z.record(z.enum([...ZBIORY_JAWNE, ...ZBIORY_TESTOWE]), z.array(z.strictObject({ zakres: z.enum(IDY_ZAKRESOW), liczba: z.number().int().positive() }))),
  progi: zProgi,
});
export type Plan = z.infer<typeof zPlan>;

export interface WczytanyPlan {
  plan: Plan;
  sha256: string;
  /** Treść oznaczonego bloku PLAN.md: `koncowka`, `poprawka` albo wariant. Czego plan nie ma, to bierze bez zmian z planu odniesienia. */
  blok: (nazwa: string) => string;
}

/** PLAN.md jest jedynym źródłem liczb i poleceń, więc skrypty czytają je z oznaczonych bloków kodu. */
export function wczytajPlan(katalog = KATALOG): WczytanyPlan {
  const tekst = czytaj(join(katalog, 'PLAN.md'));
  const wlasny = (nazwa: string): string | undefined => new RegExp(`^\`\`\`+\\w+ ${nazwa}\\n([\\s\\S]*?)^\`\`\`+$`, 'm').exec(tekst)?.[1];
  const brak = (nazwa: string): never => przerwij(`PLAN.md nie ma bloku „${nazwa}”.`);
  const plan = zPlan.parse(JSON.parse(wlasny('plan') ?? brak('plan')));
  const dawny = plan.odniesienie && wczytajPlan(join(katalog, plan.odniesienie.katalog));
  return { plan, sha256: sha256(tekst), blok: (nazwa) => wlasny(nazwa) ?? dawny?.blok(nazwa) ?? brak(nazwa) };
}

export const poprawekWProbie = (plan: Plan, id: string, proba: number): number => plan.wyjatki?.[`${id}-${proba}`] ?? plan.poprawek[id] ?? 0;

// --- Skróty ---

export const zSkroty = z.strictObject({
  plan: z.string(),
  zbiory: z.record(z.enum(ZBIORY_JAWNE), z.string()),
  polecenia: z.record(zIdWariantu, z.string()),
});
export type Skroty = z.infer<typeof zSkroty>;

/** Skróty zapisane przez `przygotuj`. Plan zmieniony po ich zapisaniu zatrzymuje eksperyment. */
export function wczytajSkroty(planSha: string): Skroty {
  if (!existsSync(plik('skroty.json'))) przerwij('Najpierw uruchom: node eksperyment/przygotuj.ts');
  const skroty = zSkroty.parse(JSON.parse(czytaj(plik('skroty.json'))));
  if (skroty.plan !== planSha) przerwij('PLAN.md zmienił się po zapisaniu skrótów. Zamrożonego planu nie wolno zmieniać.');
  return skroty;
}

// --- Zbiory ---

export const generujZbior = (plan: Plan, zbior: ZbiorJawny | ZbiorTestowy, ziarno: number, pomin?: ReadonlySet<string>): Promise<Zestaw> =>
  generujZestaw({ zbior, ziarno, czesci: plan.zbiory[zbior], ...(pomin ? { pomin } : {}) });

/** Zapisuje zbiór we wszystkich formatach i oddaje skrót pliku JSON. */
export function zapiszZbior(zestaw: Zestaw, zbior: IdZbioru): string {
  for (const f of Object.keys(FORMATY) as Format[]) zapisz(plik('zbiory', `${zbior}${FORMATY[f].rozszerzenie}`), FORMATY[f].zapisz(zestaw));
  return sha256(FORMATY.json.zapisz(zestaw));
}

export function wczytajZbior(zbior: ZbiorJawny, skroty: Skroty): Zestaw {
  const tekst = czytaj(plik('zbiory', `${zbior}.json`));
  if (sha256(tekst) !== skroty.zbiory[zbior]) przerwij(`Plik zbioru ${zbior} jest inny niż przy zapisaniu skrótów.`);
  return jsonNaZestaw(tekst);
}

// --- Próby ---

export const katalogRundy = (wariant: string, proba: number, runda: number): string => plik('proby', `${wariant}-${proba}`, `runda-${runda}`);

export const poleceniePliku = (wariant: string, proba: number, runda: number): string =>
  (runda === 0 ? plik('wejscie', wariant, 'polecenie.md') : join(katalogRundy(wariant, proba, runda), 'polecenie.md'));

/** Argumenty `<wariant> <próba> <runda>`. */
export function argumentyProby(plan: Plan): { wariant: string; proba: number; runda: number } {
  const [w, p, r = '0'] = process.argv.slice(2);
  const warianty = Object.keys(plan.poprawek);
  const wariant = warianty.find((v) => v === w);
  const [proba, runda] = [Number(p), Number(r)];
  if (!wariant || !Number.isInteger(proba) || proba < 1 || proba > plan.prob || !Number.isInteger(runda) || runda < 0) {
    przerwij(`Podaj wariant (${warianty.join(', ')}), numer próby (1 do ${plan.prob}) i rundę, np. ${warianty[0]} 1 0.`);
  }
  const najwiecej = poprawekWProbie(plan, wariant, proba);
  if (runda > najwiecej) przerwij(`Plan dopuszcza dla próby ${wariant}-${proba} najwyżej ${najwiecej} rund poprawek.`);
  return { wariant, proba, runda };
}

/** Kto i jak napisał kod. Zapisuje to `uruchom-probe.ts`. */
export const zAutor = z.object({ model: z.string(), data: z.string(), ustawienia: z.string(), polecenieSha256: z.string() });
export type Autor = z.infer<typeof zAutor>;

/** Wynik próby na zbiorze sprawdzającym: tylko zbiorcze miary, bo z tego pliku powstaje polecenie poprawki. */
export const zWynikProby = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(false), bledy: z.array(z.string()) }),
  z.object({
    ok: z.literal(true),
    zlozonosc: z.object({ dzialania: z.number(), stale: z.number(), linie: z.number() }),
    /** Średnia z pięciu kar. Według niej wybieramy próbę. */
    kara: z.number(),
    wielkosci: z.record(z.enum(WIELKOSCI), z.object({
      kara: z.number(), mape: z.number(), p95: z.number(), niebezpieczneOPonad5: z.number(), najgorszeQ: z.number(),
    })),
  }),
]);
export type WynikProby = z.infer<typeof zWynikProby>;

/** Kara kolejnych prób na zbiorze kalibracyjnym, osobno dla każdego rozmiaru tabeli. null = próba bez działającego kodu. */
export const zKaryProb = z.record(z.string(), z.array(z.number().nullable()));
export type KaryProb = z.infer<typeof zKaryProb>;

// --- GBR ---

/** Model drzewiasty jako punkt odniesienia. Uczy się na zbiorze pokazowym w Pythonie, a tu trafiają tylko jego szacunki. */
export function metodaGbr(pokazowy: Zestaw, cele: readonly Zestaw[]): MetodaDoOceny {
  const roboczy = mkdtempSync(join(tmpdir(), 'strzemie-gbr-'));
  try {
    const pliki = [pokazowy, ...cele].map((z_, i) => {
      const sciezka = join(roboczy, `${i}.csv`);
      writeFileSync(sciezka, FORMATY.csv.zapisz(z_));
      return sciezka;
    });
    const proces = spawnSync('uv', ['run', '--quiet', '--managed-python', '--script', join(import.meta.dirname, 'gbr.py'), WEJSCIA.join(','), WIELKOSCI.join(','), ...pliki], { encoding: 'utf8' });
    if (proces.status !== 0) przerwij(`GBR się nie policzył: ${proces.error?.message ?? proces.stderr}`);
    const wyniki = JSON.parse(proces.stdout) as Record<string, number[][]>;
    const wedlugZestawu = new Map(cele.map((c, i) => [c.rekordy[0]!.id, wyniki[basename(pliki[i + 1]!)]!]));
    return metodaZPliku({ id: 'gbr', nazwa: `GBR z ${pokazowy.rekordy.length} belek`, rodzaj: 'gbr' }, (zestaw) => wedlugZestawu.get(zestaw.rekordy[0]!.id)!);
  } finally {
    rmSync(roboczy, { recursive: true });
  }
}

import { z } from 'zod';
import { ZACZATKI_NOWEGO } from '../nowy.ts';
import { pole, poleSciezki, type OpisPola } from '../pola.ts';
import { polaSlownika } from '../slownik-pol.ts';
import { OPISY, RODZAJE_OPISU, type RodzajOpisu } from '../rodzaje/schematy.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';

interface Schemat {
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  description?: string;
  properties?: Record<string, Schemat>;
  required?: string[];
  oneOf?: Schemat[];
  anyOf?: Schemat[];
  items?: Schemat;
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  propertyNames?: { enum?: string[] };
  additionalProperties?: Schemat | false;
}

const WIELKA = 1e9;

const zakres = ({ minimum, exclusiveMinimum, maximum }: Schemat): string => [
  exclusiveMinimum !== undefined && exclusiveMinimum > -WIELKA && `> ${exclusiveMinimum}`, minimum !== undefined && minimum > -WIELKA && `od ${minimum}`, maximum !== undefined && maximum < WIELKA && `do ${maximum}`,
].filter(Boolean).join(' ');

const zOpisem = (s: Schemat, t: string, klucz = '', p: OpisPola | null = null): string => {
  const grupa = s.const !== undefined || s.properties !== undefined || s.propertyNames?.enum !== undefined || s.items !== undefined || (s.oneOf ?? s.anyOf)?.some((w) => w.properties !== undefined);
  const slowa = [...(grupa ? [] : [p?.nazwa === klucz ? undefined : p?.nazwa, p?.jednostka]), s.description].filter(Boolean).join(', ');

  return slowa ? `${t} (${slowa})` : t;
};

const NAZWY_TYPOW = new Map([['number', 'liczba'], ['integer', 'całkowita'], ['string', 'tekst'], ['boolean', 'true|false'], ['null', 'null']]);

function typPola(s: Schemat, rodzic: string): string {
  const warianty = s.oneOf ?? s.anyOf;

  if (s.const !== undefined) return JSON.stringify(s.const);

  if (s.enum) return s.enum.map(String).join('|');

  if (warianty) return warianty.map((w) => typPola(w, rodzic)).join(' albo ');

  if (s.items) return `lista [${typPola(s.items, rodzic)}]`;

  if (s.properties || s.propertyNames?.enum) return `{${polaObiektu(s, rodzic)}}`;
  const nazwa = [s.type ?? []].flat().map((t) => NAZWY_TYPOW.get(t) ?? t).join(' albo ');

  return [nazwa, zakres(s)].filter(Boolean).join(' ');
}

const polaObiektu = (s: Schemat, rodzic: string): string => Object.entries({ ...s.properties, ...polaSlownika(s) }).map(([n, p]) => `${n}${s.required?.includes(n) ? '' : '?'}: ${zOpisem(p, typPola(p, n), n, pole(rodzic, n))}`).join(', ');

const naSchemat = (s: z.ZodType): Schemat => z.toJSONSchema(s, { unrepresentable: 'any', io: 'input' }) as Schemat;

const warianty = (s: z.ZodType, rodzic: string): string[] => {
  const j = naSchemat(s);

  return (j.oneOf ?? j.anyOf ?? [j]).map((w) => zOpisem(w, typPola(w, rodzic)));
};

const pola = (s: z.ZodType): string[] => {
  const j = naSchemat(s);

  return Object.entries(j.properties ?? {}).map(([n, p]) => `${n}: ${zOpisem(p, typPola(p, n.split('.').at(-1)!), n, poleSciezki(n))}`);
};

export const opis = narzedzie({
  nazwa: 'opis',
  tytul: 'Pola i przykłady',
  dostep: 'odczyt',
  opis: [
    'Pola, jednostki, zakresy i gotowe przykłady dla jednego rodzaju dokumentu. Wywołaj przed pierwszym dodaj i gdy nie znasz ścieżki pola.',
    'Z dodaj podaje tylko pola tej jednej części. Z czego: nowy podaje wymiary nowych dokumentów. Rygiel ramy, żebro i podciąg mają pola belki.',
    'Nie mówi nic o otwartym dokumencie ani o wymaganiach normy.',
  ].join(' '),
  wejscie: z.object({ czego: z.enum([...RODZAJE_OPISU, 'nowy']), dodaj: z.string().max(20).optional().describe('np. obciazenie') }),
  wynik: z.object({ sciezki: z.array(z.string()), pola: z.array(z.string()), dodaj: z.record(z.string(), z.array(z.string())), przyklady: z.array(z.string()) }),
  wykonaj: async ({ czego, dodaj }) => {
    if (czego === 'nowy') return { sciezki: [], pola: Object.entries(ZACZATKI_NOWEGO).map(([k, v]) => `${k}: ${v.parametry.map((p) => `${p.klucz} (${p.opis})`).join(', ') || 'bez wymiarów'}`), dodaj: {}, przyklady: ['{"co":"nowy","rodzaj":"strop","wymiary":{"dlugosc":20,"szerokosc":13}}'] };
    const o = OPISY[czego as RodzajOpisu];

    if (dodaj !== undefined) {
      const s = o.dodawane[dodaj];

      if (!s) throw new BladNarzedzia(zdanie`${czego} nie przyjmuje ${cudze(dodaj)}. Można dodać: ${idy(Object.keys(o.dodawane))}.`);

      return { sciezki: [], pola: [], dodaj: { [dodaj]: warianty(s, dodaj) }, przyklady: o.przyklady.filter((p) => JSON.stringify(p).includes(`"${dodaj}"`)).map((p) => JSON.stringify(p)) };
    }

    return { sciezki: pola(o.wlasnePola), pola: pola(o.schemat), dodaj: Object.fromEntries(Object.keys(o.dodawane).map((k) => [k, ['pola poda opis z tym słowem w dodaj']])), przyklady: o.przyklady.map((p) => JSON.stringify(p)) };
  },
});

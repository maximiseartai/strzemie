import { z } from 'zod';
import { ZACZATKI_NOWEGO } from '../nowy.ts';
import { OPISY, RODZAJE_OPISU, type RodzajOpisu } from '../rodzaje/schematy.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';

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
}

const WIELKA = 1e9;
const zakres = ({ minimum, exclusiveMinimum, maximum }: Schemat): string => [
  exclusiveMinimum !== undefined && exclusiveMinimum > -WIELKA && `> ${exclusiveMinimum}`, minimum !== undefined && minimum > -WIELKA && `od ${minimum}`, maximum !== undefined && maximum < WIELKA && `do ${maximum}`,
].filter(Boolean).join(' ');

const zOpisem = (s: Schemat, t: string): string => (s.description ? `${t} (${s.description})` : t);

function typPola(s: Schemat): string {
  const warianty = s.oneOf ?? s.anyOf;
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (s.enum) return s.enum.map(String).join('|');
  if (warianty) return warianty.map(typPola).join(' albo ');
  if (s.items) return `lista [${typPola(s.items)}]`;
  if (s.properties) return `{${polaObiektu(s)}}`;
  const nazwa = { number: 'liczba', integer: 'całkowita', string: 'tekst', boolean: 'true|false', null: 'null' }[String(s.type)] ?? '';
  return [nazwa, zakres(s)].filter(Boolean).join(' ');
}
const polaObiektu = (s: Schemat): string => Object.entries(s.properties ?? {}).map(([n, p]) => `${n}${s.required?.includes(n) ? '' : '?'}: ${zOpisem(p, typPola(p))}`).join(', ');

const naSchemat = (s: z.ZodType): Schemat => z.toJSONSchema(s, { unrepresentable: 'any', io: 'input' }) as Schemat;
const warianty = (s: z.ZodType): string[] => { const j = naSchemat(s); return (j.oneOf ?? j.anyOf ?? [j]).map((w) => zOpisem(w, typPola(w))); };
const pola = (s: z.ZodType): string[] => { const j = naSchemat(s); return Object.entries(j.properties ?? {}).map(([n, p]) => `${n}: ${zOpisem(p, typPola(p))}`); };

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
      if (!s) throw new BladNarzedzia(`${czego} nie przyjmuje „${dodaj}”. Można dodać: ${Object.keys(o.dodawane).join(', ')}.`);
      return { sciezki: [], pola: [], dodaj: { [dodaj]: warianty(s) }, przyklady: o.przyklady.filter((p) => JSON.stringify(p).includes(`"${dodaj}"`)).map((p) => JSON.stringify(p)) };
    }
    return { sciezki: pola(o.wlasnePola), pola: pola(o.schemat), dodaj: Object.fromEntries(Object.keys(o.dodawane).map((k) => [k, ['pola poda opis z tym słowem w dodaj']])), przyklady: o.przyklady.map((p) => JSON.stringify(p)) };
  },
});

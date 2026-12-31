import { z } from 'zod';

type Blad = z.core.$ZodRawIssue;

type Wariant = readonly z.core.$ZodIssue[];

const CO_MA_BYC: ReadonlyMap<string, string> = new Map(Object.entries({
  number: 'liczba', int: 'liczba całkowita', string: 'tekst', boolean: 'true albo false', array: 'lista', tuple: 'lista', object: 'obiekt', record: 'obiekt', null: 'null',
}));

const CO_SIE_LICZY: ReadonlyMap<string, string> = new Map(Object.entries({ string: 'liczba znaków: ', array: 'liczba pozycji: ', set: 'liczba pozycji: ', object: 'liczba pól: ' }));

const NAJWIECEJ_WARIANTOW = 4;

const wypisz = (lista: readonly z.core.util.Primitive[]): string => lista.map(String).join(', ');

const jednoZ = (lista: readonly z.core.util.Primitive[]): string => (lista.length === 1 ? `ma tu być ${wypisz(lista)}` : `ma tu być jedno z: ${wypisz(lista)}`);

const ileZle = (w: Wariant): number => w.reduce((s, i) => s + (i.code === 'unrecognized_keys' ? i.keys.length : 1), 0);

const opisWariantu = (w: Wariant): string => w.map((i) => (i.path.length > 0 ? `${i.path.join('.')}: ${i.message}` : i.message)).join(', ');

function zWariantow(warianty: readonly Wariant[]): string {
  const najblizej = Math.min(...warianty.map(ileZle));
  const opisy = [...new Set(warianty.flatMap((w) => (ileZle(w) === najblizej ? [opisWariantu(w)] : [])))].slice(0, NAJWIECEJ_WARIANTOW);

  return opisy.length === 0 ? 'zła wartość' : opisy.join(' albo ');
}

function polskiKomunikat(i: Blad): string {
  switch (i.code) {
    case 'invalid_type': {
      const co = CO_MA_BYC.get(i.expected) ?? 'inna wartość';

      return i.input === undefined ? `brakuje tego pola, ma tu być ${co}` : `ma tu być ${co}`;
    }

    case 'invalid_value': return jednoZ(i.values);
    case 'too_small': return `${CO_SIE_LICZY.get(i.origin) ?? ''}${i.inclusive === false ? 'więcej niż' : 'co najmniej'} ${i.minimum}`;
    case 'too_big': return `${CO_SIE_LICZY.get(i.origin) ?? ''}${i.inclusive === false ? 'mniej niż' : 'najwyżej'} ${i.maximum}`;
    case 'unrecognized_keys': return `nie ma tu pól: ${wypisz(i.keys)}`;
    case 'invalid_format': return 'zły zapis';
    case 'not_multiple_of': return `ma być wielokrotnością ${i.divisor}`;
    case 'invalid_union': return 'options' in i && Array.isArray(i.options) ? jednoZ(i.options) : zWariantow(i.errors);
    case 'invalid_key':
    case 'invalid_element':
    case 'custom': return 'zła wartość';
  }
}

export const mowPoPolsku = (): void => { z.config({ localeError: polskiKomunikat }); };

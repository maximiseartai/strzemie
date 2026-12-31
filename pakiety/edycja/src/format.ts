export type Wielkosc =
  | 'polozenie' | 'wymiar' | 'sila' | 'liniowe' | 'moment' | 'sigmaBetonu' | 'sigmaStali'
  | 'promile' | 'pole' | 'ugiecie' | 'rysa' | 'procent' | 'krzywizna' | 'temperatura' | 'bezwymiarowa' | 'nacisk';

const REGULY: Record<Wielkosc, { miejsca: number; jednostka: string }> = {
  polozenie: { miejsca: 2, jednostka: 'm' },
  wymiar: { miejsca: 0, jednostka: 'mm' },
  sila: { miejsca: 1, jednostka: 'kN' },
  liniowe: { miejsca: 1, jednostka: 'kN/m' },
  moment: { miejsca: 1, jednostka: 'kNm' },
  sigmaBetonu: { miejsca: 1, jednostka: 'MPa' },
  sigmaStali: { miejsca: 0, jednostka: 'MPa' },
  promile: { miejsca: 2, jednostka: '‰' },
  pole: { miejsca: 2, jednostka: 'cm²' },
  ugiecie: { miejsca: 1, jednostka: 'mm' },
  rysa: { miejsca: 2, jednostka: 'mm' },
  procent: { miejsca: 0, jednostka: '%' },
  krzywizna: { miejsca: 4, jednostka: '1/m' },
  temperatura: { miejsca: 0, jednostka: '°C' },
  bezwymiarowa: { miejsca: 2, jednostka: '' },
  nacisk: { miejsca: 0, jednostka: 'kPa' },
};

const BRAK = '–';

const formaty = new Map<number, Intl.NumberFormat>();

export function zapis(wartosc: number, miejsca: number): string {
  if (!Number.isFinite(wartosc)) return BRAK;
  let f = formaty.get(miejsca);

  if (!f) {
    f = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: miejsca, maximumFractionDigits: miejsca, useGrouping: 'always' });
    formaty.set(miejsca, f);
  }

  const tekst = f.format(wartosc).replace(/^-(?=[0,\s]*$)/, '');

  return tekst.replace('-', '\u2212').replace(/\s/g, '\u202f');
}

export const jednostka = (w: Wielkosc): string => REGULY[w].jednostka;

export const liczba = (wartosc: number, w: Wielkosc): string =>
  zapis(wartosc, REGULY[w].miejsca);

export function zJednostka(wartosc: number, w: Wielkosc): string {
  const { jednostka: j } = REGULY[w];

  if (!Number.isFinite(wartosc)) return BRAK;

  return `${liczba(wartosc, w)}${j === '' || j === '%' ? j : `\u202f${j}`}`;
}

export function wykorzystanie(stosunek: number): string {
  if (!Number.isFinite(stosunek)) return BRAK;
  const procent = stosunek * 100;

  return `${zapis(procent, procent > 99.5 && procent < 100.5 ? 1 : 0)}%`;
}

export type StanWykorzystania = 'ok' | 'blisko' | 'zle';

export const stanWykorzystania = (stosunek: number): StanWykorzystania =>
  stosunek > 1 ? 'zle' : stosunek > 0.9 ? 'blisko' : 'ok';

export const NAZWA_STANU: Record<StanWykorzystania, string> = {
  ok: 'Spełnione',
  blisko: 'Na granicy',
  zle: 'Przekroczone',
};

const formaty = new Map<number, Intl.NumberFormat>();

function formatZMiejscami(miejsca: number): Intl.NumberFormat {
  const gotowy = formaty.get(miejsca);

  if (gotowy) return gotowy;
  const nowy = new Intl.NumberFormat('en-US', { minimumFractionDigits: miejsca, maximumFractionDigits: miejsca, useGrouping: false });
  formaty.set(miejsca, nowy);

  return nowy;
}

const zeroBezMinusa = (tekst: string): string => (tekst.startsWith('-') && Number(tekst) === 0 ? tekst.slice(1) : tekst);

const dziesietnie = (v: number, miejsca: number): string => (Number.isFinite(v) ? zeroBezMinusa(formatZMiejscami(miejsca).format(v)) : String(v));

const bezZerNaKoncu = (tekst: string): string => (tekst.includes('.') ? tekst.replace(/\.?0+$/, '') : tekst);

const poPolsku = (tekst: string): string => tekst.replace('.', ',').replace('-', '\u2212');

const doWzoru = (tekst: string): string => tekst.replace('.', '{,}');

export const tex = (v: number, miejsca = 1): string => doWzoru(dziesietnie(v, miejsca));

export const texKrotko = (v: number, miejsca = 2): string => doWzoru(bezZerNaKoncu(dziesietnie(v, miejsca)));

export const pl = (v: number, miejsca = 0): string => poPolsku(dziesietnie(v, miejsca));

export const plKrotko = (v: number, miejsca = 2): string => poPolsku(bezZerNaKoncu(dziesietnie(v, miejsca)));

export const zTysiacami = (tekst: string): string => tekst.replace(/^\D?\d+/, (calosc) => calosc.replace(/\B(?=(?:\d{3})+$)/g, '\u202f'));

const BRAK_LICZBY = '–';

export const zapis = (v: number, miejsca: number): string => (Number.isFinite(v) ? zTysiacami(pl(v, miejsca)) : BRAK_LICZBY);

export const zapisKrotko = (v: number, miejsca = 2): string => (Number.isFinite(v) ? zTysiacami(plKrotko(v, miejsca)) : BRAK_LICZBY);

export const zKropka = (v: number, miejsca = 1): string => zeroBezMinusa(v.toFixed(miejsca));

export const cyframiZKropka = (v: number, cyfry: number): string => zeroBezMinusa(v.toPrecision(cyfry));

export const doMiejsc = (v: number, miejsca: number): number => Number(v.toFixed(miejsca)) + 0;

export const doCyfr = (v: number, cyfry: number): number => Number(v.toPrecision(cyfry)) + 0;

export function miejscaDlaCyfr(v: number, cyfry: number, najwyzej: number): number {
  const zaokraglona = Math.abs(doCyfr(v, cyfry));

  return zaokraglona === 0 || !Number.isFinite(zaokraglona) ? 0 : Math.min(najwyzej, Math.max(0, cyfry - 1 - Math.floor(Math.log10(zaokraglona))));
}

export const doArkusza = (v: number, przecinek: ',' | '.' = ','): string => String(v + 0).replace('.', przecinek);

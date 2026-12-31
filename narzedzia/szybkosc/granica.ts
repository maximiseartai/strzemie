export interface CzasWobecGranicy {
  readonly dawnaMs: number;
  readonly kandydatMs: number;
  readonly granicaMs: number;
  readonly granicaTegoKomputeraMs: number;
  readonly graniceUstalonoNaTakimKomputerze: boolean;
}

function ms(liczba: number): string {
  return liczba.toFixed(1).replace('.', ',');
}

export function przekroczenieGranicy({ dawnaMs, kandydatMs, granicaMs, granicaTegoKomputeraMs, graniceUstalonoNaTakimKomputerze }: CzasWobecGranicy): string | undefined {
  if (kandydatMs <= granicaTegoKomputeraMs) {
    return undefined;
  }

  if (dawnaMs <= granicaTegoKomputeraMs) {
    return `przekroczył granicę ${granicaMs} ms, w której main się mieści: tu ${ms(dawnaMs)} → ${ms(kandydatMs)} ms przy granicy ${ms(granicaTegoKomputeraMs)}`;
  }

  return graniceUstalonoNaTakimKomputerze ? `trwa ${ms(kandydatMs)} ms, a granica to ${granicaMs} ms` : undefined;
}

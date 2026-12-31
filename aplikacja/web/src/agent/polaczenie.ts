import { czekaNaCzlowieka, NIE_POWTARZAJ, niepewna, type Odpowiedz, type Polecenie } from '@strzemie/narzedzia/okno';
import { nieWiadomo, zdanie } from '@strzemie/narzedzia/zdanie';
import { bladDoKonsoli } from '../dziennik.ts';
import { dokument } from '../stan/dokument.ts';
import { ustawIdOkna, wykonaj } from './okno.ts';

type Zdarzenie = { co: 'polecenie'; zlecenie: { nr: number; kto: string; wazneDo: number; polecenie: Polecenie } } | { co: 'odloz' } | { co: 'koniec' };

const PRZERWY_MS = [1000, 2000, 5000, 15_000, 30_000];

let otwarte: { klucz: string; zdarzenia: EventSource } | null = null;

let laczy = false;

let proba = 0;

let zegar: ReturnType<typeof setTimeout> | undefined;

let kolejka: Promise<void> = Promise.resolve();

const wyslij = async <T>(sciezka: string, tresc: Odpowiedz | { nazwa: string }): Promise<T | null> => {
  const odp = await fetch(`/api/agent${sciezka}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tresc) }).catch(() => null);

  return odp?.ok ? ((await odp.json()) as T) : null;
};

const nazwa = () => ({ nazwa: dokument().tresc.nazwa });

function sprobujPozniej(): void {
  clearTimeout(zegar);
  zegar = setTimeout(() => void polacz(), PRZERWY_MS[Math.min(proba++, PRZERWY_MS.length - 1)]);
}

export function rozlacz(): void {
  otwarte?.zdarzenia.close();
  otwarte = null;
}

export async function polacz(): Promise<void> {
  if (otwarte) return void wyslij(`/okna/${otwarte.klucz}/uzyte`, nazwa());

  if (laczy) return;
  laczy = true;
  clearTimeout(zegar);
  const okno = await wyslij<{ wlaczony: false } | { wlaczony: true; id: string; klucz: string }>('/okna', nazwa());
  laczy = false;

  if (okno === null) return sprobujPozniej();

  if (!okno.wlaczony) return;
  ustawIdOkna(okno.id);
  const zdarzenia = new EventSource(`/api/agent/okna/${okno.klucz}/zdarzenia`);
  otwarte = { klucz: okno.klucz, zdarzenia };
  zdarzenia.addEventListener('open', () => { proba = 0; });
  zdarzenia.addEventListener('error', () => {
    rozlacz();
    sprobujPozniej();
  });
  zdarzenia.addEventListener('message', ({ data }: MessageEvent<string>) => {
    const z = JSON.parse(data) as Zdarzenie;

    if (z.co !== 'polecenie') return rozlacz();
    kolejka = kolejka.then(async () => {
      const praca = obsluz(okno.klucz, z.zlecenie);

      if (!czekaNaCzlowieka(z.zlecenie.polecenie)) await praca;
    });
  });
}

async function obsluz(klucz: string, { nr, ...zlecenie }: Extract<Zdarzenie, { co: 'polecenie' }>['zlecenie']): Promise<void> {
  const odpowiedz = await wykonaj(zlecenie).catch((cause: Error): Odpowiedz => {
    bladDoKonsoli(cause);

    return niepewna(nieWiadomo(zdanie`Strzemię przerwało polecenie z własnej winy. Szczegóły są w konsoli przeglądarki. ${NIE_POWTARZAJ}`));
  });

  await wyslij(`/okna/${klucz}/odpowiedzi/${nr}`, odpowiedz);
}

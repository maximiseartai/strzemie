import { parentPort } from 'node:worker_threads';
import { BladNarzedzia, type Odpowiedz } from '@strzemie/narzedzia';
import { wykonawcaNaMiejscu, type DoWatku, type ZWatku } from './wykonawca.ts';

const port = parentPort!;

const wyslij = (m: ZWatku): void => port.postMessage(m);

const czekaja = new Map<number, (o: Odpowiedz) => void>();

let nrPytania = 0;

const wykonawca = (zlecenie: number) => wykonawcaNaMiejscu({
  wykonaj: (polecenie) => new Promise((gotowe) => {
    const nr = ++nrPytania;
    czekaja.set(nr, gotowe);
    wyslij({ co: 'okno', nr, zlecenie, polecenie });
  }),
});

port.on('message', (m: DoWatku) => {
  if (m.co === 'okno') {
    czekaja.get(m.nr)?.(m.odpowiedz);
    czekaja.delete(m.nr);

    return;
  }

  wykonawca(m.nr).wykonaj(m.nazwa, m.argumenty, { kto: m.kto, przerwij: new AbortController().signal }).then(
    (wynik) => wyslij({ co: 'wynik', nr: m.nr, wynik }),
    (cause: unknown) => wyslij({ co: 'blad', nr: m.nr, tresc: cause instanceof Error ? cause.message : 'Nieznany błąd.', dlaAgenta: cause instanceof BladNarzedzia }),
  );
});

import { BladNarzedzia } from './blad.ts';
import { KOMUNIKATY, type Odpowiedz } from './okno.ts';
import { idy, nic, nieWiadomo, zdanie } from './zdanie.ts';

export function zrobione(o: Odpowiedz): string {
  switch (o.stan) {
    case 'zrobiono':
    case 'ekran': return o.wersja;
    case 'konflikt': throw new BladNarzedzia(nic`Nic nie zmieniono. Dokument ma już wersję ${idy([o.wersja])}, bo ${o.zmieniono}. Wywołaj stan i zdecyduj, czy zmiana nadal ma sens.`);
    case 'zajete': throw new BladNarzedzia(KOMUNIKATY.zajete);
    case 'nic': throw new BladNarzedzia(nic`Nic się nie zmieniło: dokument jest już taki albo nie ma czego cofnąć.`);
    case 'odmowa':
    case 'nieWiadomo': throw new BladNarzedzia(o.powod);
    case 'brakOkna': throw new BladNarzedzia(KOMUNIKATY.brakOkna(o.adres));
    case 'migawka':
    case 'zapisane': throw new BladNarzedzia(KOMUNIKATY.nieOdpowiada);
    default: return o satisfies never;
  }
}

export const wykonaneBezWyniku = (wersja: string): BladNarzedzia => new BladNarzedzia(nieWiadomo(zdanie`To polecenie jest wykonane i dokument ma wersję ${idy([wersja])}, więc go nie powtarzaj. Nie udało się tylko odczytać wyniku, bo okno zamknięto, odświeżono albo nie odpowiada.`));

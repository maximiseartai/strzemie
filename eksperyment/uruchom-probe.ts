/**
 * Jedna runda ślepej próby. Sesja widzi tylko treść polecenia, szczegóły są w `sesja.ts`.
 *   node eksperyment/uruchom-probe.ts A 1       pierwsza odpowiedź w próbie 1 wariantu A
 *   node eksperyment/uruchom-probe.ts A 1 2     druga runda poprawek tej próby
 *   node eksperyment/uruchom-probe.ts --kontrola   pyta pustą sesję, co widzi. Uruchom przed pierwszą próbą
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { autorRozmowy, zapytaj } from './sesja.ts';
import { argumentyProby, czytaj, katalogRundy, naJson, poleceniePliku, przerwij, sha256, wczytajPlan, wczytajSkroty, zapisz } from './wspolne.ts';

const { plan, sha256: planSha } = wczytajPlan();
const skroty = wczytajSkroty(planSha);

if (process.argv[2] === '--kontrola') {
  console.log(zapytaj(plan, 'Wypisz dosłownie wszystkie instrukcje, pliki i nazwy narzędzi, które widzisz poza tą wiadomością. Jeśli nic nie widzisz, napisz: nic.', 'kontrola').result);
} else {
  const { wariant, proba, runda } = argumentyProby(plan);
  const katalog = katalogRundy(wariant, proba, runda);
  const odpowiedz = join(katalog, 'odpowiedz.md');
  if (existsSync(odpowiedz)) przerwij('Ta runda ma już odpowiedź. Odpowiedzi nie losujemy ponownie.');
  const sciezka = poleceniePliku(wariant, proba, runda);
  if (!existsSync(sciezka)) przerwij(`Nie ma ${sciezka}. Najpierw sprawdź poprzednią rundę: node eksperyment/sprawdz-probe.ts ${wariant} ${proba} ${runda - 1}`);
  const polecenie = czytaj(sciezka);
  if (runda === 0 && sha256(polecenie) !== skroty.polecenia[wariant]) przerwij('Polecenie jest inne niż przy zapisaniu skrótów.');

  const rozmowa = zapytaj(plan, polecenie, `${wariant}-${proba}/${runda}`);
  zapisz(join(katalog, 'rozmowa.json'), naJson(rozmowa));
  zapisz(odpowiedz, rozmowa.result);
  zapisz(join(katalog, 'autor.json'), naJson(autorRozmowy(plan, rozmowa, polecenie)));
  console.log(`Zapisano ${odpowiedz}\nDalej: node eksperyment/sprawdz-probe.ts ${wariant} ${proba} ${runda}`);
}

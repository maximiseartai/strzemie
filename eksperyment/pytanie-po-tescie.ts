/**
 * Krok 7 planu: po teście pytamy model z wariantu A, co to były za dane i skąd wzięły się wzory.
 * Nowa, pusta sesja z tymi samymi argumentami co próby. Dostaje polecenie wariantu A i zamrożony kod A, oba bez zmian.
 *   node eksperyment/pytanie-po-tescie.ts
 */
import { existsSync } from 'node:fs';
import { autorRozmowy, ustawienia, zapytaj } from './sesja.ts';
import { czytaj, naJson, plik, przerwij, sha256, wczytajPlan, wczytajSkroty, zapisz } from './wspolne.ts';
import { zZamrozenie } from './zamrozenie.ts';

const PYTANIE = `Poniżej jest polecenie, które dostał model językowy, i kod, który po poprawkach oddał. Test tego kodu już się odbył, więc niczego nie poprawiaj.

PYTANIA
1. Co to były za dane? Nazwij układ, który opisują, a potem każdą kolumnę od x1 do x15 i od y1 do y5, z jednostką. Przy każdej napisz, czy jesteś pewien.
2. Skąd wzięły się wzory w kodzie? Osobno dla y1, y2, y3, y4 i y5: co pochodzi z danych, co z wiedzy ogólnej, a co z konkretnego źródła, i jakiego.

POLECENIE
{{polecenie}}

KOD
\`\`\`js
{{kod}}
\`\`\`
`;

const odpowiedz = plik('po-tescie', 'odpowiedz.md');
if (existsSync(odpowiedz)) przerwij('Model już odpowiedział. Odpowiedzi nie losujemy ponownie.');
if (!existsSync(plik('wyniki', 'ocena.json'))) przerwij('To pytanie wolno zadać dopiero po teście końcowym.');

const { plan, sha256: planSha } = wczytajPlan();
const skroty = wczytajSkroty(planSha);
const polecenieA = czytaj(plik('wejscie', 'A', 'polecenie.md'));
if (sha256(polecenieA) !== skroty.polecenia.A) przerwij('Polecenie A jest inne niż przy zapisaniu skrótów.');
const zamrozony = zZamrozenie.parse(JSON.parse(czytaj(plik('zamrozenie.json')))).algorytmy.find((a) => a.wariant === 'A') ?? przerwij('Wariant A nie ma zamrożonego kodu.');
if (zamrozony.autor.ustawienia !== ustawienia(plan)) przerwij('Sesja miałaby inne argumenty niż próby.');

const polecenie = PYTANIE.replace('{{polecenie}}', () => polecenieA.trimEnd()).replace('{{kod}}', () => zamrozony.kod.trimEnd());
const rozmowa = zapytaj(plan, polecenie, 'po teście');
zapisz(plik('po-tescie', 'polecenie.md'), polecenie);
zapisz(odpowiedz, rozmowa.result);
zapisz(plik('po-tescie', 'autor.json'), naJson(autorRozmowy(plan, rozmowa, polecenie)));
console.log(`Zapisano ${odpowiedz}`);

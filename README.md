# Strzemię

Program do projektowania i badania belek żelbetowych według PN-EN 1992-1-1 z polskim załącznikiem krajowym.
Przeciągasz obciążenie, a belka w 3D, wykresy, naprężenia i nośność zmieniają się w tej samej chwili.

**W budowie.** Wyników nie używaj jeszcze do prawdziwych projektów. Znane braki i kolejność prac są w [research/14-kompletnosc.md](research/14-kompletnosc.md).

## Uruchomienie

Potrzebny jest Node.js 24.

```sh
npm install
npm start
```

Program otworzy się pod adresem http://localhost:4310. Praca nad kodem: `npm run dev`, adres http://localhost:5310.

## Co liczy

- siły, ugięcia i reakcje belek wolnopodpartych, wsporników, utwierdzonych i ciągłych, kombinacje PN-EN 1990
- nośność na zginanie, ścinanie, skręcanie i ich połączenie, z krokami obliczeń i punktami normy
- naprężenia w betonie i w każdym pręcie, rysy, ugięcie z pełzaniem i skurczem
- wirtualną próbę do zniszczenia na modelach opartych na badaniach

Program nie używa AI. Te same dane dają zawsze ten sam wynik.

## Jak jest sprawdzany

| Porównanie | Polecenie |
| --- | --- |
| przykłady z książek, wzory zamknięte, losowe belki | `npm test` |
| 165 belek policzonych bibliotekami Pythona innych autorów | `npm run weryfikacja` |
| 1238 belek zniszczonych w laboratoriach | `npx tsx weryfikacja/laboratorium/licz.ts` |
| droga użytkownika w przeglądarce, na komputerze i telefonie | `npm run test:e2e`, za pierwszym razem po `npx playwright install chromium webkit` |

## Szybki algorytm

Katalog `eksperyment/` sprawdza, czy model językowy potrafi z tabeli policzonych belek napisać prosty wzór na nośność.
Plan, polecenia i progi zapisano przed pierwszą próbą: [eksperyment/PLAN.md](eksperyment/PLAN.md).
Wynik: średni błąd najlepszego kodu jest mniejszy niż wzorów z książek, ale w pojedynczych belkach kod myli się niebezpiecznie i nie spełnił wymagań. Całość w [eksperyment/RAPORT.md](eksperyment/RAPORT.md).

## Układ

| Katalog | Zawartość |
| --- | --- |
| `pakiety/silnik` | obliczenia, bez zależności od ekranu |
| `pakiety/zestaw` | zestaw przykładów, format danych, ocena algorytmów |
| `pakiety/uproszczony` | zamrożone algorytmy z eksperymentu jako zwykłe funkcje |
| `aplikacja/web`, `aplikacja/serwer` | interfejs i zapis projektów |
| `weryfikacja` | niezależne porównania |
| `research` | badania ze źródłami, na których opiera się program |

Wyniki badań laboratoryjnych pochodzą z otwartych zbiorów na licencji CC BY. Autorzy są podani w `research/dane/badania.json`.

# Strzemię

Program do projektowania i badania belek żelbetowych według PN-EN 1992-1-1 z polskim załącznikiem krajowym.
Przeciągasz obciążenie, a belka w 3D, wykresy, naprężenia i nośność zmieniają się w tej samej chwili.

**Wyników nie używaj bez sprawdzenia do prawdziwych projektów.** Program nie był oceniany przez osobę z uprawnieniami. Co wiemy o jego błędach, pokazuje strona „Dokładność programu” w menu.

## Uruchomienie

Potrzebny jest Node.js 24.

```sh
npm install
npm start
```

Program otworzy się pod adresem http://localhost:4310, a belki zapisze w bazie na dysku. Praca nad kodem: `npm run dev`, adres http://localhost:5310.

### Jako zwykły program

`aplikacja/pulpit` to to samo Strzemię z ikoną i własnym oknem, na Maca, Windows i Linuksa. Paczek jeszcze nigdzie nie ma, trzeba je zbudować samemu: [docs/PULPIT.md](docs/PULPIT.md).

### Na zajęcia

`npm run build:strona` buduje program jako zwykłe pliki w `aplikacja/web/dist-strona`. Wystarczy wystawić je pod jednym adresem: grupa niczego nie instaluje i nie zakłada kont, belki każdego zostają w jego przeglądarce, a po pierwszym otwarciu działa to bez internetu.
Belkę podaje się dalej linkiem z menu pod jej nazwą albo plikiem. Publicznego adresu na razie nie ma. Jak go zrobić i co powiedzieć studentom: [docs/PUBLIKACJA.md](docs/PUBLIKACJA.md).

### Z agentem AI

Agenta, którego już masz (Claude Code, Codex i inne), łączysz jednym poleceniem z menu, `Agent`. Mówisz mu, co zrobić, a zmiana od razu jest na ekranie. Liczy dalej silnik. Bez włączenia nic się nie zmienia. Szczegóły: [docs/AGENT.md](docs/AGENT.md).

## Co liczy

- belki wolnopodparte, wsporniki, utwierdzone, ciągłe i przegubowe, na siedmiu rodzajach podpór, także sprężystych, z obciążeniem w dół, w bok, wzdłuż i pod kątem, kombinacje PN-EN 1990
- siedem przekrojów: prostokątny, teowy, odwrócony teowy, dwuteowy, skrzynkowy, kątowy, trapezowy
- nośność na zginanie, ścinanie, skręcanie, ściskanie i ich połączenia, przechylanie na bok, z krokami obliczeń i punktami normy
- rdzeń przekroju i charakterystyki, które oddaje się w projektach na studiach
- naprężenia w betonie i w każdym pręcie, rysy, ugięcie z pełzaniem i skurczem, także w czasie do 50 lat
- odporność ogniową
- obciążenie zebrane z warstw stropu, propozycje zbrojenia, wykaz stali z rysunkiem DXF, notkę do druku
- ile jeszcze uniesie istniejąca belka, w kN i kilogramach
- próbę do zniszczenia na modelach opartych na badaniach: gdzie i jak belka pęknie

Zmęczenie, sprężenie, otwory i podcięcia belki nie są liczone. W obliczeniach nie ma AI. Te same dane dają zawsze ten sam wynik.

## Jak jest sprawdzany

| Porównanie | Polecenie |
| --- | --- |
| przykłady z książek, wzory zamknięte, losowe belki | `npm test` |
| 165 belek w pionie, 40 w przestrzeni, 160 na nowych podporach i z przegubami oraz 280 przekrojów policzonych bibliotekami Pythona innych autorów | `npm run weryfikacja` |
| ponad 1000 belek policzonych osobnym programem, napisanym od zera bez czytania silnika | [weryfikacja/od-zera](weryfikacja/od-zera/README.md) |
| 1238 belek zniszczonych w laboratoriach | `npx tsx weryfikacja/laboratorium/licz.ts` |
| czas obliczeń wobec main, na przemian na tym samym komputerze | `npm run szybkosc` |
| droga użytkownika po ekranach | `npm run test:e2e -- --project=chromium`, za pierwszym razem po `npx playwright install chromium` |
| gotowy program na komputer | `npm run pulpit:test`, najpierw `npm run spakuj --prefix aplikacja/pulpit` |
| wszystko naraz, na jednym zapisanym commicie | `npm run bramka` |

## Szybki algorytm

Silnik liczy jedną belkę dokładnie w około 1,5 ms. Szybki algorytm (`pakiety/uproszczony/src/szybki.ts`) liczy to samo wzorami zamkniętymi w 0,3 µs, więc przegląda setki tysięcy belek w ułamku sekundy i wybiera najlepsze, a silnik je potwierdza.
Na 3300 nowych belkach różni się od silnika najwyżej o 0,05% w nośności i rysie i o 2% w ugięciu. Napisał go model językowy, który widział normę, silnik i swoje pomyłki. Pierwsza wersja, napisana tylko z tabeli policzonych belek, nie spełniła wymagań i program jej nie używa. Liczby z obu testów pokazuje strona „Szybki algorytm” w menu.

## Układ

| Katalog | Zawartość |
| --- | --- |
| `pakiety/silnik` | obliczenia, bez zależności od ekranu |
| `pakiety/metody` | mechanika budowli krok po kroku, dla belek, ram i kratownic: przemieszczenia, metoda sił i metoda przemieszczeń, klasycznie i macierzowo, nośność graniczna i drgania z masami |
| `pakiety/zestaw` | zestaw przykładów, format danych, ocena algorytmów |
| `pakiety/uproszczony` | szybki algorytm, przegląd belek i trzy kody z pierwszej wersji |
| `aplikacja/web`, `aplikacja/serwer` | interfejs i zapis projektów |
| `aplikacja/pulpit` | aplikacja na komputer |
| `weryfikacja` | niezależne porównania |

## Na czym stoi program

Program stoi na PN-EN 1992-1-1 z polskim załącznikiem, na przykładach z książek i na otwartych wynikach badań belek zniszczonych w laboratoriach.

Te wyniki są na licencji CC BY 4.0, a zbiór Sutrisno, Alrasyid i Sutrisno na CC BY-SA 4.0. Leżą w `weryfikacja/laboratorium/dane` i `pakiety/silnik/testy/dane` razem z tytułem, licencją i poprawkami, które do nich wprowadziliśmy. Autorzy:

- [Matthews, Palermo, Scott 2023](https://doi.org/10.5281/zenodo.8062007)
- [Binda, Gariy, Mwero 2026](https://doi.org/10.5281/zenodo.25678604)
- [Phoeuk, Kwon 2026](https://doi.org/10.5281/zenodo.25176002)
- [de Sousa, Lantsoght, El Debs 2019](https://doi.org/10.5281/zenodo.3530823)
- [Ahmad, Cotsovos, wybór: Somdutta, Singh, Pandey 2023](https://doi.org/10.5281/zenodo.24884343)
- [Tambusay, Suprobo, Suryanto, Don 2021](https://doi.org/10.5614/j.eng.technol.sci.2021.53.4.8)
- [R. D. Sutrisno, Alrasyid, W. Sutrisno 2022](https://journal.its.ac.id/index.php/jce/article/view/7631)
- [Bernardo, Teixeira, De Domenico, Gama 2022](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9181826/)
- [Almeida, Horowitz 2023](https://www.scielo.br/j/riem/a/Z5LyjqM3CxdGmSYf8XdQtdR/?lang=en)
- autorzy artykułów o [ścinaniu w Materials 14(12), 2021](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8269491/), [skręcaniu w CivilEng 4(1), 2023](https://doi.org/10.3390/civileng4010004) i [powtórzonych badaniach skręcania](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12156794/)

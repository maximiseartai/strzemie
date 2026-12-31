---
name: verify-zadania
description: "Sprawdza każdą kolejność zdarzeń od ułożenia zadania przez prowadzącego do odpowiedzi studenta: rozdanie i zmianę danych, układanie w dwóch oknach, link, numer, liczby wpisane i jeszcze niezatwierdzone, dwa okna, pełną pamięć, agenta i rozmowę przed obroną. Sięgnij po to, gdy zmieniasz zadania/, niezatwierdzone.ts, zapis-po-ciszy.ts, szufladę w przegladarka.ts, zakaz dla agenta w okno.ts albo obrona/, gdy `npm run modele` mówi o zadaniach, albo gdy ktoś zgłasza zgubione liczby lub inną belkę pod tym samym numerem."
---

# Czy zadanie dochodzi od prowadzącego do studenta i z powrotem

Zadanie przechodzi przez kilka miejsc, które nic o sobie nie wiedzą: okno prowadzącego, plik albo link, okno studenta i pamięć jego przeglądarki. Tu komputer przechodzi wszystkie kolejności zdarzeń w małym świecie, a testy powtarzają te same drogi na prawdziwym kodzie.

## Obietnice

| Nazwa w modelu | Co obiecuje program | Co się stanie, gdy złamie |
| --- | --- | --- |
| `ProwadzacyWieOZmianie` | Kto zmienił dane po rozdaniu, widzi ostrzeżenie. | Klucz nie pasuje do kartek, a nikt o tym nie wie. |
| `UkladWracaPoZamknieciu` | Zamknięcie okna zaraz po zmianie albo rozdaniu niczego nie cofa. | Prowadzący wraca do starego zadania bez ostrzeżenia. |
| `LiczbyWracaja` | Zatwierdzona liczba wraca po ponownym otwarciu zadania. | Student liczy drugi raz to samo. |
| `LiczbyPrzySwoimNumerze` | Na ekranie stoją tylko liczby wpisane dla tego numeru. | Dobra liczba dla cudzej belki wygląda na pomyłkę. |
| `AgentOdmawiaPrzyZadaniu` | Przy otwartym zadaniu agent dostaje odmowę. | Agent rozwiązuje zadanie za studenta. |
| `LiczbyPrzezyjaDrugieOkno` | Zadanie w dwóch oknach nie kasuje liczb wpisanych w jednym z nich. | Student traci liczby z jednego okna. |
| `LiczbyPrzezyjaZmianeNumeru` | Kto pomylił numer i wrócił do swojego, ma dalej swoje liczby. | Literówka kasuje wszystko. |
| `LiczbyPrzezyjaPonowneOtwarcie` | Ponowne kliknięcie linku nie kasuje liczby wpisanej w tej chwili. | Liczba znika na oczach studenta. |
| `LiczbyPrzezyjaZlyOdczyt` | Nieudany odczyt niczego nie zapisuje na liczbach z pamięci. | Jedna awaria przeglądarki kasuje całą pracę. |
| `EkranMowiZeNieZapisal` | Gdy czegoś nie da się zapisać, ekran to mówi, a program ponawia zapis. | Praca ginie bez słowa. |
| `LiczbaZPolaWraca` | Liczba wpisana bez Entera wraca przy swoim numerze po zamknięciu okna, wyjściu z zadania, zmianie numeru i kliknięciu linku. | Student wpisał 100, a w polu jest pusto. |
| `ZadanieWracaBezLinku` | Zaczęte zadanie stoi na liście w programie. | Po odświeżeniu student nie ma jak wrócić. |
| `DrugieRozdanieOstrzega` | Ostrzeżenie zostaje po drugim rozdaniu, aż prowadzący powie, że wszyscy mają te same dane. | Dwie osoby z numerem 7 mają inne belki. |
| `PlikPamietaRozdanie` | Plik prowadzącego niesie rozdane wersje. | To samo, po otwarciu z pliku za rok. |
| `DrugieOknoPamietaRozdanie` | Otwarcie z listy czyta pamięć na nowo. | Dawna lista cofa zadanie i kasuje ostrzeżenie. |
| `ZmianaZDrugiegoOknaNieGinie` | Gdy to samo zadanie zmieniono w dwóch oknach, program pyta, która wersja ma zostać. Można zostawić obie. | Praca z jednego okna kasuje pracę z drugiego. |
| `RozdanieZDrugiegoOknaZostaje` | Każda wybrana wersja pamięta to, co rozdano z obu okien. | Klucz nie pasuje do kartek z drugiego okna. |
| `StudentWieOInnychDanych` | Przy liczbie do dawnej belki stoi, że jest do poprzednich danych. | Dobra liczba ma nagle „Nie zgadza się”. |
| `ZadanieDaSieZamknac` | Zadanie z linku ma wyjście, a po nim agent znowu pomaga. | Agent odmawia do zamknięcia programu. |
| `AgentNieZaslaniaZadania` | Polecenie agenta, które czekało, nie zasłania i nie podmienia zadania. | Zadanie znika spod ręki, a agent odzyskuje głos. |
| `AgentNieZnaBelkiZZadania` | Belki otwartej z zadania agent nie czyta także po odświeżeniu, z listy i z drugiego okna. | Agent rozwiązuje zadanie okrężną drogą. |
| `PorazkeLiczeniaWidac` | Gdy belki nie udało się policzyć, ekran to mówi i daje spróbować jeszcze raz. | „Szukam belki” stoi bez końca. |
| `ChwaliDopieroPoPytaniach` | „Na każde pytanie masz dobrą odpowiedź” stoi dopiero po zadaniu pytań. | Student słyszy, że umie wszystko, choć nikt go nie zapytał. |
| `ObronaZadajePytania` | Gdy rama daje pytania, program je zadaje, także po naprawie ramy, której nie dało się policzyć. | „Układam pytania” stoi bez końca. |

Każda ma test o tej samej nazwie w `aplikacja/web/testy/model-zadania-obietnice.test.ts`, na prawdziwym kodzie i słowami człowieka przy ekranie.

## Uruchomienie

`npm run modele -- zadania` trwa około minuty. Potrzebuje Javy, a TLC pobiera samo. Każda obietnica ma mutację, przy której musi paść, więc zielony wynik znaczy też, że sprawdzenie umie złapać błąd.

Potem drogi na prawdziwym kodzie: `npx vitest run aplikacja/web/testy/model-zadania --maxWorkers=2`.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Zadania.tla` i widokiem `model/widok.mjs`: rysuje drogi słowami użytkownika, a przy błędzie najkrótszą drogę do niego.

| Konfiguracja | Co sprawdza |
| --- | --- |
| `Zadania.cfg` | Droga prowadzącego i jednego studenta, do rysunku. |
| `Zadania-szeroko.cfg` | Siedem zakresów, każdy osobno: układanie i dawna lista w drugim oknie, dwa okna studenta, zawodna pamięć, pole bez Entera, agent, liczenie belki, rozmowa przed obroną. |
| `Zadania-dwa-uklady.cfg` | To samo zadanie układane naraz w dwóch oknach: dwie zmiany i jedno rozdanie. Większe światy, trzy zmiany albo dwa rozdania, też przeszły (108 i 47 tysięcy stanów). Trwają za długo na co dzień, a włącza je `NajwiecejZmian` i `NajwiecejRozdan`. |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `zadania/stan.ts` `rozdano`, `rozdaneInaczej`, `wszyscyMajaTeDane`, `wrocDoRozdanego` | Zadanie pamięta każdą rozdaną wersję. Porównuje tylko to, od czego zależą numery, i tylko prowadzący może powiedzieć, że dawnych wersji nikt już nie ma. |
| `zadania/wersje.ts`, `zadania/stan.ts` `rozstrzygnij`, `wybierzWersje`, `zadania/InnaWersja.tsx`, `zadania/rozdane.ts` | Każdy zapis zadania to nowy wpis z rodowodem, oceniany tą samą funkcją `ocenZapis` co projekty (`pakiety/dokumenty/src/pochodzenie.ts`). Wpis znika dopiero, gdy w pamięci stoi wersja, która go zna. Wersja, której moja nie zna, to pytanie. Wersje z tą samą treścią łączą się bez pytania. „Zostaw moją” zna tylko to, co stało w pytaniu, a „Weź drugą” bierze najnowsze. Kopia najpierw się zapisuje, a dopiero potem moja wersja znika z oryginału. |
| `stan/niezatwierdzone.ts`, `zadania/pola.tsx` `PustaLiczba` | Pole trzyma tekst do Entera albo wyjścia z pola. `zatwierdzPole` robi to samo co kliknięcie obok i jest wołane przed zamknięciem okna, zmianą strony, otwarciem innego zadania albo dokumentu i poleceniem z menu programu na komputer. Zawsze przed odczytem stanu, bo potem liczba trafiłaby pod inny numer. |
| `zadania/stan.ts` `zapisUkladanego`, `stan/zapis-po-ciszy.ts` | Układanie zapisuje się po pół sekundy ciszy, a od razu przy zamknięciu okna i przejściu do innego zadania. |
| `zadania/stan.ts` `otworzZapisane` | Lista mówi tylko, które zadanie otworzyć. Treść przychodzi z pamięci w chwili otwarcia i nie zapisuje się, dopóki ktoś jej nie zmieni. Gdy czekają dwie wersje, na ekranie staje nowsza, a o drugiej jest pytanie. |
| `zadania/stan.ts` `rozwiaz` | Najpierw odczyt, potem ekran. Otwarcie nie zapisuje żadnej odpowiedzi, tylko numer. Na ekranie zostaje to, co wpisano w trakcie odczytu, i to, czego nie udało się zapisać. |
| `zadania/stan.ts` `odpowiedz`, `zmienNumer`, `zadania/odpowiedzi.ts` | Każda odpowiedź to osobny wpis w pamięci, z zadaniem, numerem i wielkością w kluczu, więc okna i numery niczego sobie nie nadpisują. Zapis to jeden `put` w tej samej chwili, bez odczytu przed nim. Odpowiedź niesie odcisk belki, dla której ją wpisano. |
| `zadania/pamiec.ts` `zapamietaj`, `ponowNieudane` | Nieudany zapis czeka i idzie jeszcze raz po następnym udanym. Model robi to w jednym kroku. |
| `zadania/KlopotZPamiecia.tsx` | Dopóki jakiś zapis czeka, zdanie o tym stoi na ekranie, także przed zdaniem o nieudanym odczycie. |
| `api/przegladarka.ts` `szuflada` | Zapisy i odczyty idą w kolejności zlecenia. Odczyt odróżnia brak zapisu od nieudanego odczytu. |
| `api/odlozone-w-szufladzie.ts` | Zapis do bazy przeglądarki zaczęty przy zamykaniu strony czasem nie dochodzi: na obciążonej maszynie zginęło tak całe zadanie. Dlatego taki wpis idzie też od razu do `localStorage`, a najbliższy odczyt przenosi go do bazy, chyba że leży tam już coś nowszego. Testy dróg zakładają najgorsze: zapis zamykanego okna nigdy nie dochodzi do bazy. |
| `api/link.ts` `odbierzLink` | Adres czyści się od razu, więc po odświeżeniu do zadania prowadzi lista, a nie adres. |
| `zadania/otworz.ts` `otworzZadanie` | Link i plik idą tą samą drogą, a zepsute zadanie niczego nie otwiera. |
| `zadania/index.tsx` | Lista pokazuje zaczęte zadania studenta i układane przez prowadzącego. Bez żadnego zaczyna się nowe. |
| `pakiety/zadania/src/format.ts`, `zapiszPlikProwadzacego` | Plik z rozdanymi wersjami ma `wersja: 2`, więc starszy program prosi o aktualizację, zamiast je zgubić. |
| `zadania/Rozwiazywanie.tsx` | „Zamknij zadanie” jest zawsze, a przy liczbie do innej belki stoi, że jest do poprzednich danych. |
| `zadania/Ukladanie.tsx` | Ostrzeżenie po rozdaniu ma dwa zdania: nikt nie ma tych danych albo część osób ma inne. |
| `zadania/Klucz.tsx` | Podgląd „tak jak student” niczego nie zapisuje, więc nie miesza się z pracą studenta. |
| `zadania/usePonawiane.ts`, `zadania/useWarianty.ts` | Kolejka sama próbuje drugi raz. Pusty wynik po obu próbach znaczy porażkę, a ekran o niej mówi. „Spróbuj jeszcze raz” zleca to samo nowym obiektem. Sam wątek i jego kolejka mają własny model, `verify-obliczenia`. |
| `agent/okno.ts` `zakazZadania`, `wykonaj`, `agent/ekran.ts` `ustawEkran` | Zakaz jest sprawdzany na początku i jeszcze raz po każdym czekaniu, tuż przed zmianą ekranu. Patrzy na stan okna i na pole `zadanieOdProwadzacego` w dokumencie. Gdy ekran już się zmienił, agent słyszy, że nie wiadomo, co doszło, a nie że nic się nie stało. |
| `obrona/stan.ts` `usePytania`, `wybierzElement` | Program pamięta ostatnio ułożone pytania i dla której ramy i elementu są. Gdy pasują, rozmowa rusza od razu, zanim ktoś zdąży kliknąć. Zaczyna się, gdy są pytania i żadne z nich nie było zadane. |
| `obrona/rozmowa.ts` `zadane`, `obrona/index.tsx` `Tresc` | Zadane jest tylko to pytanie, które dzisiejsza rama dalej daje. Bez takiego pytania ekran końcowy się nie pokaże. |

`model/opis.json` trzyma nazwy tych funkcji i commit, na którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja albo kod, który działa sam przy wczytaniu pliku, zmieni się od tego commita, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, zapisz commit i dopiero wtedy: `npm run modele -- zadania --potwierdz`. Gdy zmian uzbierało się dużo albo weszły bez zaglądania tutaj, użyj `/maintain-formal-verification-skill`.

## Gdy coś pada

- Pada `model-zadania*.test.ts` na jednym kroku: program i model rozeszły się w tym kroku. Zmiana była zamierzona, to popraw model. Nie była, to błąd programu.
- Pada obietnica w TLC, a testy przechodzą: narysuj drogę przez `/statechart` i odtwórz ją testem w `model-zadania-obietnice.test.ts`. Test też pada: błąd programu. Test przechodzi: model robi krok, którego program nie robi.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod. Po każdej zmianie modelu uruchom `node .agents/skills/verify-zadania/model/drogi.mjs`. Zapisuje drogi, które przechodzą testy, a bez tego pierwszy test pada.

## Czego model nie obejmuje

- Prawdziwego fokusu i prawdziwego zamknięcia karty. Sprawdza je `aplikacja/web/e2e/niezatwierdzone.test.ts` w Chromium, razem z polami na rysunku ramy, ściany i stropu.
- Programu przerwanego bez pożegnania, na przykład przez brak prądu. Tekst z pola wtedy przepada.
- Nowej wersji silnika, która odrzuca inne belki niż stara i przez to przesuwa numery. Pilnuje tego test „numery znaczą to samo co w dniu rozdania”, a student zobaczy to przy swoich liczbach dzięki odciskowi belki.
- Usuwania zadań z listy i cofania tego usunięcia, kasowania pojedynczej odpowiedzi, pytań i tolerancji. Usuwanie i dawny format zapisu sprawdza `model-zadania-obietnice.test.ts`.
- Dwóch linków klikniętych tak szybko, że drugi rozpakuje się przed pierwszym.
- Połączenia z pamięcią zerwanego przez nowszą wersję programu w innej karcie.
- Chwili przed pytaniem. O zmianie z drugiego okna prowadzący dowiaduje się przy swoim następnym zapisie, a nie od razu.
- Zmiany numeru i danych jednocześnie z pracą w dwóch oknach. Zakresy są osobne, bo razem mają miliony stanów.
- Odczytu, który udał się w połowie. Numer i liczby czyta się osobno, a model robi to w jednym kroku. Sprawdza to test `LiczbyPrzezyjaZlyOdczyt`.
- Ponawiania nieudanych zapisów po kolei. W programie każdy idzie osobno i część może się udać wcześniej.
- `pomylka/stan.ts`. Trzyma tylko wybór i odpowiedzi na pytania o pokaz, a po odświeżeniu zaczyna od nowa bez szkody.

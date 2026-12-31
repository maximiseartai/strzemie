---
name: verify-zadania
description: "Sprawdza każdą kolejność zdarzeń od ułożenia zadania przez prowadzącego do odpowiedzi studenta: rozdanie i zmianę danych, link, numer, wpisane liczby, dwa okna, pełną pamięć, agenta i rozmowę przed obroną. Sięgnij po to, gdy zmieniasz zadania/, zapis-po-ciszy.ts, szufladę w przegladarka.ts, zakaz dla agenta w okno.ts albo obrona/, gdy `npm run modele` mówi o zadaniach, albo gdy ktoś zgłasza zgubione liczby lub inną belkę pod tym samym numerem."
---

# Czy zadanie dochodzi od prowadzącego do studenta i z powrotem

Zadanie przechodzi przez kilka miejsc, które nic o sobie nie wiedzą: okno prowadzącego, plik albo link, okno studenta i pamięć jego przeglądarki. Tu komputer przechodzi wszystkie kolejności zdarzeń w małym świecie, a testy powtarzają te same drogi na prawdziwym kodzie.

## Obietnice, które dziś trzymają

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
| `ZadanieWracaBezLinku` | Zaczęte zadanie stoi na liście w programie. | Po odświeżeniu student nie ma jak wrócić. |
| `DrugieRozdanieOstrzega` | Ostrzeżenie zostaje po drugim rozdaniu, aż prowadzący powie, że wszyscy mają te same dane. | Dwie osoby z numerem 7 mają inne belki. |
| `PlikPamietaRozdanie` | Plik prowadzącego niesie rozdane wersje. | To samo, po otwarciu z pliku za rok. |
| `DrugieOknoPamietaRozdanie` | Otwarcie z listy czyta pamięć na nowo. | Dawna lista cofa zadanie i kasuje ostrzeżenie. |
| `StudentWieOInnychDanych` | Przy liczbie do dawnej belki stoi, że jest do poprzednich danych. | Dobra liczba ma nagle „Nie zgadza się”. |
| `ZadanieDaSieZamknac` | Zadanie z linku ma wyjście, a po nim agent znowu pomaga. | Agent odmawia do zamknięcia programu. |
| `AgentNieZaslaniaZadania` | Polecenie agenta, które czekało, nie zasłania i nie podmienia zadania. | Zadanie znika spod ręki, a agent odzyskuje głos. |
| `AgentNieZnaBelkiZZadania` | Belki otwartej z zadania agent nie czyta także po odświeżeniu, z listy i z drugiego okna. | Agent rozwiązuje zadanie okrężną drogą. |

## Obietnice, których program jeszcze nie dotrzymuje

`znane` w `model/opis.json` mówi przy każdej, co się dzieje. Każda ma test o tej samej nazwie w `aplikacja/web/testy/model-zadania-obietnice.test.ts`, na prawdziwym kodzie.

| Nazwa w modelu | Szkoda | Poprawka, przy której w modelu trzyma |
| --- | --- | --- |
| `PorazkeLiczeniaWidac` | „Szukam belki” stoi bez końca. | Ekran mówi, że się nie udało. |
| `ChwaliDopieroPoPytaniach` | Student słyszy, że umie wszystko, choć nikt go nie zapytał. | Rozmowa nie zaczyna się bez pytań. |

## Uruchomienie

`npm run modele -- zadania` trwa około minuty. Potrzebuje Javy, a TLC pobiera samo. Każda obietnica ma mutację, przy której musi paść, więc zielony wynik znaczy też, że sprawdzenie umie złapać błąd.

Potem drogi na prawdziwym kodzie: `npx vitest run aplikacja/web/testy/model-zadania --maxWorkers=2`.

Wynik czytaj przez umiejętność `/statechart` z modelem `model/Zadania.tla` i widokiem `model/widok.mjs`: rysuje drogi słowami użytkownika, a przy błędzie najkrótszą drogę do niego.

| Konfiguracja | Co sprawdza |
| --- | --- |
| `Zadania.cfg` | Droga prowadzącego i jednego studenta, do rysunku. |
| `Zadania-szeroko.cfg` | Sześć zakresów, każdy osobno: układanie w dwóch oknach, dwa okna studenta, zawodna pamięć, agent, liczenie belki, rozmowa przed obroną. |
| `Zadania-po-poprawkach.cfg` | Program ze wszystkimi poprawkami z tabeli wyżej. Trzymają wszystkie obietnice, więc poprawki wystarczają i nie kłócą się ze sobą. |

## Czy Twoja zmiana tego dotyczy

| Kod | Na czym opiera się model |
| --- | --- |
| `zadania/stan.ts` `rozdano`, `rozdaneInaczej`, `wszyscyMajaTeDane` | Zadanie pamięta każdą rozdaną wersję. Porównuje tylko to, od czego zależą numery, i tylko prowadzący może powiedzieć, że dawnych wersji nikt już nie ma. |
| `pakiety/zadania/src/format.ts`, `zapiszPlikProwadzacego` | Plik z rozdanymi wersjami ma `wersja: 2`, więc starszy program prosi o aktualizację, zamiast je zgubić. |
| `zadania/stan.ts` `zapisUkladanego`, `stan/zapis-po-ciszy.ts` | Układanie zapisuje się po pół sekundy ciszy, a od razu przy zamknięciu okna i przejściu do innego zadania. |
| `zadania/stan.ts` `otworzZapisane` | Lista mówi tylko, które zadanie otworzyć. Treść przychodzi z pamięci w chwili otwarcia i nie zapisuje się, dopóki ktoś jej nie zmieni. |
| `zadania/odpowiedzi.ts` `jestDoInnejBelki` | Odpowiedź niesie odcisk belki, dla której ją wpisano, a ekran porównuje go z belką, którą pokazuje. |
| `zadania/stan.ts` `rozwiaz` | Najpierw odczyt, potem ekran. Otwarcie nie zapisuje żadnej odpowiedzi, tylko numer. Na ekranie zostaje to, co wpisano w trakcie odczytu. |
| `zadania/stan.ts` `odpowiedz`, `zmienNumer`, `zadania/odpowiedzi.ts` | Każda odpowiedź to osobny wpis w pamięci, z zadaniem, numerem i wielkością w kluczu, więc okna i numery niczego sobie nie nadpisują. Zapis to jeden `put` w tej samej chwili, bo odczyt przed zapisem nie zdążyłby przy zamykaniu okna. |
| `zadania/pamiec.ts` `zapamietaj` | Nieudany zapis czeka i idzie jeszcze raz po następnym udanym. Dopóki coś czeka, ekran o tym mówi. |
| `api/przegladarka.ts` `szuflada` | Zapisy i odczyty idą w kolejności zlecenia. Zapis zlecony przed zamknięciem okna dochodzi. Odczyt odróżnia brak zapisu od nieudanego odczytu. |
| `agent/okno.ts` `zakazZadania`, `wykonaj`, `agent/ekran.ts` `ustawEkran` | Zakaz jest sprawdzany na początku i jeszcze raz po każdym czekaniu, tuż przed zmianą ekranu. Patrzy na stan okna i na pole `zadanieOdProwadzacego` w dokumencie. |
| `zadania/useWarianty.ts`, `Rozwiazywanie.tsx` | Pusty wynik z wątku znaczy porażkę, a ekran pokazuje wtedy to samo co w trakcie liczenia. |
| `obrona/stan.ts` `usePytania`, `obrona/index.tsx` | Rozmowa zaczyna się raz na sesję, a pusta lista pytań wygląda jak rozmowa skończona. |

`model/opis.json` trzyma skróty tych funkcji i commit, na którym ktoś ostatnio potwierdził, że model je opisuje. Gdy funkcja się zmieni, `npm run modele` pada i wymienia ją z nazwy. Przeczytaj zmianę wobec tabeli, popraw model, jeżeli trzeba, i dopiero wtedy: `npm run modele -- zadania --potwierdz`.

## Gdy coś pada

- Pada `model-zadania*.test.ts` na jednym kroku: program i model rozeszły się w tym kroku. Zmiana była zamierzona, to popraw model. Nie była, to błąd programu.
- Pada obietnica w TLC, a testy przechodzą: narysuj drogę przez `/statechart` i odtwórz ją testem w `model-zadania-obietnice.test.ts`. Test też pokazuje szkodę: błąd programu. Test nie pokazuje: model robi krok, którego program nie robi.
- Pada test znanego naruszenia: ktoś je naprawił. Zmień model tak, żeby opisywał nowy kod bez przełącznika z `Poprawki`, usuń obietnicę z `znane` i przerób test na zwykły.

Zmiana zamierzona zaczyna się od zdania w tabeli obietnic, potem model, potem kod. Po każdej zmianie modelu uruchom `node .agents/skills/verify-zadania/model/drogi.mjs`. Zapisuje drogi, które przechodzą testy, a bez tego pierwszy test pada.

## Czego model nie obejmuje

- Liczby w polu przed Enterem albo wyjściem z pola. Żyje tylko w `PustaLiczba` i zamknięcie karty skrótem może ją zgubić. Sprawdzi to dopiero przeglądarka.
- Nowej wersji silnika, która odrzuca inne belki niż stara i przez to przesuwa numery. Pilnuje tego test „numery znaczą to samo co w dniu rozdania”, a student zobaczy to przy swoich liczbach dzięki odciskowi belki.
- Usuwania zadań z listy i cofania tego usunięcia, kasowania pojedynczej odpowiedzi, pytań i tolerancji. Usuwanie i dawny format zapisu sprawdza `model-zadania-obietnice.test.ts`.
- Dwóch linków klikniętych tak szybko, że drugi rozpakuje się przed pierwszym.
- Połączenia z pamięcią zerwanego przez nowszą wersję programu w innej karcie.
- Dwóch okien, w których prowadzący naraz układa to samo zadanie. Zostaje ostatni zapis.
- Zmiany numeru i danych jednocześnie z pracą w dwóch oknach. Zakresy są osobne, bo razem mają miliony stanów.
- `pomylka/stan.ts`. Trzyma tylko wybór i odpowiedzi na pytania o pokaz, a po odświeżeniu zaczyna od nowa bez szkody.

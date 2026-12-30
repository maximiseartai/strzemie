# 16. Czego potrzebuje branża i co z tego wynika dla Strzemienia

Stan na 30.12.2026. Synteza czterech wycinków: [Polska](16a-potrzeby-polska.md), [świat](16b-potrzeby-swiat.md), [rynek i luki](16c-potrzeby-rynek.md), [dowody](16d-potrzeby-dowody.md) oraz wcześniejszego [05](05-glosy-branzy.md).
Razem 761 nowych zapisów i 128 starszych. Numery PL, S, R, D i P prowadzą do rekordów z cytatem i linkiem. Wnioski o kolejności są oceną, nie cytatem.

## W jednym akapicie

Konstruktor nie szuka kolejnego kalkulatora. Ma arkusz, który daje wynik w 15 sekund, i program z pierwszej pracy. Zmieni narzędzie, gdy nowe da mu coś, czego arkusz nie da: **pewność, że nic nie zostało przemilczane, odpowiedź "ile to jeszcze uniesie", porównanie przed i po zmianie oraz pręty gotowe na rysunek**. 3D i próba do zniszczenia przekonają studenta i pomogą wyjaśnić wynik inwestorowi, ale biura po nie nie przyjdą.

## Dla kogo

| | Projektant w małym biurze | Osoba oceniająca istniejącą belkę | Student i dyplomant |
|---|---|---|---|
| Chce osiągnąć | oddać poprawny projekt przed terminem | powiedzieć, ile belka uniesie, i się pod tym podpisać | zrozumieć i sprawdzić własne obliczenia |
| Boli | rysunek i wykaz stali, wpisywanie tego samego dwa razy, poprawki "na wczoraj" (PL024, PL080, PL097) | programy pytają o wymiarowanie, a belka już stoi (PL110, PL111) | nie rozumie, skąd wynik, nie umie naszkicować prętów z wykresu (PL010, PL104) |
| Boi się | że program coś przemilczał (PL055), że sam pomylił schemat (PL022) | że dobra belka "nie przejdzie" według nowej normy (PL061) | kolokwium i obrony |
| Obejście | własny Excel, liczenie w dwóch programach | zwykły program do projektowania, pręty wpisane z archiwum | gotowe projekty kupione za 1 do 2 tys. zł (PL103) |
| Marzy o | "tu użyto takiego równania" i o tym, żeby od razu było widać, co nie przechodzi (S090, S155) | dopuszczalnym obciążeniu i wskazaniu, który pręt decyduje | wykresie, który reaguje, i sprawdzeniu swojego wyniku (PL041) |
| Płaci | 160 do 890 zł raz, nie abonament (PL149) | za wiarygodność, nie za ładny widok | prawie nic |
| Blokada | 53% pracowni nie ma pieniędzy ani czasu na nowe narzędzia | brak dowodu, że program liczy dobrze | nie wie, od czego zacząć |

Najlepsza grupa na start to dyplomanci i studenci: mają potrzebę, na którą odpowiada nasza próba, i nie mają 25 lat własnych arkuszy. Najlepsza droga do biur prowadzi przez istniejące belki, bo tam luka jest największa.

## Potrzeby według siły dowodu

| Potrzeba | Dowód | Kto dziś to daje | Stan u nas |
|---|---|---|---|
| Nic nie przemilczeć: założenia, przyczyna, odmowa | mocny: PL055, PL126, R231, R233, D14 | nikt w pełni | częściowo |
| Norma, załącznik i data przy wyniku | mocny w Polsce: 20 głosów, wycofanie 17.05.2024 | częściowo | w notce |
| Krótka notka, pełne kroki na życzenie | mocny: 20 głosów, 123 poparcia | częściowo | **jest** |
| Pręty na rysunku i wykaz stali | mocny: 684 poparcia w Revicie, 10 głosów w Polsce | Specbud za dopłatą | brak |
| "Ile uniesie ta belka" | średni w Polsce, słaby za granicą | nikt w jednym kroku | silnik gotowy, brak wejścia |
| Porównanie przed i po, warianty | średni: S093, 20 segregatorów po zmianie kilku podciągów | prawie nikt | brak |
| Skręcanie w programie do belki | średni: 19 głosów w SkyCiv bez skutku od 2023 r. | arkusz, tylko prostokąt | **jest** |
| Dowód poprawności na widoku | mocny: PL116, PL130, prośby od 2014 r. | prawie nikt | dane są, brak ekranu |
| Ugięcie jako zakres | średni: różnice do 100% między programami | nikt | brak |
| Na czym leży belka | mocny dowód szkód (D02, D11, P25), nikt o to nie prosi | nikt | brak |
| Ile kg/m² jeszcze: balkon, panele, magazyn energii | przepisy od 1.12.2026 i 31.12.2026, nikt o to jeszcze nie prosi | nie znaleziono | silnik gotowy, brak wejścia |

## Gdzie dowody przeczą naszym pomysłom

1. **3D nie sprzedaje się samo.** Zero próśb wśród 990. Ma odpowiadać na pytanie "który pręt, gdzie i dlaczego", nie ozdabiać.
2. **Samo oglądanie animacji nie uczy.** W badaniu z fizyki pokaz dał 24%, a brak pokazu 22%. Pytanie przed pokazem dało 30%. Animacja zniszczenia ma zaczynać się od pytania "gdzie pęknie?".
3. **Pożar nie wyróżnia.** Ma go sześciu konkurentów. Robimy go dla kompletności.
4. **Nie jesteśmy pierwsi z próbą do zniszczenia ani z belką 3D.** Były ATENA, Response-2000 i Statiko.
5. **W Polsce częściej pyta się o płytę i strop niż o belkę** (28,5% wobec 8,7% tytułów na forum konstruktorów). Belka jest częścią stropu, więc program musi umieć przyjąć obciążenie ze stropu.
6. **Zakres i niepewność nie na pierwszym ekranie.** Dotyczą ugięcia i czekają pod kliknięciem.

## Gdzie możemy być pierwsi

| Hasło | Warunek, zanim wolno go użyć |
|---|---|
| Wynik zestawiony z podobnymi belkami zniszczonymi w laboratoriach | działający ekran, 1238 belek z podanymi autorami |
| Pierwsza w Polsce, jaką znaleźliśmy, pełna belka według Eurokodu z polskim załącznikiem i skręcaniem w przeglądarce | zamknięte błędy z raportu 14 |
| Jedno pytanie "ile jeszcze uniesie" dla istniejącej belki, także w kg/m² dla balkonu i paneli | działające wejście, wyraźne ograniczenia, sprawdzenie, czy nikt nas nie wyprzedził |
| Program, który pyta, na czym leży belka, i pokazuje oba wyniki | działająca podpora podatna |

## Kolejność budowy po tym badaniu

Zmienia plan z [14-kompletnosc.md](14-kompletnosc.md): rzeczy, o które ludzie proszą i które chronią przed szkodą, wyprzedzają rzadkie moduły normy.

1. **Prawda.** Błędy po niebezpiecznej stronie, przyczyna i rada przy każdym warunku, założenia obok wyniku, norma z załącznikiem i datą, γ_C 1,4 i 1,5 obok siebie.
2. **Ile jeszcze uniesie.** Drugie wejście: istniejące pręty, stara stal, wynik jako dopuszczalne obciążenie w kN/m² i kg/m² i pręt, który decyduje. Wariant dla balkonu z panelami i magazynem energii.
3. **Pręty na budowę.** Dobór prętów jako podpowiedź, wykaz stali, rysunek do PDF i DXF.
4. **Szybciej niż arkusz.** Belka z klawiatury w 15 sekund, obciążenie ze stropu z warstw, porównanie przed i po, warianty.
5. **Dowód.** Strona "Sprawdzenie": książki, biblioteki innych autorów, laboratoria, lista znanych błędów.
6. **Nauka.** Próba do zniszczenia z pytaniem przed pokazem, animacje, szkic prętów z wykresu.
7. **Podpory.** Na czym leży belka, podpora podatna, faza budowy, tolerancja położenia prętów górnych.
8. **Kompletność.** Pożar, ugięcie w czasie, siła podłużna, zmęczenie, otwory, sprężenie.

Punkty 5, 6 i 8 już trwają, bo nie zależą od wcześniejszych. Pozostałe wchodzą w tej kolejności.

## Czego nie robić

Czatu z AI, wielu norm świata, abonamentu i obowiązkowego konta, modułu do egzaminu na uprawnienia, prawdopodobieństwa na głównym ekranie, edytora własnych obliczeń. Każde z nich ma albo zero próśb, albo dobrych konkurentów.

## Czego nie wiemy

- **Studenci i lata 2020 do 2026 w Polsce.** Tylko 38 polskich wypowiedzi jest z tego okresu, a 90 ze 158 pochodzi z jednego forum.
- **Zamknięte grupy na Facebooku, Pracuj.pl, nowsze wątki forum konstruktorów, Autodesk Ideas, G2.** Wymagają logowania albo ręcznego otwarcia.
- **Ile trwa jedna belka** w polskim biurze. Nie ma takiego pomiaru.
- Żadna liczba głosów nie zastąpi rozmowy. Najtańszy następny krok to pięć osób: dwóch projektantów, jeden rzeczoznawca, dwóch dyplomantów. Zadanie: wpisz belkę z kartki i powiedz, czy się pod nią podpiszesz.

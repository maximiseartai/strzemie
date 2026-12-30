# Kontrakt badania potrzeb branży

Uzupełnia `research/KONTRAKT.md`, który obowiązuje w całości. Przeczytaj oba.

## Cel, słowami zleceniodawcy

"Czego ludzie z branży potrzebują, jakie są ich problemy z dzisiejszym softwarem, gdzie są luki na tym rynku, gdzie możemy być pierwsi, gdzie możemy pokazać coś nowego. Chcę poznać ich marzenia, ich bóle, ich problemy, ich blokady, przeszkody, frustracje, to, co chcą osiągnąć, i projektować to pod nich."

Branża to konstrukcje żelbetowe, a w niej belki: nośność, zginanie, ścinanie, skręcanie, naprężenia, ugięcie, pełzanie, rysy, obciążenia, warunki podparcia, zbrojenie, rysunek, notka. Rynek polski jest najważniejszy, zagraniczny pokazuje, co da się przenieść.

## Czym to badanie różni się od poprzedniego

`research/05-glosy-branzy.md` ma 128 wypowiedzi, ale prawie bez polskich forów, z jednym zapytaniem do Reddita i bez portali z życzeniami użytkowników. Nie powtarzaj tamtych wypowiedzi. Szukaj głębiej: całych wątków, odpowiedzi pod nimi, próśb o funkcje z liczbą głosów, skarg powtarzanych latami, obejść, które ludzie sami sobie budują (arkusze, skrypty), i rzeczy, o których mówią "gdyby tylko".

## Zapis wypowiedzi

`research/dane/potrzeby-<wycinek>.json`, lista rekordów:
`id`, `data`, `kraj`, `serwis`, `url`, `kto` (projektant, sprawdzający, rzeczoznawca, wykonawca, student, wykładowca, producent, nieznane), `sytuacja` (co próbował zrobić), `bol`, `obejscie` (co robi zamiast), `marzenie` (czego by chciał), `cytat` (najwyżej 25 słów, dosłownie, w oryginale), `tlumaczenie`, `poparcie` (głosy, odpowiedzi, polubienia, gdy widać), `temat`, `sila` (1 wzmianka, 2 wyraźna skarga, 3 blokuje pracę albo ktoś płaci za obejście), `dostep` (otwarte, archiwum, streszczenie wyszukiwarki).

- Bez nazwisk, nicków i danych, po których da się rozpoznać osobę.
- Cytaty sprawdza skrypt: muszą występować dosłownie w pobranej treści. Streszczenia wyszukiwarki oznaczaj jako takie, liczą się osobno i słabiej.
- Zapisz też głosy przeciwne i sytuacje, w których ludzie są zadowoleni. Badanie, które potwierdza wszystko, nic nie mówi.
- Rozróżniaj, co ludzie mówią, od tego, co robią i za co płacą.

## Dostęp

Tylko treści publiczne. Bez logowania, zakładania kont, pisania do kogokolwiek, omijania płatnych treści i zabezpieczeń. Przeglądarki zleceniodawcy nie używaj. Gdy serwis blokuje: publiczne API, archiwa (Wayback, Arctic Shift, PullPush), wersje mobilne, kanały RSS, wyniki wyszukiwarki. Zapisz dokładnie, czego nie dało się przeczytać i co by tam prawdopodobnie było, żeby zleceniodawca mógł zdecydować, czy chce to sprawdzić sam.

## Raport wycinka

Po polsku, prostym językiem: najpierw 10 ustaleń, które zmieniają produkt, potem tematy uszeregowane według siły i liczby głosów, osobno bóle, obejścia, marzenia i blokady (dlaczego ludzie nie zmieniają narzędzia mimo narzekań). Przy każdym temacie: czy ktoś to dziś rozwiązuje, jak dobrze i za ile. Na końcu lista miejsc, w których nikt tego nie robi.

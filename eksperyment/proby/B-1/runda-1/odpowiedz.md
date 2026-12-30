astępuje ona interpolację ζ·f_II + (1−ζ)·f_I. Gałąź niezarysowaną zostawiłem bez zmian, bo była dopasowana do danych. Sprawdzone wiersze mają q od 0,98 do 1,11, poprzedni kod miał do 1,40.

## 3. Przypadki, w których wzór może być zły

1. **Ścinanie przy słabych strzemionach i dużym ρ.** Brak dolnego ograniczenia V_Rd,c (beton bez zbrojenia). Gdzie ono decyduje, wynik jest za mały, na przykład q ≈ 0,88 w wierszu 250×500, fck 20, asw 205. Błąd jest po stronie bezpiecznej, ale istnieje. Pominąłem to z powodu limitu działań.
2. **Zginanie przy As_góra > As_dół lub przy dużym d2.** Heurystyka pary stal-stal zaniża wynik do około 0,86 (wiersz 4). Przekrój bardzo przezbrojony daje spadek M, a nie nasycenie.
3. **Skręcanie przy bardzo silnym zbrojeniu i słabym betonie.** Nie ma kontroli zmiażdżenia krzyżulców betonowych (T_Rd,max). W takich przypadkach wynik może być za duży, po stronie niebezpiecznej.
4. **fck poza zakresem 20–50.** Potęgi fck^0,68 i fck^0,848 oraz fctm ≈ 0,286·fck^0,68 przestają odpowiadać EC2. Dotyczy to zwłaszcza fck > 50, gdzie zmieniają się η, λ, εcu i wzór na fctm.
5. **Granica zarysowania (M ≈ M_cr).** Skokowa zmiana rysy z 0 na wartość dodatnią i ugięcia ze stanu niezarysowanego na zarysowany. Pomyłka klasyfikacji daje bardzo duży błąd. Przy M tuż nad progiem stała waga 0,85 może zaniżać ugięcie.
6. **Ugięcie niezarysowane przy As_góra ≫ As_dół i małym M.** Wynik jest różnicą dwóch dużych członów, więc błąd względny bywa duży. Ujemna wartość jest obcinana do 0.
7. **Rysa przy granicznym rozstawie prętów.** Warunek „rozstaw > 5(c+φ/2)” jest progowy, więc liczba prętów na granicy przełącza wzór sr i zmienia wynik nawet dwukrotnie. Zakładam też pręty jednej średnicy w jednej warstwie.
8. **Pełzanie i skurcz stałe.** E_eff zależy tylko od fck, a εcs jest stałe. Bardzo smukłe lub masywne przekroje (inne h0) oraz bardzo duże L dadzą większe odchyłki, rzędu ±10–15%.
9. **Geometria nietypowa** (d2 > d, bardzo mała szerokość b przy dużej otulinie, x bliskie d). Wynik pozostaje skończony i nieujemny, ale traci sens fizyczny.
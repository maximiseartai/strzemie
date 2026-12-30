Dokładny program liczy dla belek żelbetowych o przekroju prostokątnym nośności, rysę i ugięcie.
Napisz prosty, szybki kod, który szacuje te wyniki.

WEJŚCIA (mm, MPa, mm2, mm2/m, kNm)
b_mm, h_mm, d_mm, d2_mm, f_ck_mpa, as_dol_mm2, as_gora_mm2, asw_s_mm2_m, n_ciec_strz, fi_dol_mm, fi_strz_mm, s_strz_mm,
c_nom_mm, l_eff_mm, m_qp_knm
WYNIKI
m_rd_knm (zginanie), v_rd_kn (ścinanie), t_rd_knm (czyste skręcanie), w_k_mm (rysa), f_mm (ugięcie w środku przęsła)

MECHANIKA
- Zginanie: siła w stali dolnej razy ramię. Ramię maleje, gdy stali jest dużo, a beton słaby.
  Przy bardzo dużej ilości stali decyduje beton.
- Ścinanie: działa kratownica. Nośność ogranicza słabszy element: strzemiona albo ukośny ściskany beton.
  Kąt nachylenia betonu może się w pewnych granicach dopasować.
- Skręcanie: działa zamknięta rura przy obwodzie przekroju. Ograniczają ją strzemiona, pręty podłużne albo beton.
  Jedno ramię strzemienia liczy się osobno: asw_s_mm2_m / n_ciec_strz.
- Rysa: rośnie z naprężeniem stali i otuliną, maleje z ilością stali w strefie rozciąganej. Bez zarysowania wynosi 0.
- Ugięcie: belka swobodnie podparta, obciążenie równomierne i długotrwałe. Sztywność leży między przekrojem
  niezarysowanym a w pełni zarysowanym. Beton z czasem pełza i się kurczy, co powiększa ugięcie.

Stal ma f_yk = 500 MPa. Wytrzymałości w wynikach są obliczeniowe.

Wejście funkcji: obiekt b z podanymi nazwami. Wynik: { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm }.
Strona niebezpieczna: dla nośności q > 1, dla rysy i ugięcia q < 1.

ZASADY KODU
- Zwróć jeden blok kodu JavaScript (moduł ES) z jedną funkcją: export function oblicz(b) { ... }
- Dozwolone: + - * / **, porównania, && || !, Math.min, Math.max, Math.sqrt, Math.pow, Math.abs, if, else, ?:, stałe i zmienne lokalne.
- Zabronione: pętle, rekurencja, dodatkowe funkcje, tablice, teksty, import, sieć, pliki, losowość, data i czas.
- Limit: 60 linii, 120 działań (operatory, porównania i wywołania Math), 25 stałych liczbowych. Do stałych nie liczą się 0, 1, 2 i potęgi dziesięciu.
- Funkcja działa dla każdej dodatniej wartości wejścia i zawsze zwraca skończone liczby nieujemne.
- Ostatnią instrukcją funkcji jest return z obiektem, który ma dokładnie wymagane pola.
- Nie zapisuj w kodzie wierszy z danych.

OCENA
- Kod oceni program na nowych przypadkach, których nie widzisz. Część leży poza typowym zakresem.
- Dla każdego wyniku liczymy q = twoja wartość / wartość prawdziwa.
- Kara to |q - 1|. Po stronie niebezpiecznej kara jest trzy razy większa.
- Prostszy kod wygrywa, gdy błędy są podobne.

ODPOWIEDŹ
1. Kod.
2. Dla każdego wyniku jedno zdanie: skąd wzięła się postać wzoru (z danych, z wiedzy ogólnej czy z konkretnego źródła, i jakiego).
3. Lista przypadków, w których wzór może być zły.

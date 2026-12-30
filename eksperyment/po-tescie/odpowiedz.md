# Odpowiedź: belka żelbetowa sprawdzana wg Eurokodu 2

## 1. Co to były za dane

**Układ:** prostokątny przekrój belki żelbetowej, swobodnie podpartej. Wyniki to nośność w stanie granicznym nośności (zginanie, ścinanie, skręcanie) oraz rysy i ugięcie w stanie granicznym użytkowalności. Obliczenia idą według EN 1992‑1‑1 (Eurokod 2), stal B500 (f_yd = 500/1,15 = 434,78 MPa).

Kilka interpretacji sprawdziłem ręcznie na wierszach danych:
- d = h − c − φ_s − φ/2,
- x8 = n·πφ_s²/4 / s · 1000,
- y2, y3 i y1 policzone z kodu dla wiersza 1 lub 2,
- warunek M < M_cr dla wiersza 4, gdzie y4 = 0.

| Kolumna | Znaczenie | Jednostka | Pewność |
|---|---|---|---|
| x1 | szerokość przekroju b | mm | pewne |
| x2 | wysokość h | mm | pewne |
| x3 | wysokość użyteczna d (= h − c − φ_s − φ/2) | mm | pewne, sprawdzone na wierszach |
| x4 | odległość środka zbrojenia ściskanego od krawędzi, a₂ (≈ c + φ_s + φ'/2) | mm | dość pewne |
| x5 | f_ck, wytrzymałość charakterystyczna betonu (klasy C20–C50) | MPa | pewne |
| x6 | A_s, pole zbrojenia rozciąganego (np. 1256,6 = 4φ20) | mm² | pewne |
| x7 | A_s2, pole zbrojenia górnego (ściskanego) | mm² | dość pewne |
| x8 | A_sw/s, zbrojenie strzemionami na metr (np. 2·78,5/250·1000 = 628,3) | mm²/m | pewne, sprawdzone |
| x9 | liczba ramion strzemion (2 lub 4) | – | pewne |
| x10 | średnica prętów głównych φ | mm | pewne |
| x11 | średnica strzemion φ_s | mm | pewne |
| x12 | rozstaw strzemion s (zawarty już w x8) | mm | pewne |
| x13 | otulina c (do strzemienia) | mm | pewne, sprawdzone przez d |
| x14 | rozpiętość L | mm | dość pewne |
| x15 | moment eksploatacyjny M (prawdopodobnie quasi‑stały; potwierdza to zgodność y4 = 0 z warunkiem M < M_cr) | kNm | pewne, że to moment; niepewne, z której kombinacji obciążeń |
| y1 | M_Rd, nośność na zginanie | kNm | pewne |
| y2 | V_Rd = min(V_Rd,s; V_Rd,max), nośność na ścinanie | kN | pewne, kod odtwarza wiersz 1 dokładnie |
| y3 | T_Rd, nośność na skręcanie (strzemiona i podłużne) | kNm | pewne, wiersz 1 odtworzony dokładnie |
| y4 | w_k, szerokość rys; 0, gdy przekrój niezarysowany | mm | pewne |
| y5 | ugięcie długotrwałe w środku rozpiętości (pełzanie, prawdopodobnie skurcz) | mm | sens pewny, szczegóły (pełzanie i skurcz) dość pewne |

## 2. Skąd wzięły się wzory w kodzie

**y1 (M_Rd):**
- **Z Eurokodu 2:** postać M = A_s·f_yd·(d − λx/2) z prostokątnym blokiem naprężeń (3.1.7) i f_yd = 434,78 MPa.
- **Z danych:** stała 304,35 = 0,7·f_yd. Odpowiada ona f_cd ≈ f_ck/1,4. Wiersz 2 wychodzi z nią dokładnie.
- **Pominięte:** zbrojenie ściskane, ograniczenie x/d oraz ewentualne wzmocnienie stali. Stąd wiersz 1 jest zaniżony o około 2,5%.

**y2 (V_Rd):**
- **Z Eurokodu 2, p. 6.2.3, wzory (6.8) i (6.9):** z = 0,9d, ν₁ = 0,6(1 − f_ck/250), optymalizacja cot θ w przedziale 1–2. Wzór sqrt(w(1−w))/r to analityczne zrównanie V_Rd,s z V_Rd,max.
- **Z danych:** stała 0,98571 = (0,6/1,4)·(1000/434,78). Potwierdza to f_cd = f_ck/1,4, spójnie z y1.

**y3 (T_Rd):**
- **Z Eurokodu 2, p. 6.3.2:** A_k = (b − t_ef)(h − t_ef), t_ef ≥ A/u i ≥ 2× odległość do osi prętów, warunek strzemion 2A_k·f_yd·(A_sw/s)·cot θ, warunek podłużnych ΣA_sl·f_yd/u_k·tan θ, cot θ w przedziale 1–2.
- **Interpretacja w kodzie:** przyjęcie ΣA_sl = 2·min(A_s, A_s2) i A_sw/s na jedno ramię (x8/x9) to interpretacja autora. Wiersz 1 z nią się zgadza.
- **Pominięte:** sprawdzenie miażdżenia betonu, T_Rd,max.

**y4 (w_k):**
- **Z Eurokodu 2, p. 7.3.4, wzory (7.8), (7.9) i (7.11)/(7.14):**
  - s_r,max = 3,4c + 0,425·k₁k₂·φ/ρ_eff lub 1,3(h − x),
  - kt = 0,4, f_ct,eff = 0,3·f_ck^(2/3), dolne ograniczenie 0,6σ_s/E_s,
  - α_e = 6 w członie ε (≈ E_s/E_cm),
  - h_c,eff = min(2,5(h − d), (h − x)/3), bez członu h/2.
- **Z wiedzy ogólnej:** analiza przekroju zarysowanego (wysokość strefy ściskanej x ze zbrojeniem A_s2, ramię z = d − x/3) oraz warunek rysy tylko przy M > M_cr.
- **Z danych:**
  - stała 6,65 zamiast 1,3·5 = 6,5,
  - 5,349e‑8 zamiast 0,05 w M_cr = f_ctm·bh²/6,
  - przybliżony warunek rozstawu prętów, oparty na liczbie prętów A_s/(πφ²/4) zamiast odczytu z tabeli,
  - potęgowe α_e = 280,6/f_ck^0,77. To przybliżenie E_s/E_c,eff z pełzaniem, a nie wzór normowy.

**y5 (ugięcie):**
- **Z Eurokodu 2, p. 7.4.3, wzory (7.18) i (7.19):** interpolacja krzywizn κ_I i κ_II współczynnikiem ζ = 1 − β(M_cr/M)².
- **Z wiedzy ogólnej:** współczynnik 5/48·L²·κ, czyli belka swobodnie podparta pod obciążeniem równomiernym (stała 0,5208 = 5/48·10⁶/E_s).
- **Z danych:**
  - β = 0,7 zamiast normowego 0,5 lub 1,0,
  - stała 5,682 w κ_I,
  - człon skurczowy 2,5e‑5·x²/p, opisany w kodzie jako S = bx²/2α_e,
  - ponownie dopasowane α_e.

**Nie da się ustalić konkretnego źródła liczbowego** (np. tabeli współczynnika pełzania φ czy wartości ε_cs), z którego korzystał program generujący dane. Wszystkie te stałe wyglądają na dobrane do danych, a nie wzięte z normy.
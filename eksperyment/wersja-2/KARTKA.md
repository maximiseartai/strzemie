# Belka na kartce

Te same wzory co w szybkim algorytmie i w [arkusz.xlsx](arkusz.xlsx). Prostokąt z jedną warstwą prętów, podparty na końcach, obciążenie równomierne, stal B500, beton do C50/60.
Liczymy w N, mm i MPa, a momenty podajemy w kNm. `jeśli(warunek; tak; nie)`. Tabele i liczby wpisuje `node eksperyment/wersja-2/arkusz.ts`.

Przykład: b = 300 mm, h = 500 mm, f_ck = 30 MPa, c = 25 mm, n₁ = 4, φ₁ = 20 mm, n₂ = 2, φ₂ = 12 mm, φ_s = 8 mm, m = 2, s = 200 mm, L = 6000 mm, M_qp = 90 kNm.

## Pręty i materiały

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| A_s | `n₁·π·φ₁^2/4` | 1257 mm² | pole prętów | pręty dolne |
| A_s2 | `n₂·π·φ₂^2/4` | 226,2 mm² | pole prętów | pręty górne |
| a_w | `π·φ_s^2/4/s·500/1,15` | 109,3 N/mm | 6.2.3 | jedno ramię strzemion na 1 mm belki razy f_ywd |
| d | `h-c-φ_s-φ₁/2` | 457 mm | 6.1 | od góry do prętów dolnych |
| d₂ | `c+φ_s+φ₂/2` | 39 mm | 6.1 | od góry do prętów górnych |
| f_cd | `f_ck/1,4` | 21,43 MPa | 3.1.6, NA.2.2 | beton |
| f_yd | `500/1,15` | 434,8 MPa | 3.2.7 | stal |
| νf_cd | `0,6·(1-f_ck/250)·f_cd` | 11,31 MPa | (6.6N) | beton w krzyżulcach |
| f_ctm | `0,3·f_ck^(2/3)` | 2,896 MPa | tabl. 3.1 | beton na rozciąganie |
| E_cm | `22000·((f_ck+8)/10)^0,3` | 32840 MPa | tabl. 3.1 | moduł betonu |

## Zginanie

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| N_c | `17/21·b·f_cd` | 5204 N/mm | (3.17) | siła w betonie na 1 mm strefy ściskanej |
| A′_s2 | `jeśli(s<=15·φ₂; A_s2·(1-f_cd/f_yd); 0)` | 0 mm² | 9.2.1.2(3) | pręty górne w ściskaniu, bez wypartego betonu |
| x_p | `min((A_s+A_s2)·f_yd/N_c; max((A_s-A′_s2)·f_yd/N_c; (√((700·A′_s2-A_s·f_yd)^2+4·N_c·(700·A′_s2·d₂))-(700·A′_s2-A_s·f_yd))/(2·N_c); (√((700·A_s2-A_s·f_yd)^2+4·N_c·(700·A_s2·d₂))-(700·A_s2-A_s·f_yd))/(2·N_c)))` | 105 mm | 6.1(2) | oś obojętna, gdy pręty dolne płyną |
| x_s | `min((√((700·A_s-A_s2·f_yd)^2+4·N_c·(700·A_s·d))-(700·A_s-A_s2·f_yd))/(2·N_c); max((√((700·A_s+A′_s2·f_yd)^2+4·N_c·(700·A_s·d))-(700·A_s+A′_s2·f_yd))/(2·N_c); (√((700·(A_s+A′_s2))^2+4·N_c·(700·(A_s·d+A′_s2·d₂)))-(700·(A_s+A′_s2)))/(2·N_c); (√((700·(A_s+A_s2))^2+4·N_c·(700·(A_s·d+A_s2·d₂)))-(700·(A_s+A_s2)))/(2·N_c)))` | 206 mm | 6.1(2) | oś obojętna, gdy pręty dolne są sprężyste |
| x | `min(x_p; x_s)` | 105 mm | 6.1 | prawdziwa jest mniejsza |
| σ₁ | `min(f_yd; 700·(d-x)/x)` | 434,8 MPa | 3.2.7 | naprężenie w prętach dolnych |
| σ₂ | `max(-f_yd; min(f_yd; 700·(x-d₂)/x))` | 434,8 MPa | 3.2.7 | naprężenie w prętach górnych, ściskanie dodatnie |
| M_Rd | `(A_s·σ₁·d-99/238·N_c·x^2-jeśli(σ₂<0; A_s2; A′_s2)·σ₂·d₂)/10^6` | 225,8 kNm | 6.1 | NOŚNOŚĆ NA ZGINANIE |

## Ścinanie

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| ctg_V | `min(2; max(1; √(max(0; b·νf_cd/(m·a_w)-1))))` | 2  | 6.2.3(2), NA.2.5 | ctg θ, który zrównuje strzemiona z betonem |
| V_Rd,s | `0,9·d·m·a_w·ctg_V/1000` | 179,8 kN | (6.8) | strzemiona |
| V_Rd,max | `0,9·d·b·νf_cd/(ctg_V+1/ctg_V)/1000` | 558,4 kN | (6.9) | krzyżulce |
| k | `min(2; 1+√(200/d))` | 1,662  | 6.2.2(1) | wpływ wysokości |
| V_Rd,c | `max(0,18/1,4·k·(100·min(0,02; A_s/(b·d))·f_ck)^(1/3); 0,035·k^1,5·√(f_ck))·b·d/1000` | 88,4 kN | (6.2.a), (6.2.b) | sam beton |
| V_Rd | `max(V_Rd,c; min(V_Rd,s; V_Rd,max))` | 179,8 kN | 6.2.1 | NOŚNOŚĆ NA ŚCINANIE |

## Samo skręcanie

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| t_ef | `max(b·h/(2·(b+h)); 2·(h-d); 2·d₂)` | 93,75 mm | 6.3.2(1) | grubość ścianki rury |
| A_k | `max(0; b-t_ef)·max(0; h-t_ef)` | 83790 mm² | 6.3.2(1) | pole w środku rury |
| pas | `min(A_s; A_s2)·f_yd/max(1; b+h-2·t_ef)` | 160,6 N/mm | (6.28) | słabszy pas prętów podłużnych |
| ctg_T | `min(2; max(1; √(min(max(0; νf_cd·t_ef/a_w-1); pas/a_w))))` | 1,212  | 6.3.2(2) | ctg θ |
| T_Rd | `2·A_k·max(0,7·f_ctm/1,4·t_ef; min(νf_cd·t_ef/(ctg_T+1/ctg_T); a_w·ctg_T; pas/ctg_T))/10^6` | 22,75 kNm | (6.26), (6.28), (6.30), (6.31) | NOŚNOŚĆ NA SKRĘCANIE |

## Pełzanie, skurcz i sztywność

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| h₀ | `b·h/(b+h)` | 187,5 mm | (B.6) | miarodajny wymiar |
| a | `min(1; 35/(f_ck+8))` | 0,9211  | (B.8c) | poprawka dla mocnego betonu |
| φ_∞ | `(1+5/h₀^(1/3)·a^0,7)·a^0,2·16,8/√(f_ck+8)/(0,1+28^0,2)` | 2,389  | (B.1) do (B.5) | pełzanie końcowe, wilgotność 50%, obciążenie po 28 dniach |
| α_e | `200000·(1+φ_∞)/E_cm` | 20,64  | (7.20) | stal wobec betonu po latach |
| α₀ | `200000/E_cm-1` | 5,091  | 7.4.3 | stal wobec betonu zaraz po obciążeniu, mniej 1 |
| ε_cs | `(min(1; max(1,15-0,0015·h₀; 1,05-0,001·h₀; 0,825-0,00025·h₀; 0,7))·0,85·660·exp(-0,012·(f_ck+8))·1,55·0,875+2,5·(f_ck-10))/10^6` | 4,689e-4  | (3.8) do (3.12), (B.11) | skurcz końcowy |
| S | `A_s·d+A_s2·d₂` | 583100 mm³ | statyka | pręty razy odległość od góry |
| J | `A_s·d^2+A_s2·d₂^2` | 2,628e+8 mm⁴ | statyka | pręty razy kwadrat odległości |
| y₀ | `(b·h^2/2+α₀·S)/(b·h+α₀·(A_s+A_s2))` | 256,9 mm | 7.4.3 | środek przekroju bez rys zaraz po obciążeniu |
| M_cr | `f_ctm·(b·h^3/3+α₀·J-(b·h^2/2+α₀·S)·y₀)/(h-y₀)/10^6` | 41,02 kNm | 7.4.3(3) | MOMENT RYSUJĄCY |
| y_I | `(b·h^2/2+(α_e-1)·S)/(b·h+(α_e-1)·(A_s+A_s2))` | 273,3 mm | 7.4.3 | środek przekroju bez rys po latach |
| I_I | `b·h^3/3+(α_e-1)·J-(b·h^2/2+(α_e-1)·S)·y_I` | 4,283e+9 mm⁴ | 7.4.3 | przekrój bez rys |
| x_II | `(√((α_e·A_s+(α_e-1)·A_s2)^2+4·(b/2)·(α_e·A_s·d+(α_e-1)·A_s2·d₂))-(α_e·A_s+(α_e-1)·A_s2))/(2·(b/2))` | 199,5 mm | 7.4.3 | oś obojętna w rysie |
| I_II | `b·x_II^3/3+α_e·A_s·(d-x_II)^2+(α_e-1)·A_s2·(x_II-d₂)^2` | 2,629e+9 mm⁴ | 7.4.3 | przekrój w rysie |

## Rysa

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| σ_s | `α_e·M_qp·10^6·(d-x_II)/I_II` | 182 MPa | 7.3.4 | naprężenie w prętach |
| h_c,ef | `min(2,5·(h-d); (h-x_II)/3; h/2)` | 100,2 mm | 7.3.2(3) | pas betonu, który pręty wciągają do pracy |
| ρ | `A_s/(b·h_c,ef)` | 0,04181  | (7.10) | zbrojenie tego pasa |
| s_r,max | `jeśli((b-2·(c+φ_s)-φ₁)/(n₁-1)>5·(c+φ_s+φ₁/2); 1,3·(h-x_II); 3,4·(c+φ_s)+0,17·φ₁/ρ)` | 193,5 mm | (7.11), (7.14) | największy rozstaw rys |
| w_k | `jeśli(M_qp<=M_cr; 0; jeśli(h-d>h_c,ef; 1,3·(h-x_II)^2·σ_s/(d-x_II); s_r,max·max(σ_s-0,4·f_ctm·(1/ρ+200000/E_cm); 0,6·σ_s))/200000)` | 0,1425 mm | (7.8), (7.9) | SZEROKOŚĆ RYSY |

## Ugięcie

| Symbol | Wzór | W przykładzie | Skąd | Co to jest |
| --- | --- | ---: | --- | --- |
| u | `min(1; M_cr/M_qp)` | 0,4557  | 7.4.3 | moment rysujący przez moment w środku |
| z | `√(1-u)` | 0,7377  | M(ξ) = M·(1 − ξ²) | zarysowana część połowy belki |
| c_M | `z-z^2/2-z^3/3+z^4/4-0,5·u^2·ln(1+z)` | 0,3484  | całka z (7.18), (7.19) | udział rys w ugięciu od momentu |
| c_S | `z-z^2/2-0,5·u^2·(ln(1+z)/2-ln(u)/4+z/(2+2·z))` | 0,3945  | całka z (7.18), (7.19) | udział rys w ugięciu od skurczu |
| f_M | `L^2·α_e·M_qp·10^6·(5/48/I_I+(1/I_II-1/I_I)·c_M/4)/200000` | 12,41 mm | (7.18) | od obciążenia |
| f_S | `L^2·ε_cs·α_e·((S-(A_s+A_s2)·y_I)/I_I·(1/8-c_S/4)+(S-(A_s+A_s2)·x_II)/I_II·c_S/4)` | 4,139 mm | (7.21) | od skurczu |
| f | `max(abs(f_M+f_S); abs(0,7125·f_M+0,75·f_S))` | 16,55 mm | 7.4.3 | UGIĘCIE |

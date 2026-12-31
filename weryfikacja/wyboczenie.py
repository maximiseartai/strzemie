"""Siła krytyczna pręta z klocków policzona bez wzoru Eulera i bez współczynników μ.

    cd weryfikacja && uv run wyboczenie.py

Przekroje i ich charakterystyki są z `odniesienie/klocki.json`, czyli z shapely. Siłę, przy której sprężysty pręt o podanym podparciu traci
stateczność, daje najmniejsza wartość własna belki z elementów Hermite'a. Smukłość graniczna to ta, przy której naprężenie krytyczne równa się
R_H, znaleziona połowieniem. Poniżej niej naprężenie leży na odcinku między R_e i R_H.
"""

import json
import math
import random
from pathlib import Path

import numpy as np
from scipy.linalg import eigh

ZIARNO = 20261233
ELEMENTY = 40
# Zablokowane ruchy na początku i na końcu: przesunięcie i obrót.
PODPARCIA = {"dwa przeguby": ([0], [0]), "utwierdzenie i przegub": ([0, 1], [0]), "dwa utwierdzenia": ([0, 1], [0, 1]), "wspornik": ([0, 1], [])}


def najmniejsza(podparcie):
    """F·l²/(EI) przy utracie stateczności."""
    h, n = 1 / ELEMENTY, 2 * (ELEMENTY + 1)
    K, G = np.zeros((n, n)), np.zeros((n, n))
    k = np.array([[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]]) / h**3
    g = np.array([[36, 3 * h, -36, 3 * h], [3 * h, 4 * h * h, -3 * h, -h * h], [-36, -3 * h, 36, -3 * h], [3 * h, -h * h, -3 * h, 4 * h * h]]) / (30 * h)
    for e in range(ELEMENTY):
        s = slice(2 * e, 2 * e + 4)
        K[s, s] += k
        G[s, s] += g
    poczatek, koniec = PODPARCIA[podparcie]
    wolne = [i for i in range(n) if i not in poczatek and i - (n - 2) not in koniec]
    return float(eigh(K[np.ix_(wolne, wolne)], G[np.ix_(wolne, wolne)], eigvals_only=True, subset_by_index=[0, 0])[0])


def main():
    r = random.Random(ZIARNO)
    wzgledne = {p: najmniejsza(p) for p in PODPARCIA}
    przekroje = json.loads((Path(__file__).parent / "odniesienie" / "klocki.json").read_text())
    zadania = []
    for q in r.sample(przekroje, 120):
        E, RH = round(r.uniform(10, 210), 1), round(r.uniform(20, 220))
        Re = round(RH * r.uniform(1.02, 1.6))
        podparcie = [r.choice(list(PODPARCIA)) for _ in range(2)]
        # Długości wokół smukłości granicznej, żeby trafić w oba wzory.
        L = round(math.sqrt(q["I2"] / q["A"]) * math.pi * math.sqrt(E * 1e3 / RH) * r.uniform(0.3, 2.5) / 1000, 3)
        symetryczny = abs(q["Ixy"]) < 1e-9 * q["I1"]
        I = (q["Ix"], q["Iy"]) if symetryczny else (q["I1"], q["I2"])
        euler = min(wzgledne[p] * E * 1e3 * v / (L * 1e3) ** 2 for p, v in zip(podparcie, I)) / q["A"]
        # Smukłość zastępcza z samego naprężenia: przy λ = 1 naprężenie Eulera to π²E.
        lam = math.sqrt(math.pi**2 * E * 1e3 / euler)
        a, b = 0.0, 1e5
        for _ in range(200):
            s = (a + b) / 2
            a, b = (s, b) if s == 0 or math.pi**2 * E * 1e3 / s**2 > RH else (a, s)
        sigma = euler if lam >= a else Re + (RH - Re) * lam / a
        zadania.append({"id": q["id"], "klocki": q["klocki"], "L": L, "E": E, "RH": RH, "Re": Re, "mi": [math.pi / math.sqrt(wzgledne[p]) for p in podparcie], "lambda": lam, "lambdaGr": a, "Fkr": sigma * q["A"] / 1e3})
    plik = Path(__file__).parent / "odniesienie" / "wyboczenie.json"
    plik.write_text(json.dumps(zadania, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(zadania)} prętów, ze wzoru Eulera {sum(z['lambda'] >= z['lambdaGr'] for z in zadania)}, μ {[round(math.pi / math.sqrt(v), 5) for v in wzgledne.values()]}, {plik.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()

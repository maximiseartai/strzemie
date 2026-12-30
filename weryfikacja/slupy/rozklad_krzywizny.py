"""Współczynnik c z nominalnej krzywizny, 5.8.8.2(4), sprawdzony na słupie zarysowanym. Silnika ten plik nie używa.

    cd weryfikacja/slupy && uv run rozklad_krzywizny.py     # kilka sekund, wypisuje tabelę do README.md

Punkt odniesienia to metoda ogólna 5.8.6: beton (3.14) z f_cd i E_cd, stal sprężysto-plastyczna, bez pełzania, imperfekcja jako łuk, a ugięcie
i momenty liczone na przemian, aż się zgodzą. Szukamy największego momentu na końcu, który słup jeszcze zniesie, i porównujemy go z tym, co daje
nominalna krzywizna przy różnych c. Stosunek większy od 1 znaczy, że metoda uproszczona obiecuje za dużo.
"""

from __future__ import annotations

import itertools

import numpy as np

FCK, FCD, FYD, ES = 30, 30 / 1.4, 500 / 1.15, 2e5
B, A_PRETA, AS_STRONY = 300, 46, 943
EPS_C1 = 0.7 * (FCK + 8) ** 0.31 / 1e3
K_BETONU = 1.05 * 22_000 * ((FCK + 8) / 10) ** 0.3 / 1.2 * EPS_C1 / FCD

REGULY = {
    'zawsze 10': lambda staly: 10,
    'max(8; 10 - 2,5 s)': lambda staly: max(8, 10 - 2.5 * staly),
    'zawsze 8': lambda staly: 8,
}


def moment_krzywizna(h: float, N: float) -> tuple[np.ndarray, np.ndarray]:
    """Krzywa M(κ) przy stałej sile, do największego momentu."""
    y = (np.arange(60) + 0.5) / 60 * h - h / 2
    prety = np.array([-(h / 2 - A_PRETA), h / 2 - A_PRETA])
    krzywizny = np.linspace(0, 6e-5 * 300 / h, 160)
    momenty = []
    for k in krzywizny:
        od, do = -0.01, 0.01
        for _ in range(40):
            srodek = (od + do) / 2
            eps = srodek + k * y
            t = np.clip(eps / EPS_C1, 0, None)
            beton = np.where((eps > 0) & (eps <= 3.5e-3), FCD * (K_BETONU * t - t**2) / (1 + (K_BETONU - 2) * t), 0) * B * h / 60
            stal = np.clip(ES * (srodek + k * prety), -FYD, FYD) * AS_STRONY
            od, do = (srodek, do) if beton.sum() + stal.sum() < N else (od, srodek)
        momenty.append(float((beton * y).sum() + (stal * prety).sum()))
    koniec = int(np.argmax(momenty)) + 1
    return np.maximum.accumulate(momenty[:koniec]), krzywizny[:koniec]


def najwiekszy(stoi, granica: float) -> float:
    od, do = 0.0, granica
    for _ in range(26):
        srodek = (od + do) / 2
        od, do = (srodek, do) if stoi(srodek) else (od, srodek)
    return od


def slup(h: float, l: float, r: float, n: float) -> tuple[float, list[float]]:
    """Największy moment na końcu z metody ogólnej i z każdej reguły, Nmm. `r` = moment na drugim końcu względem pierwszego."""
    N = n * B * h * FCD
    M, kappa = moment_krzywizna(h, N)
    MRd = M[-1]
    x = np.linspace(0, l, 81)
    ei = min(1, max(2 / 3, 2 / (l / 1e3) ** 0.5)) / 200 * l / 2
    druga_pochodna = (np.diag(-2 * np.ones(79)) + np.diag(np.ones(78), 1) + np.diag(np.ones(78), -1)) / (x[1] ** 2)
    odwrotna = np.linalg.inv(druga_pochodna)

    def ogolna(M0: float) -> bool:
        v = np.zeros(81)
        for _ in range(400):
            m = M0 * (1 - (1 - r) * x / l) + N * (ei * np.sin(np.pi * x / l) + v)
            if m.max() > MRd:
                return False
            nowe = np.zeros(81)
            nowe[1:-1] = odwrotna @ (-np.interp(np.abs(m[1:-1]), M, kappa) * np.sign(m[1:-1]))
            zmiana, v = np.abs(nowe - v).max(), nowe
            if zmiana < 1e-4:
                return True
        return False

    omega = 2 * AS_STRONY * FYD / (B * h * FCD)
    krzywizna = min(1, (1 + omega - n) / (1 + omega - 0.4)) * FYD / ES / (0.45 * (h - A_PRETA))

    def nominalna(c):
        def stoi(M0: float) -> bool:
            M02, M01 = M0 + N * ei, r * M0 + N * ei
            M2 = N * krzywizna * l**2 / c(max(0, r) * M0 / M02)
            return max(M02, max(0.6 * M02 + 0.4 * M01, 0.4 * M02) + M2, M01 + 0.5 * M2) <= MRd
        return stoi

    return najwiekszy(ogolna, MRd), [najwiekszy(nominalna(c), MRd) for c in REGULY.values()]


if __name__ == '__main__':
    print('| M₀₁/M₀₂ | słupów | ' + ' | '.join(REGULY) + ' |')
    print('|---:|---:|' + '---:|' * len(REGULY))
    for r in (0, 0.3, 0.6, 0.8, 1):
        stosunki = [[] for _ in REGULY]
        for h, l, n in itertools.product((300, 400), (4000, 5000, 6000, 7000), (0.2, 0.35, 0.5, 0.65)):
            ogolna, uproszczone = slup(h, l, r, n)
            # Słup, który wyczerpuje się od samej siły, nie mówi nic o rozkładzie momentu.
            if ogolna < 15e6:
                continue
            for lista, M in zip(stosunki, uproszczone):
                lista.append(M / ogolna)
        liczba = lambda v: f'{v:.2f}'.replace('.', ',')
        print(f"| {str(r).replace('.', ',')} | {len(stosunki[0])} | " + ' | '.join(f'{liczba(np.mean(s))}, najwyżej {liczba(max(s))}' for s in stosunki) + ' |')

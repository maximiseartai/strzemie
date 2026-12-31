import itertools
import json
import math
from pathlib import Path

import numpy as np

from klimat import grunt, uklady_wiatru, znak

STREFY_Z_MAPY = {"Wrocław": (1, 1, 122), "Poznań": (2, 1, 94), "Kielce": (3, 1, 261), "Suwałki": (4, 1, 186), "Słupsk": (3, 2, 65), "Nowy Sącz": (3, 3, 295)}
SLUP, RYGIEL = (0.3, 0.5), (0.3, 0.7)
CIEZAR_ZELBETU = 25.0
E = 33e6
NA_PRET = 160
GAMMA_G, GAMMA_G_INF, GAMMA_Q, KSI = 1.35, 1.0, 1.5, 0.85
PSI0 = {"snieg": 0.5, "wiatr": 0.6}

HALE = [
    {"nazwa": "PWr, przykład 3", "miasto": "Słupsk", "teren": "II", "cisnienie": "wzor", "d": 7.5, "kalenica": 3.75 * math.tan(math.radians(25)), "h": 10.0, "L": 30.0, "rozstaw": 6.0},
    {"nazwa": "hala niska", "miasto": "Wrocław", "teren": "III", "cisnienie": "tablica", "d": 18.0, "kalenica": 1.2, "h": 6.2, "L": 60.0, "rozstaw": 6.0},
    {"nazwa": "hala średnia", "miasto": "Poznań", "teren": "II", "cisnienie": "tablica", "d": 15.0, "kalenica": 2.0, "h": 8.0, "L": 45.0, "rozstaw": 5.0},
    {"nazwa": "dach stromy", "miasto": "Kielce", "teren": "II", "cisnienie": "tablica", "d": 12.0, "kalenica": 4.2, "h": 9.2, "L": 36.0, "rozstaw": 6.0},
    {"nazwa": "dużo śniegu", "miasto": "Suwałki", "teren": "IV", "cisnienie": "tablica", "d": 20.0, "kalenica": 1.5, "h": 7.5, "L": 72.0, "rozstaw": 6.0},
    {"nazwa": "podgórze", "miasto": "Nowy Sącz", "teren": "I", "cisnienie": "tablica", "d": 16.0, "kalenica": 3.0, "h": 8.0, "L": 40.0, "rozstaw": 5.0},
]


class Rama:
    def __init__(self, d: float, okap: float, kalenica: float, przerwy: list[float]):
        self.d, self.okap = d, okap
        naroza = [(0.0, 0.0), (0.0, okap), (d / 2, okap + kalenica), (d, okap), (d, 0.0)]
        self.punkty, self.czesci = [naroza[0]], []
        for nr, (p, q) in enumerate(zip(naroza, naroza[1:])):
            t = set(np.linspace(0, 1, NA_PRET + 1))
            if nr in (1, 2):
                t |= {(x - p[0]) / (q[0] - p[0]) for x in przerwy if min(p[0], q[0]) < x < max(p[0], q[0])}
            for s in sorted({round(float(v), 10) for v in t} - {0.0}):
                self.punkty.append((p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])))
                self.czesci.append(nr)
        n = len(self.punkty)
        K = np.zeros((3 * n, 3 * n))
        self.elementy = []
        for i, nr in enumerate(self.czesci):
            (x1, y1), (x2, y2) = self.punkty[i], self.punkty[i + 1]
            L = math.hypot(x2 - x1, y2 - y1)
            c, s = (x2 - x1) / L, (y2 - y1) / L
            b, h = SLUP if nr in (0, 3) else RYGIEL
            EA, EI = E * b * h, E * b * h**3 / 12
            k = np.array([
                [EA / L, 0, 0, -EA / L, 0, 0], [0, 12 * EI / L**3, 6 * EI / L**2, 0, -12 * EI / L**3, 6 * EI / L**2], [0, 6 * EI / L**2, 4 * EI / L, 0, -6 * EI / L**2, 2 * EI / L],
                [-EA / L, 0, 0, EA / L, 0, 0], [0, -12 * EI / L**3, -6 * EI / L**2, 0, 12 * EI / L**3, -6 * EI / L**2], [0, 6 * EI / L**2, 2 * EI / L, 0, -6 * EI / L**2, 4 * EI / L],
            ])
            T = np.kron(np.eye(2), np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]))
            self.elementy.append((L, c, s, k, T))
            u = slice(3 * i, 3 * i + 6)
            K[u, u] += T.T @ k @ T
        self.wolne = np.arange(3, 3 * n - 3)
        self.K = np.linalg.inv(K[np.ix_(self.wolne, self.wolne)])
        self.n = n

    def momenty_w_lewym_ryglu(self, obciazenie) -> np.ndarray:
        F = np.zeros(3 * self.n)
        sily = []
        for i, nr in enumerate(self.czesci):
            L, c, s, _, T = self.elementy[i]
            fx, fy = obciazenie(nr, (self.punkty[i][0] + self.punkty[i + 1][0]) / 2, c, s)
            p, q = fx * c + fy * s, -fx * s + fy * c
            f = np.array([p * L / 2, q * L / 2, q * L**2 / 12, p * L / 2, q * L / 2, -q * L**2 / 12])
            sily.append(f)
            F[3 * i:3 * i + 6] += T.T @ f
        u = np.zeros(3 * self.n)
        u[self.wolne] = self.K @ F[self.wolne]
        M = []
        for i, nr in enumerate(self.czesci):
            if nr == 1:
                _, _, _, k, T = self.elementy[i]
                koniec = k @ (T @ u[3 * i:3 * i + 6]) - sily[i]
                M += [-koniec[2]] if not M else []
                M.append(koniec[5])
        return np.array(M)


def policz(hala: dict) -> dict:
    snieg, wiatr, A = STREFY_Z_MAPY[hala["miasto"]]
    d, L, a = hala["d"], hala["L"], hala["rozstaw"]
    okap = hala["h"] - hala["kalenica"]
    spadek = math.degrees(math.atan(2 * hala["kalenica"] / d))
    pasmo = [L / 2 - a / 2, L / 2 + a / 2]
    qp, uklady = uklady_wiatru({
        "d": d, "L": L, "okap": okap, "spadek": spadek, "pasmo": pasmo,
        "dane": {"wysokoscNpm": A, "hala": {}, "wiatr": {"strefa": wiatr, "teren": hala["teren"], "cisnienie": hala["cisnienie"], "brakKorelacji": False}},
    })
    rama = Rama(d, okap, hala["kalenica"], sorted({v for *_, dach in uklady for x1, x2, _ in dach for v in (x1, x2)}))
    ciezar = rama.momenty_w_lewym_ryglu(lambda nr, x, c, s: (0.0, -CIEZAR_ZELBETU * math.prod(SLUP if nr in (0, 3) else RYGIEL)))
    mi = 0.8 if spadek <= 30 else 0.8 * (60 - spadek) / 30
    sk = grunt(snieg, A)
    na_polaci = lambda lewa, prawa: lambda nr, x, c, s: (0.0, -mi * sk * a * c * (lewa if nr == 1 else prawa)) if nr in (1, 2) else (0.0, 0.0)
    schematy = {("snieg", n): rama.momenty_w_lewym_ryglu(na_polaci(*u)) for n, u in {"śnieg równy": (1, 1), "śnieg, z lewej połowa": (0.5, 1), "śnieg, z prawej połowa": (1, 0.5)}.items()}

    def cisnienie(lewa: float, prawa: float, dach: list, cpi: float):
        def na_precie(nr: int, x: float, c: float, s: float) -> tuple[float, float]:
            wsp = lewa if nr == 0 else prawa if nr == 3 else next(v for x1, x2, v in dach if x1 <= x <= x2)
            q = (wsp - cpi) * qp * a
            return (q * s, -q * c)
        return na_precie

    for nazwa, lewa, prawa, dach in uklady:
        for cpi in (0.2, -0.3):
            schematy[("wiatr", f"{nazwa}, c_pi = {znak(cpi)}")] = rama.momenty_w_lewym_ryglu(cisnienie(lewa, prawa, dach, cpi))

    sniegi = [np.zeros_like(ciezar), *(M for (co, _), M in schematy.items() if co == "snieg")]
    wiatry = [np.zeros_like(ciezar), *(M for (co, _), M in schematy.items() if co == "wiatr")]
    reguly = [(GAMMA_G, None), (KSI * GAMMA_G, "snieg"), (KSI * GAMMA_G, "wiatr")]
    mnoznik = lambda co, wiodace: GAMMA_Q * (1 if co == wiodace else PSI0[co])
    kombinacje = [
        g * ciezar + mnoznik("snieg", wiodace) * s + mnoznik("wiatr", wiodace) * w
        for (stale, wiodace), s, w in itertools.product(reguly, sniegi, wiatry) for g in (stale, GAMMA_G_INF)
    ]
    zaokr = lambda M: [round(float(v), 6) for v in (M.min(), M.max())]
    return {
        **{k: hala[k] for k in ("nazwa", "miasto", "teren", "cisnienie", "L", "rozstaw")}, "rozpietosc": d, "okap": okap, "kalenica": hala["kalenica"], "sk": sk, "qp": qp,
        "ciezar": zaokr(ciezar), "schematy": [{"nazwa": n, "M": zaokr(M)} for (_, n), M in schematy.items()], "obwiednia": zaokr(np.array(kombinacje)),
    }


if __name__ == "__main__":
    wyniki = [policz(h) for h in HALE]
    Path(__file__).with_name("momenty.json").write_text(json.dumps(wyniki, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    for w in wyniki:
        print(f"{w['nazwa']}, {w['miasto']}: s_k {w['sk']:.2f}, q_p {w['qp']:.4f} kN/m², M w lewym ryglu od {w['obwiednia'][0]:.1f} do {w['obwiednia'][1]:.1f} kNm")

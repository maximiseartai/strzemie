"""Metoda przemieszczeń, ujęcie macierzowe, nośność graniczna i drgania policzone od zera, bez macierzy sztywności i bez łańcucha kinematycznego.

    cd weryfikacja && uv run metody.py

Siły wychodzą z równań równowagi prętów i węzłów z `przemieszczenia.py`, przemieszczenia węzłów z całek pracy wirtualnej, a współczynniki r
z odwróconej macierzy podatności. Nośność graniczna to programowanie liniowe scipy na tych samych równaniach równowagi, z momentem ograniczonym
w kilkuset przekrojach. Częstości liczy scipy z podatności i mas. Kąty i momenty są zgodne z zegarem, przesunięcia w prawo i w dół.
"""

import copy
import json
import math
import random
from pathlib import Path

import numpy as np
import scipy
from scipy.linalg import eig
from scipy.optimize import linprog

from przemieszczenia import PRZYCZYNY, Rama, losowa_rama, przyczyna, wybierz_wiezi

ZIARNO = 20261231
RUCHY = ("x", "y", "fi")


def cyfry(v):
    """Dziesięć cyfr wystarcza do porównania, a plik jest trzy razy mniejszy."""
    if isinstance(v, (list, tuple, np.ndarray)):
        return [cyfry(q) for q in v]
    return float(f"{v:.10g}")


def jednostkowa(wezel, ruch):
    """Siła 1 w prawo, w dół albo moment 1 zgodny z zegarem."""
    return {"x": {"rodzaj": "silaWezla", "P": 1, "pochylenie": 90}, "y": {"rodzaj": "silaWezla", "P": 1}, "fi": {"rodzaj": "momentWezla", "M": 1}}[ruch] | {"wezel": wezel}


def ciecia_z(obciazenia):
    c = {}
    for o in obciazenia:
        if o["rodzaj"] in ("sila", "moment", "liniowe"):
            c.setdefault(o["prety"][0], []).extend([o["x"]] if "x" in o else [o["x1"], o["x2"]])
    return c


class Rozwiazany:
    """Układ niewyznaczalny rozwiązany metodą sił, z przemieszczeniami węzłów z twierdzenia redukcyjnego."""

    def __init__(self, uklad, zdjete):
        self.uklad, self.n = uklad, len(zdjete)
        self.rama = Rama(uklad, zdjete)
        self.ciecia = ciecia_z(uklad["obciazenia"])
        self.zdjete = zdjete
        self.jedynki = [self.rama.stan(X={i: 1.0}) for i in range(self.n)]
        self.delta = np.array([[self.rama.praca(a, b, self.ciecia) for b in self.jedynki] for a in self.jedynki]).reshape(self.n, self.n)
        self.wirtualne = {}

    def stan(self, sily, wymuszone=()):
        """Siły od obciążeń `sily`, temperatury i osiadań `wymuszone`."""
        p = self.rama.stan(sily)
        wolne = np.array([self.rama.praca(j, p, self.ciecia, wymuszone) for j in self.jedynki])
        prawa = np.array([sum(o["ruch"].get(z["ruch"], 0) / 1000 for o in wymuszone if o["rodzaj"] == "osiadanie" and z["co"] == "podpora" and o["wezel"] == z["wezel"]) for z in self.zdjete])
        X = np.linalg.solve(self.delta, prawa - wolne) if self.n else np.zeros(0)
        return self.rama.stan(sily, X=dict(enumerate(X)))

    def przemieszczenie(self, stan, wezel, ruch, wymuszone=()):
        klucz = (wezel, ruch)
        if klucz not in self.wirtualne:
            self.wirtualne[klucz] = self.rama.stan([jednostkowa(wezel, ruch)])
        return self.rama.praca(self.wirtualne[klucz], stan, self.ciecia, wymuszone)

    def konce(self, stan):
        """M na końcach prętów, zgodnie z zegarem, i N na początku."""
        wynik = []
        for i, p in enumerate(self.rama.prety):
            f = stan["f"][3 * i : 3 * i + 3]
            F, M = self.rama._wypadkowa(p, stan["obciazenia"], p["L"] * (1 + 1e-12))
            koniec = -(f[2] + M - p["L"] * (p["os"][0] * f[1] - p["os"][1] * f[0]))
            N, _, _ = self.rama._przekroj(p, f, stan["obciazenia"], 0)
            wynik.append([-f[2], -koniec, N])
        return wynik


def obraca_sie(uklad, w):
    """Czy w węźle jest wspólny obrót: łapie go sztywno pręt."""
    return any((p["od"] == w and "koniecOd" not in p) or (p["do"] == w and "koniecDo" not in p) for p in uklad["prety"])


def zadanie_przemieszczen(r, nr, z_EA):
    """Belka albo rama bez EA (ujęcie klasyczne) lub z EA (macierzowe)."""
    while True:
        uklad = losowa_rama(r, nr)
        if uklad["prety"][0].get("praca") == "osiowa":
            continue
        for p in uklad["przekroje"]:
            if not z_EA:
                del p["EA"]
        # Pręt, który nie może się wydłużyć, a jest ogrzany, nie ma rozwiązania, więc zostaje sama różnica temperatur.
        for o in uklad["obciazenia"]:
            if o["rodzaj"] == "temperatura" and not z_EA:
                o["rownomierna"] = 0
        # Podpora nierozciągliwej belki nie może się odsunąć w poziomie od drugiej.
        if not z_EA:
            for o in uklad["obciazenia"]:
                if o["rodzaj"] == "osiadanie":
                    o["ruch"] = {k: v for k, v in o["ruch"].items() if k == "wokolZ"} or {"wokolZ": 0} if uklad["wezly"][0]["y"] == uklad["wezly"][-1]["y"] else {k: v for k, v in o["ruch"].items() if k == "wokolZ"}
            uklad["obciazenia"] = [o for o in uklad["obciazenia"] if o["rodzaj"] != "osiadanie" or any(o["ruch"].values())]
        zdjete = wybierz_wiezi(r, uklad)
        if zdjete is None or len(zdjete) > 6:
            continue
        s = Rozwiazany(uklad, zdjete)
        if not s.rama.wyznaczalny() or (s.n and np.linalg.cond(s.delta) > 1e6):
            continue
        wezly = [w["id"] for w in uklad["wezly"]]
        wspolrzedne = [(w, k) for w in wezly for k in RUCHY if k != "fi" or obraca_sie(uklad, w)]
        wynik = {}
        for co in PRZYCZYNY:
            obc = [o for o in uklad["obciazenia"] if przyczyna(o) == co]
            stan = s.stan([o for o in obc if co == "sily"], obc if co != "sily" else ())
            wynik[co] = {
                "q": cyfry([s.przemieszczenie(stan, w, k, obc) for w, k in wspolrzedne]), "konce": cyfry(s.konce(stan)),
            }
        if any(abs(v) > 0.4 for c in wynik.values() for v in c["q"]):
            continue
        # Podatność: przemieszczenie i od siły 1 w kierunku k. Kierunki, które trzyma podpora, mają same zera.
        F = np.array([[s.przemieszczenie(s.stan([jednostkowa(*b)]), *a) for b in wspolrzedne] for a in wspolrzedne]) if nr % 3 == 0 else None
        return {"uklad": uklad, "stopien": s.n, "wspolrzedne": [list(q) for q in wspolrzedne], "przyczyny": wynik, **({"podatnosc": cyfry(F)} if F is not None else {})}


# --- Nośność graniczna ---

PRZEKROJE = 240


def zadanie_graniczne(r, nr):
    while True:
        uklad = losowa_rama(r, nr)
        if uklad["prety"][0].get("praca") == "osiowa":
            continue
        uklad["obciazenia"] = [o for o in uklad["obciazenia"] if o["rodzaj"] in ("sila", "liniowe", "silaWezla")]
        for w in uklad["wezly"]:
            for k, v in w.get("podpora", {"wiezy": {}})["wiezy"].items():
                if isinstance(v, dict):
                    w["podpora"]["wiezy"][k] = "zablokowany"
        rama = Rama(uklad)
        if np.linalg.matrix_rank(rama.A) != rama.A.shape[0] or rama.brakuje() > 5:
            continue
        nosnosci = [[round(r.uniform(20, 90), 1), round(r.uniform(20, 90), 1)] for _ in uklad["prety"]]
        P = rama.stan(uklad["obciazenia"])
        # Rozwiązania równań równowagi bez obciążeń: tyle kierunków, ile wynosi stopień niewyznaczalności.
        _, s, V = np.linalg.svd(rama.A)
        jadro = V[int((s > 1e-9 * s[0]).sum()) :]
        wiersze, prawe = [], []
        ciecia = ciecia_z(uklad["obciazenia"])
        for i, p in enumerate(rama.prety):
            xs = sorted({*np.linspace(0, p["L"], PRZEKROJE + 1), *[min(max(x + e, 0), p["L"]) for x in ciecia.get(p["id"], []) for e in (-1e-9, 1e-9)]})
            for x in xs:
                M0 = rama._przekroj(p, P["f"][3 * i : 3 * i + 3], P["obciazenia"], x)[2]
                Mk = [rama._przekroj(p, k[3 * i : 3 * i + 3], [], x)[2] for k in jadro]
                wiersze += [[M0, *Mk], [-M0, *[-v for v in Mk]]]
                prawe += nosnosci[i]
        lp = linprog([-1] + [0] * len(jadro), A_ub=wiersze, b_ub=prawe, bounds=[(None, None)] * (1 + len(jadro)), method="highs")
        if not lp.success or lp.x[0] > 1e3:
            continue
        return {"uklad": uklad, "stopien": int(rama.brakuje()), "nosnosci": nosnosci, "mnoznik": cyfry(lp.x[0])}


# --- Drgania ---


def zadanie_drgan(r, nr):
    while True:
        baza = losowa_rama(r, nr)
        if baza["prety"][0].get("praca") == "osiowa":
            continue
        for p in baza["przekroje"]:
            del p["EA"]
        baza["obciazenia"] = []
        uklad = copy.deepcopy(baza)
        masy, zadane = [], []
        for i in range(r.choice([1, 2, 2, 3])):
            p = r.choice(baza["prety"])
            if any(m["punkt"]["pret"] == p["id"] for m in zadane):
                continue
            a, b = (next(w for w in baza["wezly"] if w["id"] == p[k]) for k in ("od", "do"))
            L = math.dist((a["x"], a["y"]), (b["x"], b["y"]))
            x, m = round(r.uniform(0.2, 0.8) * L, 3), round(r.uniform(50, 900))
            t = x / L
            uklad["wezly"].append({"id": f"m{i}", "x": a["x"] + t * (b["x"] - a["x"]), "y": a["y"] + t * (b["y"] - a["y"]), "z": 0})
            stary = next(q for q in uklad["prety"] if q["id"] == p["id"])
            nowy = {k: v for k, v in stary.items() if k != "koniecOd"} | {"id": f"{p['id']}b", "od": f"m{i}"}
            stary.pop("koniecDo", None)
            stary["do"] = f"m{i}"
            uklad["prety"].append(nowy)
            masy.append((f"m{i}", m / 1000))
            zadane.append({"punkt": {"pret": p["id"], "x": x}, "m": m})
        zdjete = wybierz_wiezi(r, uklad)
        if zdjete is None or len(zdjete) > 6:
            continue
        s = Rozwiazany(uklad, zdjete)
        if not s.rama.wyznaczalny() or (s.n and np.linalg.cond(s.delta) > 1e6):
            continue
        kierunki = [(w, k) for w, _ in masy for k in ("x", "y")]
        F = np.array([[s.przemieszczenie(s.stan([jednostkowa(*b)]), *a) for b in kierunki] for a in kierunki])
        if F.diagonal().max() < 1e-9 or F.diagonal().max() > 0.02:
            continue
        M = np.diag([m for _, m in masy for _ in range(2)])
        # Kierunki, w których masa nie może się ruszyć, dają zerowe wartości własne, czyli nieskończone częstości.
        w = np.sort(np.real(eig(F @ M)[0]))[::-1]
        omega = [float(1 / math.sqrt(v)) for v in w if v > 1e-7 * w[0]]
        if len(omega) > 1 and max(omega) > 300 * min(omega):
            continue
        # Siła 1 kN na pierwszej masie, w kierunku, w którym rusza się łatwiej, przy częstości między zerem a pierwszą.
        i = int(np.argmax(F.diagonal()[:2]))
        p = r.uniform(0.3, 0.75) * omega[0]
        A = np.linalg.solve(np.eye(len(F)) - p**2 * F @ M, F[:, i])
        return {"uklad": baza, "masy": zadane, "omega": cyfry(omega), "sila": {"kierunek": "xy"[i], "p": p}, "amplituda": cyfry(A[i])}


def main():
    r = random.Random(ZIARNO)
    dane = {"numpy": np.__version__, "scipy": scipy.__version__}
    for nazwa, zrob, ile in [("klasyczna", lambda nr: zadanie_przemieszczen(r, nr, False), 60), ("macierzowa", lambda nr: zadanie_przemieszczen(r, nr, True), 60), ("graniczna", lambda nr: zadanie_graniczne(r, nr), 60), ("drgania", lambda nr: zadanie_drgan(r, nr), 60)]:
        dane[nazwa] = [{"id": f"{nazwa[0].upper()}{nr:03d}", **zrob(nr)} for nr in range(1, ile + 1)]
        print(nazwa, len(dane[nazwa]))
    plik = Path(__file__).parent / "odniesienie" / "metody.json"
    plik.write_text(json.dumps(dane, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{plik.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()

"""Metoda sił i przemieszczenia z pracy wirtualnej policzone od zera, samą równowagą i całkowaniem liczbowym.

    cd weryfikacja && uv run przemieszczenia.py

Silnik liczy metodą przemieszczeń i mnoży wykresy wzorami na figury. Tutaj nie ma ani macierzy sztywności, ani figur: siły w układzie
podstawowym wychodzą z równań równowagi prętów i węzłów, a całki z kwadratury Gaussa. Osie prętów i znaki są wyprowadzone z opisu dokumentu.
"""

import json
import math
import random
from pathlib import Path

import numpy as np

ZIARNO = 20261230
ALFA = 1.2e-5
GAUSS_X, GAUSS_W = np.polynomial.legendre.leggauss(6)
PRZYCZYNY = ("sily", "temperatura", "osiadanie")


def przyczyna(o):
    return {"temperatura": "temperatura", "osiadanie": "osiadanie"}.get(o["rodzaj"], "sily")


def kierunek(o):
    """Siła w dół, odchylona o `pochylenie` stopni w prawo."""
    f = math.radians(o.get("pochylenie", 0))
    return np.array([math.sin(f), -math.cos(f)])


class Rama:
    """Układ podstawowy. Zdjęta więź jest niewiadomą, której wartość podajemy z zewnątrz."""

    def __init__(self, uklad, zdjete=()):
        self.uklad, self.zdjete = uklad, list(zdjete)
        self.wezly = {w["id"]: w for w in uklad["wezly"]}
        self.przekroje = {p["id"]: p for p in uklad["przekroje"]}
        self.prety = []
        for p in uklad["prety"]:
            a, b = (np.array([self.wezly[p[k]]["x"], self.wezly[p[k]]["y"]]) for k in ("od", "do"))
            L = float(np.linalg.norm(b - a))
            os = (b - a) / L
            gora = np.array([-1.0, 0.0]) if abs(os[0]) < 1e-5 else np.array([-os[1], os[0]]) * np.sign(os[0])
            # Moment dodatni rozciąga dół. Znak mówi, czy to moment przeciwny do zegara na lewej części pręta.
            znak = float(np.sign(os[0] * gora[1] - os[1] * gora[0]))
            self.prety.append({**p, "a": a, "L": L, "os": os, "gora": gora, "znak": znak, "c": self.przekroje[p["przekroj"]]})
        self.reakcje = [(w["id"], r) for w in uklad["wezly"] for r in ("x", "y", "wokolZ") if w.get("podpora", {"wiezy": {}})["wiezy"].get(r, "wolny") != "wolny"]
        self.A, self.pusty = self._rownania()

    def _obciazenia_preta(self, p, obciazenia):
        return [o for o in obciazenia if o.get("prety") == [p["id"]] and o["rodzaj"] != "temperatura"]

    def _wypadkowa(self, p, obciazenia, x):
        """Siła i moment względem przekroju x od obciążeń leżących na pręcie przed nim."""
        F, M = np.zeros(2), 0.0
        for o in self._obciazenia_preta(p, obciazenia):
            if o["rodzaj"] == "moment":
                if o["x"] < x:
                    M -= o["M"]
                continue
            d = kierunek(o)
            if o["rodzaj"] == "sila":
                if o["x"] >= x:
                    continue
                P, ramie = o["P"], o["x"] - x
                F += P * d
                M += ramie * (p["os"][0] * P * d[1] - p["os"][1] * P * d[0])
                continue
            x1, x2 = o["x1"], min(o["x2"], x)
            if x2 <= x1:
                continue
            q = lambda t: o["q1"] + (o["q2"] - o["q1"]) * (t - o["x1"]) / (o["x2"] - o["x1"])
            t = (x1 + x2) / 2 + (x2 - x1) / 2 * GAUSS_X
            w = (x2 - x1) / 2 * GAUSS_W * q(t)
            F += w.sum() * d
            M += float((w * (t - x)).sum()) * (p["os"][0] * d[1] - p["os"][1] * d[0])
        return F, M

    def _przekroj(self, p, q, obciazenia, x):
        """N, V, M w przekroju z sił na początku pręta q = (Fx, Fy, Mz)."""
        F, M = self._wypadkowa(p, obciazenia, x)
        S = q[:2] + F
        moment = q[2] + M - x * (p["os"][0] * q[1] - p["os"][1] * q[0])
        return -float(S @ p["os"]), float(S @ p["gora"]), -moment * p["znak"]

    def _rownania(self):
        n = 3 * len(self.prety) + len(self.reakcje)
        wiersze = []
        numer = {w: i for i, w in enumerate(self.wezly)}
        rownowaga = np.zeros((3 * len(self.wezly), n))
        for i, p in enumerate(self.prety):
            for k in range(3):
                rownowaga[3 * numer[p["od"]] + k, 3 * i + k] -= 1
                rownowaga[3 * numer[p["do"]] + k, 3 * i + k] += 1
            # Moment końca pręta: siły z początku przeniesione na koniec.
            rownowaga[3 * numer[p["do"]] + 2, 3 * i] += p["L"] * p["os"][1]
            rownowaga[3 * numer[p["do"]] + 2, 3 * i + 1] -= p["L"] * p["os"][0]
        for j, (w, r) in enumerate(self.reakcje):
            rownowaga[3 * numer[w] + ("x", "y", "wokolZ").index(r), 3 * len(self.prety) + j] += 1
        wiersze += list(rownowaga)
        # Węzeł, w którym nic nie trzyma obrotu, nie ma równania momentów: zostałoby 0 = 0.
        jalowe = {3 * numer[w] + 2 for w in self.wezly if self._jalowy(w)}
        self.opis = [("wezel", i) for i in range(len(wiersze))]
        for i, p in enumerate(self.prety):
            for koniec in ("od", "do"):
                for co in ("M", "N"):
                    warunek = self._warunek(p, koniec, co)
                    if warunek is None:
                        continue
                    w = np.zeros(n)
                    x = 0.0 if koniec == "od" else p["L"]
                    for k in range(3):
                        e = np.zeros(3)
                        e[k] = 1
                        N, _, M = self._przekroj(p, e, [], x)
                        w[3 * i + k] = M if co == "M" else N
                    wiersze.append(w)
                    self.opis.append(("koniec", i, x, co, warunek))
        for nr, z in enumerate(self.zdjete):
            if z["co"] == "podpora":
                w = np.zeros(n)
                w[3 * len(self.prety) + self.reakcje.index((z["wezel"], z["ruch"]))] = 1
                wiersze.append(w)
                self.opis.append(("reakcja", nr))
        zostaja = [i for i in range(len(wiersze)) if i not in jalowe]
        self.opis = [self.opis[i] for i in zostaja]
        return np.array([wiersze[i] for i in zostaja]), n

    def _jalowy(self, w):
        if any(q == w and r == "wokolZ" for q, r in self.reakcje):
            return False
        return all((p["od"] != w or self._warunek(p, "od", "M") == "zero") and (p["do"] != w or self._warunek(p, "do", "M") == "zero") for p in self.prety)

    def _warunek(self, p, koniec, co):
        """`zero` = przegub, liczba = numer zdjętej więzi, None = połączenie sztywne."""
        for nr, z in enumerate(self.zdjete):
            if z["co"] == "koniec" and z["pret"] == p["id"] and z["koniec"] == koniec and z["ruch"] == {"M": "obrot", "N": "wzdluz"}[co]:
                return nr
        if co == "M" and (p.get("praca") == "osiowa" or p.get("koniecOd" if koniec == "od" else "koniecDo", {}).get("obrot") == "wolny"):
            return "zero"
        return None

    def stoi(self):
        s = np.linalg.svd(self.A, compute_uv=False)
        return self.A.shape[0] >= self.pusty and s[self.pusty - 1] > 1e-3 * s[0] / 30

    def wyznaczalny(self):
        return self.stoi() and np.linalg.matrix_rank(self.A) == self.A.shape[0] == self.pusty

    def brakuje(self):
        """Stopień statycznej niewyznaczalności: niewiadome ponad liczbę niezależnych równań."""
        return self.pusty - np.linalg.matrix_rank(self.A)

    def stan(self, obciazenia=(), X=None):
        """Siły w układzie podstawowym od obciążeń i od nadliczbowych X."""
        X = X or {}
        numer = {w: i for i, w in enumerate(self.wezly)}
        b = np.zeros(3 * len(self.wezly))
        for o in obciazenia:
            if o["rodzaj"] == "silaWezla":
                b[3 * numer[o["wezel"]] : 3 * numer[o["wezel"]] + 2] -= o["P"] * kierunek(o)
            elif o["rodzaj"] == "momentWezla":
                b[3 * numer[o["wezel"]] + 2] += o["M"]
        for p in self.prety:
            F, M = self._wypadkowa(p, obciazenia, p["L"] * (1 + 1e-12))
            b[3 * numer[p["do"]] : 3 * numer[p["do"]] + 2] -= F
            b[3 * numer[p["do"]] + 2] -= M
        prawa = []
        for q in self.opis:
            if q[0] == "wezel":
                prawa.append(b[q[1]])
            elif q[0] == "reakcja":
                prawa.append(X.get(q[1], 0.0))
            else:
                _, i, x, co, warunek = q
                N, _, M = self._przekroj(self.prety[i], np.zeros(3), obciazenia, x if x == 0 else x * (1 + 1e-12))
                prawa.append((0.0 if warunek == "zero" else X.get(warunek, 0.0)) - (M if co == "M" else N))
        f, *_ = np.linalg.lstsq(self.A, np.array(prawa), rcond=None)
        return {"f": f, "obciazenia": list(obciazenia)}

    def praca(self, jedn, rzecz, ciecia, obciazenia=()):
        """Przemieszczenie: ∫M̄M/EI + ∫N̄N/EA + R̄R/k + temperatura − R̄Δ. `obciazenia` niosą temperaturę i osiadania."""
        suma = 0.0
        for i, p in enumerate(self.prety):
            EI, EA = p["c"].get("EI", math.inf), p["c"].get("EA", math.inf)
            punkty = sorted({0.0, p["L"], *ciecia.get(p["id"], [])})
            t = [o for o in obciazenia if o["rodzaj"] == "temperatura" and p["id"] in o["prety"]]
            # Cieplejsza góra wygina pręt do góry, czyli przeciwnie niż moment dodatni.
            krzywizna = -sum(ALFA * o["roznica"] / (p["c"]["h"] / 1000) for o in t)
            wydluzenie = sum(ALFA * o["rownomierna"] for o in t)
            for x1, x2 in zip(punkty, punkty[1:]):
                for g, w in zip(GAUSS_X, GAUSS_W):
                    x = (x1 + x2) / 2 + (x2 - x1) / 2 * g
                    Nj, _, Mj = self._przekroj(p, jedn["f"][3 * i : 3 * i + 3], jedn["obciazenia"], x)
                    N, _, M = self._przekroj(p, rzecz["f"][3 * i : 3 * i + 3], rzecz["obciazenia"], x)
                    suma += (x2 - x1) / 2 * w * (Mj * (M / EI + krzywizna) + Nj * (N / EA + wydluzenie))
        for j, (w, r) in enumerate(self.reakcje):
            nr = 3 * len(self.prety) + j
            v = self.wezly[w]["podpora"]["wiezy"][r]
            if isinstance(v, dict):
                suma += jedn["f"][nr] * rzecz["f"][nr] / v["sztywnosc"]
            zdjeta = any(z["co"] == "podpora" and (z["wezel"], z["ruch"]) == (w, r) for z in self.zdjete)
            if not zdjeta:
                suma -= jedn["f"][nr] * sum(o["ruch"].get(r, 0) / 1000 for o in obciazenia if o["rodzaj"] == "osiadanie" and o["wezel"] == w)
        return suma


# --- Losowanie ---

Z, W = "zablokowany", "wolny"


def podpora(r, rodzaj, sprezyna):
    wiezy = dict.fromkeys(("x", "y", "z", "wokolX", "wokolY", "wokolZ"), W)
    for k in {"u": ("x", "y", "wokolZ"), "n": ("x", "y"), "p": ("y",), "s": ("x",)}[rodzaj]:
        wiezy[k] = Z
    if sprezyna and rodzaj in "np":
        wiezy["y"] = {"sztywnosc": round(10 ** r.uniform(3, 4.5))}
    return {"wiezy": wiezy}


def losowa_rama(r, nr):
    """Otwarta albo zamknięta rama z 3 do 6 prętów, belka albo kratownica, z dwoma typami prętów."""
    rodzaj = r.choice(["rama", "rama", "belka", "kratownica"])
    cm = lambda v: round(v, 2)
    osiowa = {"praca": "osiowa"} if rodzaj == "kratownica" else {}
    if rodzaj == "belka":
        n = r.choice([2, 3, 4])
        x = [0.0]
        for _ in range(n):
            x.append(cm(x[-1] + r.uniform(2.5, 7)))
        wezly = [{"id": "ABCDE"[i], "x": v, "y": 0, "z": 0} for i, v in enumerate(x)]
        pary = [(i, i + 1) for i in range(n)]
        wezly[0]["podpora"] = podpora(r, r.choice("un"), False)
        for i in range(1, n + 1):
            if i < n or r.random() < 0.7:
                wezly[i]["podpora"] = podpora(r, "p" if i < n else r.choice("ppu"), r.random() < 0.2)
    elif rodzaj == "rama":
        przesla = r.choice([1, 1, 2])
        h, xs = cm(r.uniform(3, 6)), [0.0]
        for _ in range(przesla):
            xs.append(cm(xs[-1] + r.uniform(3, 8)))
        wezly, pary = [], []
        for i, v in enumerate(xs):
            dol = {"id": f"{'ABC'[i]}0", "x": cm(v + r.choice([0, 0, r.uniform(-1.5, 1.5)])), "y": 0, "z": 0}
            dol["podpora"] = podpora(r, r.choice("uunnp") if i else r.choice("un"), r.random() < 0.15)
            wezly += [dol, {"id": f"{'ABC'[i]}1", "x": v, "y": cm(h + (r.uniform(0, 1.5) if i % 2 else 0)), "z": 0}]
            pary.append((2 * i, 2 * i + 1) if r.random() < 0.6 else (2 * i + 1, 2 * i))
            if i:
                pary.append((2 * i - 1, 2 * i + 1) if r.random() < 0.7 else (2 * i + 1, 2 * i - 1))
        if r.random() < 0.4:
            wezly.append({"id": "W", "x": cm(xs[-1] + r.uniform(1, 2.5)), "y": wezly[-1]["y"], "z": 0})
            pary.append((len(wezly) - 2, len(wezly) - 1))
    else:
        n, h = r.choice([2, 3, 4]), cm(r.uniform(2, 4))
        a = cm(r.uniform(2, 4))
        wezly = [{"id": f"d{i}", "x": cm(i * a), "y": 0, "z": 0} for i in range(n + 1)] + [{"id": f"g{i}", "x": cm(i * a), "y": cm(h + 0.3 * i), "z": 0} for i in range(n + 1)]
        g = n + 1
        pary = [(i, i + 1) for i in range(n)] + [(g + i, g + i + 1) for i in range(n)] + [(i, g + i) for i in range(n + 1)] + [(i, g + i + 1) for i in range(n)]
        if r.random() < 0.6:
            k = r.randrange(n)
            pary.append((g + k, k + 1))
        wezly[0]["podpora"], wezly[n]["podpora"] = podpora(r, "n", False), podpora(r, "p", False)
        if n > 2 and r.random() < 0.5:
            wezly[1]["podpora"] = podpora(r, "p", False)
    EI = round(10 ** r.uniform(3.7, 4.7))
    EA = round(EI * r.uniform(60, 400))
    przekroje = [{"id": "1", "rodzaj": "sztywnosc", "EI": EI, "EA": EA, "h": 240}, {"id": "2", "rodzaj": "sztywnosc", "EI": round(EI * r.uniform(1.2, 3)), "EA": round(EA * r.uniform(1.1, 2)), "h": 300}]
    prety = []
    for i, (a, b) in enumerate(pary):
        p = {"id": str(i + 1), "od": wezly[a]["id"], "do": wezly[b]["id"], "przekroj": r.choice("12"), **osiowa}
        if not osiowa and r.random() < 0.12:
            p[r.choice(["koniecOd", "koniecDo"])] = {"obrot": W}
        prety.append(p)
    dlugosc = lambda p: math.dist(*[(w["x"], w["y"]) for k in ("od", "do") for w in wezly if w["id"] == p[k]])
    obciazenia = []
    dodaj = lambda o: obciazenia.append({"id": f"o{len(obciazenia) + 1}", "przypadek": przyczyna(o), **o})
    v = lambda a, b: round(r.uniform(a, b), 3)
    for _ in range(r.choice([2, 3])):
        p = r.choice(prety)
        L = dlugosc(p)
        co = r.choice(["silaWezla"] if osiowa else ["sila", "liniowe", "moment", "silaWezla"])
        if co == "sila":
            dodaj({"rodzaj": co, "prety": [p["id"]], "x": round(r.uniform(0.1, 0.9) * L, 3), "P": v(5, 40), "pochylenie": r.choice([0, 0, 90, -90, 30])})
        elif co == "liniowe":
            x1 = r.choice([0, round(0.2 * L, 3)])
            dodaj({"rodzaj": co, "prety": [p["id"]], "x1": x1, "x2": round(r.choice([0.99, 0.6]) * L, 3), "q1": v(0, 12), "q2": v(2, 12), "pochylenie": r.choice([0, 0, 90])})
        elif co == "moment":
            dodaj({"rodzaj": co, "prety": [p["id"]], "x": round(r.uniform(0.2, 0.8) * L, 3), "M": v(-20, 20)})
        else:
            dodaj({"rodzaj": co, "wezel": r.choice(wezly)["id"], "P": v(5, 40), "pochylenie": r.choice([0, 90, -90])})
    dodaj({"rodzaj": "temperatura", "prety": [p["id"] for p in prety if r.random() < 0.6] or [prety[0]["id"]], "roznica": v(-30, 30), "rownomierna": v(-20, 25)})
    podparte = [w for w in wezly if "podpora" in w]
    for w in r.sample(podparte, k=min(2, len(podparte))):
        sztywne = [k for k in ("x", "y", "wokolZ") if w["podpora"]["wiezy"][k] == Z]
        if sztywne:
            dodaj({"rodzaj": "osiadanie", "wezel": w["id"], "ruch": {k: v(-12, 12) if k != "wokolZ" else v(-4, 4) for k in r.sample(sztywne, k=r.randint(1, len(sztywne)))}})
    return {
        "rodzaj": "uklad", "wersja": 1, "nazwa": f"M{nr:03d}", "ruchy": ["x", "y", "wokolZ"], "wezly": wezly, "materialy": [], "przekroje": przekroje, "prety": prety,
        "przypadki": [{"id": p, "nazwa": p, "dzialanie": "G"} for p in PRZYCZYNY], "obciazenia": obciazenia, "zapis": {"EI": EI},
    }


def wybierz_wiezi(r, uklad):
    """Losowe więzi zdejmowane po jednej, dopóki układ stoi, aż zostanie statycznie wyznaczalny."""
    rama = Rama(uklad)
    n = rama.brakuje()
    if not np.linalg.matrix_rank(rama.A) == rama.A.shape[0]:
        return None
    stopnie = {w["id"]: sum(w["id"] in (p["od"], p["do"]) for p in uklad["prety"]) for w in uklad["wezly"]}
    pula = [{"co": "podpora", "wezel": w, "ruch": k} for w, k in rama.reakcje]
    for p in uklad["prety"]:
        for koniec in ("od", "do"):
            if p.get("praca") == "osiowa":
                if koniec == "do":
                    pula.append({"co": "koniec", "pret": p["id"], "koniec": koniec, "ruch": "wzdluz"})
            elif p.get("koniecOd" if koniec == "od" else "koniecDo") is None and stopnie[p[koniec]] > 1:
                pula.append({"co": "koniec", "pret": p["id"], "koniec": koniec, "ruch": "obrot"})
    r.shuffle(pula)
    zdjete = []
    for z in pula:
        if len(zdjete) == n:
            break
        proba = Rama(uklad, [*zdjete, z])
        if np.linalg.matrix_rank(proba.A) == proba.A.shape[0] and proba.brakuje() == n - len(zdjete) - 1:
            zdjete.append(z)
    return zdjete if len(zdjete) == n else None


def policz(uklad, zdjete, punkt):
    """δ, wyrazy wolne, X i przemieszczenia punktu osobno dla każdej przyczyny."""
    rama = Rama(uklad, zdjete)
    if not rama.wyznaczalny():
        return None
    ciecia = {}
    for o in uklad["obciazenia"]:
        if o["rodzaj"] in ("sila", "moment", "liniowe"):
            ciecia.setdefault(o["prety"][0], []).extend([o["x"]] if "x" in o else [o["x1"], o["x2"]])
    ciecia.setdefault(punkt["pret"], []).append(punkt["x"])
    n = len(zdjete)
    jedynki = [rama.stan(X={i: 1.0}) for i in range(n)]
    delta = np.array([[rama.praca(a, b, ciecia) for b in jedynki] for a in jedynki]).reshape(n, n)
    L = next(p["L"] for p in rama.prety if p["id"] == punkt["pret"])
    # Siła 1 w prawo, w dół i moment 1 zgodny z zegarem w wybranym miejscu pręta.
    wirtualne = {
        "poziomo": {"rodzaj": "sila", "P": 1, "pochylenie": 90}, "pionowo": {"rodzaj": "sila", "P": 1}, "obrot": {"rodzaj": "moment", "M": 1},
    }
    kratownica = uklad["prety"][0].get("praca") == "osiowa"
    if kratownica:
        wirtualne = {k: {"rodzaj": "silaWezla", "wezel": punkt["wezel"], **{q: v for q, v in o.items() if q != "rodzaj"}} for k, o in wirtualne.items() if k != "obrot"}
    else:
        wirtualne = {k: {**o, "prety": [punkt["pret"]], "x": punkt["x"]} for k, o in wirtualne.items()}
    assert 0 < punkt["x"] < L
    stany = {k: rama.stan([o]) for k, o in wirtualne.items()}
    wynik = {"delta": delta.tolist(), "przyczyny": {}}
    for co in PRZYCZYNY:
        obciazenia = [o for o in uklad["obciazenia"] if przyczyna(o) == co]
        p = rama.stan([o for o in obciazenia if co == "sily"])
        wolne = np.array([rama.praca(j, p, ciecia, obciazenia) for j in jedynki])
        prawa = np.array([
            sum(o["ruch"].get(z["ruch"], 0) / 1000 for o in obciazenia if o["rodzaj"] == "osiadanie" and z["co"] == "podpora" and o["wezel"] == z["wezel"]) for z in zdjete
        ])
        X = np.linalg.solve(delta, prawa - wolne) if n else np.zeros(0)
        koncowy = rama.stan([o for o in obciazenia if co == "sily"], X=dict(enumerate(X)))
        wynik["przyczyny"][co] = {
            "wolne": wolne.tolist(), "prawa": prawa.tolist(), "X": X.tolist(),
            "punkt": {k: rama.praca(s, koncowy, ciecia, obciazenia) for k, s in stany.items()},
        }
    return wynik


def main():
    r = random.Random(ZIARNO)
    zadania = []
    nr = 0
    while len(zadania) < 160:
        nr += 1
        uklad = losowa_rama(r, nr)
        zdjete = wybierz_wiezi(r, uklad)
        if zdjete is None or len(zdjete) > 5:
            continue
        p = r.choice(uklad["prety"])
        rama = Rama(uklad)
        L = next(q["L"] for q in rama.prety if q["id"] == p["id"])
        punkt = {"pret": p["id"], "x": round(r.uniform(0.15, 0.85) * L, 3)}
        if p.get("praca") == "osiowa":
            punkt["wezel"] = r.choice(uklad["wezly"])["id"]
        wynik = policz(uklad, zdjete, punkt)
        # Układ, który prawie się rusza, porównuje zaokrąglenia, a nie wzory.
        if wynik is None or any(abs(v) > 0.5 for c in wynik["przyczyny"].values() for v in c["punkt"].values()):
            continue
        zadania.append({"id": uklad["nazwa"], "stopien": len(zdjete), "uklad": uklad, "zdjete": zdjete, "punkt": punkt, **wynik})
    plik = Path(__file__).parent / "odniesienie" / "przemieszczenia.json"
    plik.write_text(json.dumps({"numpy": np.__version__, "zadania": zadania}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(zadania)} układów z {nr} wylosowanych, stopnie {sorted({z['stopien'] for z in zadania})}, {plik.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()

"""Losowe tarcze i płyty policzone od zera: siatka z gmsh, elementy ze scikit-fem, układ równań w scipy.

Tarcza: trójkąty P2 na gęstej siatce, podpora słupem jako mnożnik Lagrange'a. Płyta: element Argyrisa (wielomian piątego stopnia o ciągłych
pochodnych) i teoria Kirchhoffa, podpory jako sztywne sprężyny. Silnik ma inną siatkę, inne elementy i inne podpory,
więc wspólny jest tylko opis zadania.

uv run powierzchnie.py              wszystkie, zapis do odniesienie.json
uv run powierzchnie.py T07 P12      tylko wskazane, na ekran
"""
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import gmsh
import numpy as np
from scipy.optimize import nnls
from scipy.sparse import bmat, csc_matrix
from scipy.sparse.linalg import splu
from skfem import (Basis, BilinearForm, ElementTriArgyris, ElementTriP2, ElementTriP4, ElementVector, FacetBasis, LinearForm, MeshTri)
from skfem.helpers import dd, ddot, eye, grad, trace

ZIARNO = 20261230
ILE = 40
# Do sprawdzenia samego wzorca, na przykład: GESTOSC=2 uv run powierzchnie.py P15
GESTOSC = float(os.environ.get("GESTOSC", 1))
# Sztywność podpartej krawędzi płyty w jednostkach D/L³. We wklęsłym narożu reakcja rośnie do nieskończoności, więc podpora 1e7 zachowuje się tam
# jak miękka i zawyża ugięcie całej płyty o 17%, a zagęszczanie siatki tego nie ujawnia. Przy 1e14 wynik już od niej nie zależy.
SPREZYNA = float(os.environ.get("SPREZYNA", 1e14))
# Tablica 3.1 podaje E_cm zaokrąglone do 1 GPa. Tu wartość ze wzoru, który pod nią stoi.
E_CM = {k: 22000 * ((int(k[1:3]) + 8) / 10) ** 0.3 for k in ("C20/25", "C25/30", "C30/37", "C40/50")}


# --- Losowanie ---------------------------------------------------------------------------------------------------------------------

def naroza(punkty, od=0):
    return [{"id": f"n{od + i}", "x": round(float(x), 3), "y": round(float(y), 3)} for i, (x, y) in enumerate(punkty)]


def obrys_losowy(r, w, h, proste):
    rodzaj = r.choice(["prostokat", "prostokat", "ell", "te" if proste else "czworokat"])
    if rodzaj == "prostokat":
        return [(0, 0), (w, 0), (w, h), (0, h)]
    if rodzaj == "czworokat":
        return [(0, 0), (w, 0), (w * r.uniform(0.8, 1.1), h * r.uniform(0.7, 1.1)), (w * r.uniform(-0.1, 0.2), h)]
    if rodzaj == "ell":
        a, b = w * r.uniform(0.45, 0.7), h * r.uniform(0.45, 0.65)
        return [(0, 0), (w, 0), (w, b), (a, b), (a, h), (0, h)]
    a, b, c = w * r.uniform(0.2, 0.35), w * r.uniform(0.65, 0.8), h * r.uniform(0.4, 0.6)
    return [(0, 0), (w, 0), (w, c), (b, c), (b, h), (a, h), (a, c), (0, c)]


def otwory_losowe(r, obrys, ile, kola):
    wynik, nr = [], 100
    for i in range(ile):
        for _ in range(60):
            a, b = r.uniform(0.5, 1.5), r.uniform(0.5, 1.2)
            xs, ys = [p[0] for p in obrys], [p[1] for p in obrys]
            x, y = r.uniform(min(xs), max(xs)), r.uniform(min(ys), max(ys))
            kolo = kola and r.random() < 0.4
            ramka = [(x, y), (x + a, y), (x + a, y + b), (x, y + b)] if not kolo else [(x + a / 2 * math.cos(t), y + a / 2 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
            d = min(odl(p, q, s) for p in ramka for q, s in boki(obrys))
            blisko = any(math.hypot(x - o[0], y - o[1]) < 2.2 for o in [(v["x"], v["y"]) if v["ksztalt"] == "kolo" else (v["naroza"][0]["x"], v["naroza"][0]["y"]) for v in wynik])
            # Narożnik obrysu może też wejść w otwór.
            wSrodku = any(x - 0.4 < px < x + a + 0.4 and y - 0.4 < py < y + b + 0.4 for px, py in obrys)
            if all(wewnatrz(obrys, p) for p in ramka) and d > 0.4 and not blisko and not wSrodku:
                wynik.append({"id": f"O{i}", "ksztalt": "kolo", "x": round(x, 3), "y": round(y, 3), "r": round(a / 2, 3)} if kolo else {"id": f"O{i}", "ksztalt": "wielokat", "naroza": naroza(ramka, nr)})
                nr += 100
                break
    return wynik


def boki(n):
    return [(n[i], n[(i + 1) % len(n)]) for i in range(len(n))]


def odl(p, a, b):
    d = (b[0] - a[0], b[1] - a[1])
    t = max(0, min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)))
    return math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1])


def wewnatrz(n, p):
    w = False
    for a, b in boki(n):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]):
            w = not w
    return w


def wspolne(r, praca, obrys, otwory, grubosc):
    beton = str(r.choice(list(E_CM)))
    return {
        "rodzaj": "powierzchnia", "wersja": 1, "nazwa": "Losowa", "praca": praca, "obrys": naroza(obrys), "otwory": otwory, "grubosc": grubosc,
        "materialy": {"beton": beton, "stal": "B500SP", "ciezar": 25, "poisson": round(float(r.uniform(0, 0.3)), 2)},
        "zbrojenie": {"otulina": 30, "srednica": 12},
        "przypadki": [{"id": "P", "nazwa": "Obciążenie", "dzialanie": "G", "ciezarWlasny": bool(r.random() < 0.4)}],
        "parametry": {"gammaC": 1.4, "gammaS": 1.15, "alfaCC": 1, "kombinacja": "6.10ab", "gammaGsup": 1.35, "gammaGinf": 1, "gammaQ": 1.5, "ksi": 0.85},
        "podpory": [], "obciazenia": [],
    }


def tarcza_losowa(r):
    w, h = r.uniform(3, 9), r.uniform(2, 4.5)
    obrys = obrys_losowy(r, w, h, False)
    p = wspolne(r, "tarcza", obrys, otwory_losowe(r, obrys, int(r.integers(0, 3)), True), int(r.choice([150, 200, 250, 300])))
    dol = p["obrys"][1]["x"]
    schemat = r.choice(["slupy", "slupy", "wspornik", "krawedz"])
    if schemat == "slupy":
        n = int(r.integers(2, 4))
        for i, s in enumerate(np.linspace(0.3, dol - 0.3, n)):
            sprezysta = r.random() < 0.25
            p["podpory"].append({"id": f"S{i}", "rodzaj": "slup", "krawedz": "n0", "s": round(float(s), 3), "szerokosc": int(r.choice([300, 400, 500])),
                                 "x": "zablokowany" if i == 0 else "wolny", "y": {"sztywnosc": round(float(r.uniform(2e5, 2e6)))} if sprezysta else "zablokowany"})
    elif schemat == "wspornik":
        p["podpory"].append({"id": "U", "rodzaj": "krawedz", "krawedz": p["obrys"][-1]["id"], "x": "zablokowany", "y": "zablokowany"})
    else:
        k = "zablokowany" if r.random() < 0.5 else {"sztywnosc": round(float(r.uniform(1e5, 1e6)))}
        p["podpory"].append({"id": "U", "rodzaj": "krawedz", "krawedz": "n0", "od": round(0.1 * dol, 3), "do": round(0.7 * dol, 3), "x": "zablokowany", "y": k})
    for i in range(int(r.integers(1, 4))):
        gorne = [n["id"] for j, n in enumerate(p["obrys"]) if 0 < j < len(p["obrys"]) - 1]
        k = str(r.choice(gorne))
        l = dlugosc(p, k)
        if r.random() < 0.5:
            sz = int(r.choice([200, 300, 500]))
            p["obciazenia"].append({"id": f"F{i}", "rodzaj": "sila", "przypadek": "P", "krawedz": k, "s": round(float(r.uniform(sz / 2000 + 0.05, l - sz / 2000 - 0.05)), 3), "P": round(float(r.uniform(50, 500))), "szerokosc": sz, "pochylenie": round(float(r.uniform(-60, 60)))})
        else:
            a, b = sorted(r.uniform(0, l, 2))
            if b - a < 0.4:
                a, b = 0, l
            p["obciazenia"].append({"id": f"F{i}", "rodzaj": "krawedziowe", "przypadek": "P", "krawedz": k, "od": round(float(a), 3), "do": round(float(b), 3) if b < l else l, "q": round(float(r.uniform(20, 150))), "q2": round(float(r.uniform(20, 150))), "pochylenie": round(float(r.uniform(-90, 90)))})
    return p


def plyta_losowa(r):
    w, h = r.uniform(3.5, 9), r.uniform(3.5, 8)
    obrys = obrys_losowy(r, w, h, True) if r.random() < 0.7 else [(0, 0), (w, 0), (w * r.uniform(0.85, 1.1), h), (w * r.uniform(-0.1, 0.15), h * r.uniform(0.8, 1))]
    otwory = otwory_losowe(r, obrys, int(r.integers(0, 2)), False)
    p = wspolne(r, "plyta", obrys, otwory, int(r.choice([120, 160, 200, 250])))
    n = len(p["obrys"])
    schemat = r.choice(["wokol", "wokol", "dwa", "slupy", "wspornik", "unosi"])
    wolny_srodek = lambda q, m: wewnatrz(obrys, q) and min(odl(q, a, b) for a, b in boki(obrys)) > m and all(min(odl(q, a, b) for a, b in boki([(v["x"], v["y"]) for v in o["naroza"]])) > m and not wewnatrz([(v["x"], v["y"]) for v in o["naroza"]], q) for o in otwory)

    def punkt(m):
        while True:
            q = (r.uniform(0, w), r.uniform(0, h))
            if wolny_srodek(q, m):
                return round(float(q[0]), 3), round(float(q[1]), 3)

    if schemat in ("wokol", "unosi"):
        for i in range(n):
            obrot = "zablokowany" if schemat == "wokol" and r.random() < 0.3 else "wolny"
            p["podpory"].append({"id": f"K{i}", "rodzaj": "krawedz", "krawedz": f"n{i}", "ugiecie": "zablokowany", "obrot": obrot, **({"tylkoDociska": True} if schemat == "unosi" else {})})
    elif schemat == "dwa":
        p["podpory"] = [{"id": "K0", "rodzaj": "krawedz", "krawedz": "n0", "ugiecie": "zablokowany", "obrot": "wolny"},
                        {"id": "K2", "rodzaj": "krawedz", "krawedz": "n2" if n == 4 else f"n{n - 2}", "ugiecie": "zablokowany" if r.random() < 0.6 else {"sztywnosc": round(float(r.uniform(5e3, 5e4)))}, "obrot": "wolny" if r.random() < 0.6 else "zablokowany"}]
    elif schemat == "wspornik":
        p["podpory"] = [{"id": "K0", "rodzaj": "krawedz", "krawedz": "n0", "ugiecie": "zablokowany", "obrot": "zablokowany"}]
    else:
        p["podpory"] = [{"id": "K0", "rodzaj": "krawedz", "krawedz": "n0", "ugiecie": "zablokowany", "obrot": "wolny"}]
        for i in range(int(r.integers(1, 3))):
            x, y = punkt(0.45)
            if y > h / 3 and all(math.hypot(x - v["x"], y - v["y"]) > 1.2 for v in p["podpory"][1:]):
                p["podpory"].append({"id": f"S{i}", "rodzaj": "slup", "x": x, "y": y, "a": 400, "b": 300, "ugiecie": "zablokowany"})
        if len(p["podpory"]) == 1:
            p["podpory"][0]["obrot"] = "zablokowany"
    p["obciazenia"].append({"id": "q", "rodzaj": "powierzchniowe", "przypadek": "P", "q": round(float(r.uniform(3, 12)), 1)})
    slupy = [v for v in p["podpory"] if v["rodzaj"] == "slup"]
    if r.random() < 0.5:
        for _ in range(100):
            x, y = punkt(0.4)
            if all(math.hypot(x - v["x"], y - v["y"]) > 1 for v in slupy):
                p["obciazenia"].append({"id": "F", "rodzaj": "sila", "przypadek": "P", "x": x, "y": y, "P": round(float(r.uniform(20, 120))), "slad": {"a": 400, "b": 300}})
                break
    return p


def dlugosc(p, k):
    a, b = koniec(p, k)
    return math.hypot(b[0] - a[0], b[1] - a[1])


def koniec(p, k):
    for n in [p["obrys"], *[o["naroza"] for o in p["otwory"] if o["ksztalt"] == "wielokat"]]:
        for i, v in enumerate(n):
            if v["id"] == k:
                w = n[(i + 1) % len(n)]
                return (v["x"], v["y"]), (w["x"], w["y"])
    raise KeyError(k)


# --- Siatka ------------------------------------------------------------------------------------------------------------------------

def zakres(p, v):
    l = dlugosc(p, v["krawedz"])
    if "s" in v:
        return v["s"] - v["szerokosc"] / 2000, v["s"] + v["szerokosc"] / 2000
    return v.get("od", 0), v.get("do", l)


def na_krawedzi(p, k, s):
    a, b = koniec(p, k)
    l = math.hypot(b[0] - a[0], b[1] - a[1])
    return a[0] + s / l * (b[0] - a[0]), a[1] + s / l * (b[1] - a[1])


def prostokat(v, a, b):
    return v["x"] - a / 2000, v["y"] - b / 2000, a / 1000, b / 1000


def wklesle(p):
    """Naroża, w których beton zajmuje więcej niż kąt półpełny. Obrys idzie w lewo, a otwory z prostokątów mają takie wszystkie cztery."""
    n = [(v["x"], v["y"]) for v in p["obrys"]]
    wynik = [b for a, b, c in zip(n[-1:] + n[:-1], n, n[1:] + n[:1]) if (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 0]
    return wynik + [(v["x"], v["y"]) for o in p["otwory"] if o["ksztalt"] == "wielokat" for v in o["naroza"]]


def siatka(p, zwykly, gesty, wNarozu=None):
    """Trójkąty z gmsh. Gęściej przy narożach, końcach podpór i obciążeń, a najgęściej w narożach wklęsłych. Pola nacisku są w siatce wycięte dokładnie."""
    gmsh.initialize(["-v", "0"], interruptible=False)
    gmsh.option.setNumber("General.Terminal", 0)
    try:
        occ = gmsh.model.occ
        zrodla = [(n["x"], n["y"]) for n in p["obrys"]] + [(n["x"], n["y"]) for o in p["otwory"] if o["ksztalt"] == "wielokat" for n in o["naroza"]]
        podzial = {}
        for v in [*p["podpory"], *p["obciazenia"]]:
            if "krawedz" in v:
                podzial.setdefault(v["krawedz"], set()).update(zakres(p, v))
                zrodla += [na_krawedzi(p, v["krawedz"], s) for s in zakres(p, v)]

        def petla(n):
            punkty = []
            for v in n:
                l = dlugosc(p, v["id"])
                ss = [0.0] + sorted(s for s in podzial.get(v["id"], ()) if 1e-6 < s < l - 1e-6)
                punkty += [na_krawedzi(p, v["id"], s) for i, s in enumerate(ss) if i == 0 or s - ss[i - 1] > 1e-6]
            t = [occ.addPoint(x, y, 0) for x, y in punkty]
            return occ.addCurveLoop([occ.addLine(t[i], t[(i + 1) % len(t)]) for i in range(len(t))])

        petle = [petla(p["obrys"])]
        for o in p["otwory"]:
            petle.append(petla(o["naroza"]) if o["ksztalt"] == "wielokat" else occ.addCurveLoop([occ.addCircle(o["x"], o["y"], 0, o["r"])]))
        pow_ = occ.addPlaneSurface(petle)
        wyciete = []
        for v in p["podpory"]:
            if v["rodzaj"] == "slup" and "x" in v and isinstance(v["x"], (int, float)):
                wyciete.append((2, occ.addRectangle(*prostokat(v, v["a"], v["b"])[:2], 0, *prostokat(v, v["a"], v["b"])[2:])))
        for v in p["obciazenia"]:
            if "slad" in v:
                x, y, a, b = prostokat(v, v["slad"]["a"], v["slad"]["b"])
                wyciete.append((2, occ.addRectangle(x, y, 0, a, b)))
        if wyciete:
            occ.fragment([(2, pow_)], wyciete)
        occ.synchronize()
        ostre = {(x, y) for x, y in wklesle(p)}
        Z = np.array(zrodla)
        G = np.array([wNarozu if wNarozu and tuple(z) in ostre else gesty for z in zrodla])
        kola = [o for o in p["otwory"] if o["ksztalt"] == "kolo"]

        def bok(dim, tag, x, y, z, lc):
            h = min(zwykly, float(np.min(G + 0.25 * np.hypot(Z[:, 0] - x, Z[:, 1] - y))))
            for o in kola:
                h = min(h, o["r"] / 14 + 0.25 * max(0, math.hypot(x - o["x"], y - o["y"]) - o["r"]))
            return h

        gmsh.model.mesh.setSizeCallback(bok)
        for o in ("MeshSizeFromPoints", "MeshSizeFromCurvature", "MeshSizeExtendFromBoundary"):
            gmsh.option.setNumber(f"Mesh.{o}", 0)
        gmsh.model.mesh.generate(2)
        tagi, xyz, _ = gmsh.model.mesh.getNodes()
        nr = {t: i for i, t in enumerate(tagi)}
        rodzaje, _, wezly = gmsh.model.mesh.getElements(2)
        t = np.array([nr[v] for v in wezly[list(rodzaje).index(2)]]).reshape(-1, 3)
        uzyte, t = np.unique(t, return_inverse=True)
        return MeshTri(xyz.reshape(-1, 3)[uzyte, :2].T.copy(), t.reshape(-1, 3).T.copy())
    finally:
        gmsh.finalize()


def boki_na(m, p, k, od, do, brzegowe=True):
    """Numery boków siatki na odcinku krawędzi."""
    f = m.boundary_facets() if brzegowe else np.arange(m.facets.shape[1])
    s = m.p[:, m.facets[:, f]].mean(axis=1)
    a, b = koniec(p, k)
    l = math.hypot(b[0] - a[0], b[1] - a[1])
    u = ((b[0] - a[0]) / l, (b[1] - a[1]) / l)
    wzdluz = (s[0] - a[0]) * u[0] + (s[1] - a[1]) * u[1]
    obok = np.abs((s[0] - a[0]) * u[1] - (s[1] - a[1]) * u[0])
    return f[(obok < 1e-6) & (wzdluz > od) & (wzdluz < do)]


def punkty_kontrolne(p, r, odstep, ile=6):
    """Miejsca, w których porównujemy: z dala od naroży, końców podpór i sił, bo tam oba rachunki idą do nieskończoności."""
    obrys = [(n["x"], n["y"]) for n in p["obrys"]]
    zle = list(obrys) + [(n["x"], n["y"]) for o in p["otwory"] if o["ksztalt"] == "wielokat" for n in o["naroza"]]
    for v in [*p["podpory"], *p["obciazenia"]]:
        if "krawedz" in v:
            zle += [na_krawedzi(p, v["krawedz"], s) for s in zakres(p, v)]
        elif "a" in v or "slad" in v:
            x, y, a, b = prostokat(v, v.get("a") or v["slad"]["a"], v.get("b") or v["slad"]["b"])
            zle += [(x, y), (x + a, y), (x + a, y + b), (x, y + b)]
    wynik = []
    while len(wynik) < ile:
        q = (r.uniform(min(x for x, _ in obrys), max(x for x, _ in obrys)), r.uniform(min(y for _, y in obrys), max(y for _, y in obrys)))
        w_otworze = any(math.hypot(q[0] - o["x"], q[1] - o["y"]) < o["r"] + 0.05 if o["ksztalt"] == "kolo" else wewnatrz([(n["x"], n["y"]) for n in o["naroza"]], q) or min(odl(q, a, b) for a, b in boki([(n["x"], n["y"]) for n in o["naroza"]])) < 0.05 for o in p["otwory"])
        if wewnatrz(obrys, q) and min(odl(q, a, b) for a, b in boki(obrys)) > 0.05 and not w_otworze and min(math.hypot(q[0] - x, q[1] - y) for x, y in zle) > odstep:
            wynik.append(q)
    return np.array(wynik).T


# --- Tarcza ------------------------------------------------------------------------------------------------------------------------

def licz_tarcze(p, r):
    wymiar = min(max(n["x"] for n in p["obrys"]), max(n["y"] for n in p["obrys"]))
    m = siatka(p, wymiar / 26 / GESTOSC, wymiar / 260 / GESTOSC)
    E, ni, t = 1000.0 * E_CM[p["materialy"]["beton"]], p["materialy"]["poisson"], p["grubosc"] / 1000
    el = ElementVector(ElementTriP2())
    ib = Basis(m, el)
    lam, mu = E * t * ni / (1 - ni ** 2), E * t / (2 * (1 + ni))

    @BilinearForm
    def sprez(u, v, w):
        e, f = (grad(u) + grad(u).transpose(1, 0, 2, 3)) / 2, (grad(v) + grad(v).transpose(1, 0, 2, 3)) / 2
        return lam * trace(e) * trace(f) + 2 * mu * ddot(e, f)

    K = sprez.assemble(ib).tolil()
    f = np.zeros(ib.N)
    if p["przypadki"][0]["ciezarWlasny"]:
        f -= LinearForm(lambda v, w: 25 * t * v.value[1]).assemble(ib)
    for o in p["obciazenia"]:
        od, do = zakres(p, o)
        a, _ = koniec(p, o["krawedz"])
        kat = math.radians(o.get("pochylenie", 0))
        q1, q2 = (o["P"] / (do - od),) * 2 if o["rodzaj"] == "sila" else (o["q"], o["q2"])
        fb = FacetBasis(m, el, facets=boki_na(m, p, o["krawedz"], od, do))
        f += LinearForm(lambda v, w: (q1 + (q2 - q1) * (np.hypot(w.x[0] - a[0], w.x[1] - a[1]) - od) / (do - od)) * (math.sin(kat) * v.value[0] - math.cos(kat) * v.value[1])).assemble(fb)
    wiezy, podatnosci, opis, zablokowane = [], [], [], {}
    K = K.tocsr()
    sprezyny = []
    for v in p["podpory"]:
        od, do = zakres(p, v)
        fb = FacetBasis(m, el, facets=boki_na(m, p, v["krawedz"], od, do))
        for k, kier in enumerate("xy"):
            if v[kier] == "wolny":
                continue
            c = LinearForm(lambda w, _: w.value[k]).assemble(fb)
            if v["rodzaj"] == "slup":
                wiezy.append(c / (do - od))
                podatnosci.append(0 if v[kier] == "zablokowany" else 1 / v[kier]["sztywnosc"])
                opis.append((v["id"], kier))
            elif v[kier] == "zablokowany":
                zablokowane[(v["id"], kier)] = ib.get_dofs(fb.find).all([f"u^{k + 1}"]) if hasattr(fb, "find") else ib.get_dofs(facets=boki_na(m, p, v["krawedz"], od, do)).all([f"u^{k + 1}"])
            else:
                s = v[kier]["sztywnosc"]
                S = BilinearForm(lambda u, w, _: s * u.value[k] * w.value[k]).assemble(fb)
                K = K + S
                sprezyny.append(((v["id"], kier), S))
    D = np.unique(np.concatenate([np.asarray(v) for v in zablokowane.values()])) if zablokowane else np.array([], dtype=int)
    I = np.setdiff1d(np.arange(ib.N), D)
    KII = K[I][:, I]
    if wiezy:
        C = csc_matrix(np.array(wiezy)[:, I])
        A = bmat([[KII, C.T], [C, -csc_matrix(np.diag(podatnosci))]], format="csc")
        x = splu(A).solve(np.concatenate([f[I], np.zeros(len(wiezy))]))
    else:
        x = splu(KII.tocsc()).solve(f[I])
    u = np.zeros(ib.N)
    u[I] = x[:len(I)]
    reakcje = {v["id"]: {"x": 0.0, "y": 0.0} for v in p["podpory"]}
    for (kto, kier), l in zip(opis, x[len(I):]):
        reakcje[kto][kier] = float(-l)
    reszta = K @ u - f
    for (kto, kier), d in zablokowane.items():
        reakcje[kto][kier] = float(reszta[d].sum())
    for (kto, kier), S in sprezyny:
        k = "xy".index(kier)
        reakcje[kto][kier] = float(-(S @ u)[ib.nodal_dofs[k]].sum() - (S @ u)[ib.facet_dofs[k]].sum())
    pk = punkty_kontrolne(p, r, 0.12 * wymiar)
    sb = Basis(m, ElementTriP2(), intorder=4)
    G = ib.with_element(el).interpolate(u) if ib.X.shape == sb.X.shape else Basis(m, el, intorder=4).interpolate(u)
    g = G.grad
    c = E / (1 - ni ** 2)
    pola = [c * (g[0, 0] + ni * g[1, 1]), c * (g[1, 1] + ni * g[0, 0]), E / (2 * (1 + ni)) * (g[0, 1] + g[1, 0])]
    P = sb.probes(pk)
    sigma = [P @ sb.project(v) / 1000 for v in pola]
    ruch = [P @ np.concatenate([u[ib.nodal_dofs[k]], u[ib.facet_dofs[k]]])[_kolejnosc(sb)] * 1000 for k in range(2)]
    return {"reakcje": reakcje, "punkty": [{"x": float(pk[0, i]), "y": float(pk[1, i]), "ruch": [float(ruch[0][i]), float(ruch[1][i])], "sigma": [float(s[i]) for s in sigma]} for i in range(pk.shape[1])], "trojkatow": int(m.t.shape[1])}


def _kolejnosc(sb):
    """P2 skalarne: najpierw węzły, potem boki."""
    k = np.empty(sb.N, dtype=int)
    k[sb.nodal_dofs[0]] = np.arange(sb.nodal_dofs.shape[1])
    k[sb.facet_dofs[0]] = sb.nodal_dofs.shape[1] + np.arange(sb.facet_dofs.shape[1])
    return k


# --- Płyta -------------------------------------------------------------------------------------------------------------------------

def licz_plyte(p, r):
    wymiar = min(max(n["x"] for n in p["obrys"]), max(n["y"] for n in p["obrys"]))
    # Reakcja stała na każdym boku wymaga krótszych boków tam, gdzie płyta tylko leży.
    ile = GESTOSC * (2.5 if any(v.get("tylkoDociska") for v in p["podpory"]) else 1)
    m = siatka(p, wymiar / 11 / ile, wymiar / 60 / ile, wymiar / 4000 / GESTOSC)
    E, ni, h = 1000.0 * E_CM[p["materialy"]["beton"]], p["materialy"]["poisson"], p["grubosc"] / 1000
    D = E * h ** 3 / (12 * (1 - ni ** 2))
    el = ElementTriArgyris()
    ib = Basis(m, el, intorder=8)

    def zgina(u, v, w):
        a, b = dd(u), dd(v)
        return D * ((1 - ni) * ddot(a, b) + ni * trace(a) * trace(b))

    K = BilinearForm(zgina).assemble(ib)
    f = np.zeros(ib.N)
    srodki = m.p[:, m.t].mean(axis=1)

    def na_polu(v, a, b):
        x, y, aa, bb = prostokat(v, a, b)
        return np.nonzero((srodki[0] > x) & (srodki[0] < x + aa) & (srodki[1] > y) & (srodki[1] < y + bb))[0]

    calka = LinearForm(lambda v, w: v.value)
    if p["przypadki"][0]["ciezarWlasny"]:
        f += 25 * h * calka.assemble(ib)
    for o in p["obciazenia"]:
        if o["rodzaj"] == "powierzchniowe":
            f += o["q"] * calka.assemble(ib)
        else:
            f += o["P"] / (o["slad"]["a"] * o["slad"]["b"] / 1e6) * calka.assemble(Basis(m, el, intorder=8, elements=na_polu(o, o["slad"]["a"], o["slad"]["b"])))
    SZTYWNO = SPREZYNA * D / wymiar ** 3
    wiezy, slupy, krawedzie = [], [], []
    for v in p["podpory"]:
        if v["rodzaj"] == "slup":
            wiezy.append(calka.assemble(Basis(m, el, intorder=8, elements=na_polu(v, v["a"], v["b"]))) / (v["a"] * v["b"] / 1e6))
            slupy.append(v["id"])
            continue
        fb = FacetBasis(m, el, facets=boki_na(m, p, v["krawedz"], *zakres(p, v)), intorder=10)
        krawedzie.append((v, fb, None if v["ugiecie"] == "zablokowany" else v["ugiecie"]["sztywnosc"]))
        if v["obrot"] == "zablokowany":
            K = K + BilinearForm(lambda u, w, g: SZTYWNO * wymiar ** 2 * (g.n[0] * u.grad[0] + g.n[1] * u.grad[1]) * (g.n[0] * w.grad[0] + g.n[1] * w.grad[1])).assemble(fb)

    if any(v.get("tylkoDociska") for v, _, _ in krawedzie):
        w, reakcje = kontakt(K, f, ib.N, krawedzie)
    else:
        SZTYWNO = SPREZYNA * D / wymiar ** 3
        podpory = [(v["id"], (SZTYWNO if s is None else s) * BilinearForm(lambda u, w, _: u.value * w.value).assemble(fb)) for v, fb, s in krawedzie]
        A = K + sum(S for _, S in podpory)
        if wiezy:
            C = csc_matrix(np.array(wiezy))
            x = splu(bmat([[A, C.T], [C, None]], format="csc")).solve(np.concatenate([f, np.zeros(len(wiezy))]))
        else:
            x = splu(A.tocsc()).solve(f)
        w = x[:ib.N]
        reakcje = {k: float(s) for k, s in zip(slupy, x[ib.N:])}
        for (v, fb, s), (kto, S) in zip(krawedzie, podpory):
            reakcje[kto] = float(((SZTYWNO if s is None else s) * fb.interpolate(w).value * fb.dx).sum())
    pk = punkty_kontrolne(p, r, 0.12 * wymiar)
    hb = Basis(m, ElementTriP4(), intorder=8)
    H = ib.interpolate(w).hess
    pola = [-D * (H[0, 0] + ni * H[1, 1]), -D * (H[1, 1] + ni * H[0, 0]), -D * (1 - ni) * H[0, 1]]
    P = hb.probes(pk)
    M = [P @ hb.project(v) for v in pola]
    ug = ib.probes(pk) @ w * 1000
    return {"reakcje": reakcje, "punkty": [{"x": float(pk[0, i]), "y": float(pk[1, i]), "ugiecie": float(ug[i]), "M": [float(v[i]) for v in M]} for i in range(pk.shape[1])], "trojkatow": int(m.t.shape[1])}


def kontakt(K, f, N, krawedzie):
    """Płyta, która tylko leży na podporach. Na każdym boku podpory reakcja jest równa i nieujemna, a średnie ugięcie nie schodzi pod podporę.

    To zadanie kwadratowe z jednym rozwiązaniem: najmniejsza energia przy nieujemnych reakcjach, które są w równowadze z obciążeniem.
    Rozwiązuje je `nnls`, który zawsze się kończy. Trzy odległe boki są punktem odniesienia dla ugięć, więc wystarcza jeden rozkład macierzy.
    """
    wiersze, czyje, srodki = [], [], []
    for v, fb, _ in krawedzie:
        c = LinearForm(lambda w, _: w.value).elemental(fb)
        ile = fb.dx.shape[0]
        C = np.zeros((ile, N))
        # Wkłady są ułożone kolejno: funkcja kształtu, potem bok.
        np.add.at(C, (np.tile(np.arange(ile), len(c.indices[0]) // ile), c.indices[0]), c.data)
        wiersze.append(C / fb.dx.sum(axis=1)[:, None])
        srodki.append(((fb.global_coordinates().value * fb.dx).sum(axis=2) / fb.dx.sum(axis=1)).T)
        czyje += [v["id"]] * ile
    C, S, czyje = np.vstack(wiersze), np.vstack(srodki), np.array(czyje)
    i = 0
    j = int(np.argmax(np.hypot(*(S - S[i]).T)))
    d = S[j] - S[i]
    k = int(np.argmax(np.abs((S[:, 0] - S[i, 0]) * d[1] - (S[:, 1] - S[i, 1]) * d[0])))
    baza = [i, j, k]
    lu = splu(bmat([[K, csc_matrix(C[baza]).T], [csc_matrix(C[baza]), None]], format="csc"))
    X = lu.solve(np.vstack([np.column_stack([f, C.T]), np.zeros((3, len(S) + 1))]))
    b, F = C @ X[:N, 0], C @ X[:N, 1:]
    bryla = np.column_stack([np.ones(len(S)), (S - S.mean(axis=0)) / np.abs(d).max()])
    potrzeba = bryla[baza].T @ X[N:, 0]
    wartosci, V = np.linalg.eigh((F + F.T) / 2)
    dobre = wartosci > 1e-15 * wartosci[-1]
    pierw = np.sqrt(wartosci[dobre])
    waga = 1e4 * pierw[-1]
    lam = nnls(np.vstack([pierw[:, None] * V[:, dobre].T, waga * bryla.T]), np.concatenate([V[:, dobre].T @ b / pierw, waga * potrzeba]), maxiter=100 * len(b))[0]
    niesie = lam > 1e-9 * lam.max()
    ruch = np.linalg.lstsq(bryla[niesie], (F @ lam - b)[niesie], rcond=None)[0]
    w = lu.solve(np.concatenate([f - C.T @ lam, bryla[baza] @ ruch]))[:N]
    g = C @ w
    if g.max() > 2e-3 * np.abs(g).max():
        raise RuntimeError(f"Płyta wchodzi w podporę na {1000 * g.max():.2g} mm przy uniesieniu {1000 * -g.min():.2g} mm.")
    return w, {v["id"]: float(lam[czyje == v["id"]].sum()) for v, _, _ in krawedzie}


def zadanie(nazwa):
    nr = int(nazwa[1:])
    r = np.random.default_rng([ZIARNO, ord(nazwa[0]), nr])
    if nazwa[0] == "T":
        p = tarcza_losowa(r)
        return {"id": nazwa, "dokument": p, "wynik": licz_tarcze(p, r)}
    p = plyta_losowa(r)
    return {"id": nazwa, "dokument": p, "wynik": licz_plyte(p, r)}


def zaokraglij(v):
    if isinstance(v, float):
        return float(f"{v:.8g}")
    if isinstance(v, dict):
        return {k: zaokraglij(w) for k, w in v.items()}
    return [zaokraglij(w) for w in v] if isinstance(v, list) else v


if __name__ == "__main__":
    nazwy = sys.argv[1:] or [f"{k}{i:02d}" for k in "TP" for i in range(ILE)]
    with ProcessPoolExecutor(6) as pula:
        wyniki = [zaokraglij(v) for v in pula.map(zadanie, nazwy, chunksize=1)]
    if sys.argv[1:]:
        print(json.dumps(wyniki, ensure_ascii=False, indent=1))
    else:
        Path(__file__).with_name("odniesienie.json").write_text("[\n" + ",\n".join(json.dumps(v, ensure_ascii=False) for v in wyniki) + "\n]\n")
        print(len(wyniki), "powierzchni,", sum(v["wynik"]["trojkatow"] for v in wyniki), "trójkątów")

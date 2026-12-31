"""Pomyłki na budowie policzone drugi raz, od przekroju do obciążenia, które niszczy belkę.

    cd weryfikacja && uv run pomylki.py

Zginanie: przekrój prostokątny na 400 włóknach, beton (3.14) o średniej wytrzymałości, stal ze wzmocnieniem, największy moment na drodze rosnącej
krzywizny. Siły wynikają z samej równowagi, więc belki są wyznaczalne. Ścinanie: SMCFT (Bentz, Vecchio, Collins 2006) i średnia geometryczna trzech
wzorów dla belek bez strzemion, w każdym przekroju dalej niż d od podpory. Dwa przęsła po pęknięciu nad podporą: każde niesie 8·Mu/L².
Pomyłki wprowadza ten plik, a nie silnik.
"""

import copy
import json
import math
import random
from pathlib import Path

import numpy as np

ZIARNO = 20261231
FY, WZMOCNIENIE, EPS_U, ES = 500.0, 1.15, 0.08, 200e3
KRUSZYWO = 16
WLOKNA = 400
KLASY = ["C12/15", "C16/20", "C20/25", "C25/30", "C30/37", "C35/45", "C40/50"]
fck = lambda klasa: int(klasa[1:].split("/")[0])
pole = lambda n, fi: n * math.pi * fi * fi / 4


def stal(e):
    s = np.minimum(np.abs(e) * ES, FY + (WZMOCNIENIE - 1) * FY * np.maximum(0, np.abs(e) - FY / ES) / (EPS_U - FY / ES))
    return np.where(np.abs(e) < EPS_U, np.sign(e) * s, 0.0)


def moment_graniczny(b, h, prety, fcm):
    """Nmm. `prety` to pary: pole i odległość od krawędzi rozciąganej."""
    Ec, e1 = 22e3 * (fcm / 10) ** 0.3, min(0.7 * fcm**0.31, 2.8) / 1000
    k = 1.05 * Ec * e1 / fcm
    y = (np.arange(WLOKNA) + 0.5) * h / WLOKNA
    A, q = (np.array(v, float) for v in zip(*prety))
    kappa = np.geomspace(2e-7, 1.5e-3, 1200)[:, None]

    def sciskanie(e):
        n = e / e1
        return np.where((e > 0) & (e < 0.0035), fcm * (k * n - n * n) / (1 + (k - 2) * n), 0.0)

    def sily(x):
        beton = sciskanie(kappa * (y - (h - x))) * b * h / WLOKNA
        wydluzenie = kappa * ((h - x) - q)
        # Ściskany pręt zajmuje miejsce betonu, który już jest policzony we włóknach.
        zbrojenie = A * (stal(wydluzenie) + sciskanie(-wydluzenie))
        return beton.sum(1) - zbrojenie.sum(1), (beton * (y - h / 2)).sum(1) + (zbrojenie * (h / 2 - q)).sum(1)

    od, do = np.zeros_like(kappa), np.full_like(kappa, h)
    for _ in range(45):
        x = (od + do) / 2
        za_duzo = sily(x)[0][:, None] > 0
        do, od = np.where(za_duzo, x, do), np.where(za_duzo, od, x)
    wazne = kappa[:, 0] * x[:, 0] <= 0.0035
    return float(sily(x)[1][wazne].max())


def moment_rysujacy(b, h, prety, klasa):
    fcm = fck(klasa) + 8
    a = ES / (22e3 * (fcm / 10) ** 0.3) - 1
    A = b * h + sum(a * p for p, _ in prety)
    y = (b * h * h / 2 + sum(a * p * q for p, q in prety)) / A
    I = b * h**3 / 12 + b * h * (h / 2 - y) ** 2 + sum(a * p * (q - y) ** 2 for p, q in prety)
    return 0.3 * fck(klasa) ** (2 / 3) * I / y


def bez_strzemion(b, d, As, fcm, V, M):
    ro, acs = As / b / d, max(M / V, d)
    ziarno = min(40, 16 + KRUSZYWO * min(1, 60 / fcm) ** 2)
    av = math.sqrt(acs / 4 * d) if acs < 4 * d else d
    norma = 0.9 * max(0.66 * (100 * ro * fcm * ziarno / av) ** (1 / 3), 11 * math.sqrt(fcm / FY * ziarno / d))
    a = acs + d
    niwa = 0.2 * (100 * ro * fcm) ** (1 / 3) * (1000 / d) ** 0.25 * (0.75 + 1.4 * d / a)
    psi, cal = 145.04, 25.4
    d0 = 3800 * math.sqrt(KRUSZYWO / cal) * (fcm * psi) ** (-2 / 3)
    bazant = 13.3 * ro**0.375 * (1 + d / a) * math.sqrt(fcm * psi / (1 + d / cal / d0)) / psi
    return (norma * niwa * bazant) ** (1 / 3) * b * d


def ze_strzemionami(b, h, d, As, fcm, Asw, s, V, M):
    dv = max(0.9 * d, 0.72 * h)
    ex = min((max(M / dv, V) + V) / (2 * ES * As), 0.003)
    rzadko = 35 * dv / ((0 if fcm > 70 else KRUSZYWO) + 16)
    udzial = min(1, Asw / s * FY / (0.08 * math.sqrt(max(0, fcm - 8)) * b))
    sxe = 300 + max(0, rzadko - 300) * (1 - udzial)
    beta = 0.4 / (1 + 1500 * ex) * 1300 / (1000 + sxe)
    cot = 1 / math.tan(math.radians(min((29 + 7000 * ex) * (0.88 + sxe / 2500), 75)))
    if s > dv * cot:
        return 0.0
    return min(beta * math.sqrt(fcm) * b * dv + Asw / s * FY * dv * cot, 0.25 * fcm * b * dv)


def odleglosci(z, strona):
    """Dla każdej grupy: odległość osi prętów od krawędzi po stronie `strona`."""
    wynik = {}
    for bok in ("dol", "gora"):
        od = z["otulina"] + max([s["fi"] for s in z["strzemiona"]] or [0])
        for warstwa in (1, 2):
            grupy = [g for g in z["prety"] if g["strona"] == bok and g["warstwa"] == warstwa]
            if not grupy:
                continue
            fi = max(g["fi"] for g in grupy)
            if warstwa == 2:
                od += max(fi, KRUSZYWO + 5, 20)
            for g in grupy:
                q = od + g["fi"] / 2 + g.get("glebiej", 0)
                wynik[g["id"]] = q if bok == strona else z["h"] - q
            od += fi
    return wynik


def sily(z, x):
    """M i V od ciężaru własnego i osobno od obciążeń."""
    g0, q, P, L = z["b"] * z["h"] * 25e-6, z["q"], z["P"], z["L"]
    wynik = []
    for w, F in ((g0, 0.0), (q, P)):
        if z["schemat"] == "wspornik":
            M, V = -w * (L - x) ** 2 / 2 - F * (L - x), w * (L - x) + F
        elif z["schemat"] == "swobodna":
            M, V = w * x * (L - x) / 2, w * (L / 2 - x)
        else:
            a = z["podpora"]
            RB = (w * L * L / 2 + F * L) / a
            RA = w * L + F - RB
            M, V = RA * x - w * x * x / 2 + RB * np.maximum(0, x - a), RA - w * x + RB * (x > a)
        wynik.append((M, V))
    return wynik


def podpory(z):
    return {"wspornik": [0.0], "swobodna": [0.0, z["L"]], "wysiegnik": [0.0, z.get("podpora", 0.0)]}[z["schemat"]]


def policz(z):
    b, h, L, fcm = z["b"], z["h"], z["L"], fck(z["beton"]) + 8
    x = np.unique(np.concatenate([np.linspace(0, L, 2001), [g[k] for g in z["prety"] for k in ("od", "do")], podpory(z)]))
    (Mg, Vg), (Mq, Vq) = sily(z, x)
    odl = {s: odleglosci(z, s) for s in ("dol", "gora")}
    pamiec, naj = {}, (math.inf, 0.0, "dol", True)

    def przekroj(m, strona):
        return tuple((pole(g["n"], g["fi"]), odl[strona][g["id"]]) for g in z["prety"] if g["od"] - 1e-9 <= m <= g["do"] + 1e-9)

    for i, m in enumerate(x):
        for znak, strona in ((1, "dol"), (-1, "gora")):
            if znak * Mq[i] <= 1e-6:
                continue
            p = przekroj(m, strona)
            zbrojony = any(q <= h / 2 for _, q in p)
            if (p, zbrojony) not in pamiec:
                Mr = moment_rysujacy(b, h, p, z["beton"])
                pamiec[p, zbrojony] = max(Mr, moment_graniczny(b, h, p, fcm)) if zbrojony else Mr
            k = (pamiec[p, zbrojony] / 1e6 - znak * Mg[i]) / (znak * Mq[i])
            if k < naj[0] - 1e-9:
                naj = (k, float(m), strona, zbrojony)
    zginanie, gdzie, strona, zbrojony = naj
    wynik = {"zginanie": max(0.0, zginanie), "x": gdzie, "strona": strona, "zbrojony": zbrojony}
    if zbrojony and z["scinanie"]:
        wynik["scinanie"] = scinanie(z, przekroj)
    return wynik


def scinanie(z, przekroj):
    b, h, fcm = z["b"], z["h"], fck(z["beton"]) + 8
    naj = math.inf
    for s in z["strzemiona"] or [{"od": 0, "do": z["L"], "fi": 0, "s": math.inf}]:
        for m in np.append(np.arange(s["od"], s["do"], 0.01), s["do"] - 1e-9):
            (Mg, Vg), (Mq, Vq) = sily(z, float(m))
            strona = "dol" if Mg + Mq > 0 else "gora"
            p = [(A, q) for A, q in przekroj(m, strona) if q <= h / 2]
            if not p:
                continue
            As = sum(A for A, _ in p)
            d = h - sum(A * q for A, q in p) / As
            if any(abs(m - a) < d / 1000 for a in podpory(z)) or abs(Vq) < 1e-6:
                continue
            od, do = 0.0, 60.0
            for _ in range(40):
                k = (od + do) / 2
                V, M = abs(Vg + k * Vq) * 1e3, abs(Mg + k * Mq) * 1e6
                R = max(bez_strzemion(b, d, As, fcm, V, M), ze_strzemionami(b, h, d, As, fcm, pole(2, s["fi"]), s["s"], V, M) if s["fi"] else 0)
                od, do = (od, k) if V > R else (k, do)
            naj = min(naj, od)
    return naj


# --- Belki ---


def grupa(id_, strona, n, fi, od, do, warstwa=1):
    return dict(id=id_, strona=strona, n=n, fi=fi, od=od, do=do, warstwa=warstwa)


def typowe():
    s = lambda *t: [dict(od=a, do=b, fi=fi, s=r) for a, b, fi, r in t]
    return [
        dict(id="podciąg", schemat="swobodna", L=6, b=300, h=550, beton="C25/30", otulina=30, q=42.94, P=0, prety=[grupa("d", "dol", 5, 20, 0, 6), grupa("m", "gora", 2, 12, 0, 6)], strzemiona=s((0, 1.5, 8, 150), (1.5, 4.5, 8, 300), (4.5, 6, 8, 150))),
        dict(id="nadproże", schemat="swobodna", L=3, b=250, h=300, beton="C25/30", otulina=25, q=20, P=0, prety=[grupa("d", "dol", 3, 14, 0, 3), grupa("m", "gora", 2, 10, 0, 3)], strzemiona=s((0, 3, 6, 180))),
        dict(id="mocno zbrojona", schemat="swobodna", L=6, b=300, h=450, beton="C25/30", otulina=30, q=25, P=0, prety=[grupa("d", "dol", 4, 25, 0, 6), grupa("m", "gora", 2, 16, 0, 6)], strzemiona=s((0, 1.5, 8, 130), (1.5, 4.5, 8, 250), (4.5, 6, 8, 130))),
        dict(id="wspornik", schemat="wspornik", L=2.2, b=300, h=500, beton="C30/37", otulina=30, q=40, P=10, prety=[grupa("d", "dol", 2, 16, 0, 2.2), grupa("g", "gora", 4, 20, 0, 2.2)], strzemiona=s((0, 1.2, 8, 120), (1.2, 2.2, 8, 200))),
        dict(id="balkon", schemat="wspornik", L=1.5, b=1000, h=180, beton="C30/37", otulina=25, q=7, P=1, prety=[grupa("g", "gora", 6, 10, 0, 1.5), grupa("d", "dol", 5, 8, 0, 1.5)], strzemiona=[]),
        dict(id="z wysięgnikiem", schemat="wysiegnik", L=8, podpora=6, b=300, h=500, beton="C30/37", otulina=30, q=30, P=10, prety=[grupa("d", "dol", 4, 16, 0, 8), grupa("m", "gora", 2, 12, 0, 8), grupa("n", "gora", 3, 16, 4, 8)], strzemiona=s((0, 4, 8, 220), (4, 8, 8, 150))),
    ]


def losowa(r, nr):
    schemat = r.choice(["swobodna", "swobodna", "wspornik", "wysiegnik"])
    h = r.randrange(300, 751, 50)
    b = r.choice([200, 250, 300, 350, 400])
    L = {"swobodna": r.uniform(9, 14), "wspornik": r.uniform(4.5, 7), "wysiegnik": r.uniform(13, 17)}[schemat] * h / 1000
    L = round(L, 1)
    fi, n = r.choice([12, 16, 20, 25]), r.randint(3, 5)
    s = r.choice([100, 125, 150, 200, 250])
    glowna, druga = ("gora", "dol") if schemat == "wspornik" else ("dol", "gora")
    prety = [grupa("a", glowna, n, fi, 0, L), grupa("b", druga, 2, r.choice([10, 12, 14]), 0, L)]
    z = dict(id=f"losowa {nr}", schemat=schemat, L=L, b=b, h=h, beton=r.choice(KLASY[2:]), otulina=r.choice([25, 30, 35]), P=0.0 if schemat == "swobodna" else round(r.uniform(5, 30), 1), prety=prety, strzemiona=[dict(od=0, do=L, fi=r.choice([6, 8, 10]), s=s)])
    if schemat == "wysiegnik":
        z["podpora"] = round(0.76 * L, 1)
        prety.append(grupa("c", "gora", r.randint(2, 4), r.choice([12, 16, 20]), round(0.45 * L, 1), L))
    z["q"] = round(r.uniform(0.35, 0.6) * pole(n, fi) * 0.5 * 0.9 * h / 1000 / (L * L / (2 if schemat == "wspornik" else 8)), 1)
    return z


def z_pomylka(z, pomylka, przed):
    w = copy.deepcopy(z)
    nad_podpora = z["schemat"] != "swobodna"
    krotkie = [g for g in w["prety"] if g["strona"] == "gora" and g["od"] > 0]
    if pomylka == "gorneNaDole" and not nad_podpora:
        for g in w["prety"]:
            g["strona"] = "gora" if g["strona"] == "dol" else "dol"
    elif pomylka == "gorneNaDole":
        for g in krotkie or [g for g in w["prety"] if g["strona"] == "gora"]:
            g.update(strona="dol", warstwa=2)
    elif pomylka == "coDrugieStrzemie":
        if not w["strzemiona"]:
            return None
        for s in w["strzemiona"]:
            s["s"] *= 2
    elif pomylka == "zgubionyPret":
        nosne = [g for g in w["prety"] if g["strona"] == przed["strona"] and g["od"] - 1e-6 <= przed["x"] <= g["do"] + 1e-6]
        max(nosne, key=lambda g: g["n"] * g["fi"] ** 2)["n"] -= 1
    elif pomylka == "pretyOsiadly":
        for g in w["prety"]:
            if g["strona"] == ("gora" if nad_podpora else "dol"):
                g["glebiej"] = w["otulina"]
    elif pomylka == "slabszyBeton":
        w["beton"] = KLASY[max(0, KLASY.index(z["beton"]) - 2)]
    return w


def dwa_przesla(r, nr):
    """Równe przęsła, obciążenie równomierne, pręty górne tylko z wieszaków. Po pęknięciu nad podporą każde przęsło jest belką swobodną."""
    h, b, l = r.randrange(350, 651, 50), r.choice([250, 300, 350]), round(r.uniform(5, 8), 1)
    n, fi = r.randint(3, 5), r.choice([16, 20])
    beton, otulina = r.choice(KLASY[2:5]), 30
    q = round(r.uniform(0.6, 0.9) * pole(n, fi) * 0.5 * 0.9 * h / 1000 * 8 / l / l, 1)
    z = dict(id=f"dwa przęsła {nr}", schemat="swobodna", L=l, b=b, h=h, beton=beton, otulina=otulina, q=q, P=0, prety=[grupa("d", "dol", n, fi, 0, l), grupa("m", "gora", 2, 10, 0, l)], strzemiona=[dict(od=0, do=l, fi=8, s=150)])
    odl = odleglosci(z, "dol")
    Mu = moment_graniczny(b, h, [(pole(g["n"], g["fi"]), odl[g["id"]]) for g in z["prety"]], fck(beton) + 8) / 1e6
    g0 = b * h * 25e-6
    k = (8 * Mu / l**2 - g0) / q
    return {**z, "poPeknieciu": k, "momentWPrzesle": (g0 + k * q) * l**2 / 8, "silaPrzyPodporze": (g0 + k * q) * l / 2}


def main():
    r = random.Random(ZIARNO)
    belki = []
    for z in typowe() + [losowa(r, i) for i in range(24)]:
        # Siła bliżej niż 2,5d od podpory schodzi do niej łukiem, a tego ten plik nie liczy.
        z["scinanie"] = z["schemat"] == "swobodna" or z["L"] - (z.get("podpora") or 0) > 2.5 * z["h"] / 1000
        przed = policz(z)
        stany = {"projekt": przed}
        for p in ("gorneNaDole", "coDrugieStrzemie", "zgubionyPret", "pretyOsiadly", "slabszyBeton"):
            w = z_pomylka(z, p, przed)
            if w:
                stany[p] = policz(w)
        belki.append({**z, "stany": stany})
    cel = Path(__file__).parent / "odniesienie" / "pomylki.json"
    cel.write_text(json.dumps({"belki": belki, "dwaPrzesla": [dwa_przesla(r, i) for i in range(12)]}, ensure_ascii=False, indent=1) + "\n")
    print(f"{len(belki)} belek, {sum(len(b['stany']) for b in belki)} stanów, ścinanie w {sum('scinanie' in s for b in belki for s in b['stany'].values())}")


if __name__ == "__main__":
    main()

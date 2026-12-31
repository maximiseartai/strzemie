"""Śnieg i wiatr na losowe hale, policzone bez silnika.

Współczynniki kształtu, ciśnienia i pola na dachu bierze z eurocodepy, biblioteki innych autorów. Polskie wzory z załączników krajowych są wpisane tu
od nowa. Obciążenie nie jest kładzione na pręty: siły działają na kawałki ścian i dachu w przestrzeni, a wynikiem są ich wypadkowe, które rama musi
oddać podporom.

    uv run klimat.py        # odniesienie.json, ziarno 20261230
"""
import json
import math
import random
from importlib.metadata import version
from pathlib import Path

import numpy as np
from eurocodepy.ec1 import snow
from eurocodepy.ec1.wind import coefficients, pitched, pressure

ILE = 160
GESTOSC = 1.25
# Załącznik krajowy: (r, wykładnik c_r, e, wykładnik c_e, z_min, z_0).
TEREN = {"0": (1.3, 0.11, 3.0, 0.17, 1, 0.003), "I": (1.2, 0.13, 2.8, 0.19, 1, 0.01), "II": (1.0, 0.17, 2.3, 0.24, 2, 0.05), "III": (0.8, 0.19, 1.9, 0.26, 5, 0.3), "IV": (0.6, 0.24, 1.5, 0.29, 10, 1.0)}
EKSPOZYCJA = {"wystawiony": 0.8, "normalny": 1.0, "osloniety": 1.2}


def grunt(strefa: int, A: float) -> float:
    return {1: max(0.7, 0.007 * A - 1.4), 2: 0.9, 3: max(1.2, 0.006 * A - 0.6), 4: 1.6, 5: max(2.0, 0.93 * math.exp(0.00134 * A))}[strefa]


def szczytowe(strefa: int, teren: str, sposob: str, A: float, ze: float) -> float:
    """kN/m²."""
    gora = max(0.0, A - 300) if strefa != 2 else 0.0
    vb = 26.0 if strefa == 2 else 22 * (1 + 0.0006 * gora)
    rho = GESTOSC * ((20000 - A) / (20000 + A) if strefa == 3 and gora > 0 else 1)
    r, nr, e, ne, zmin, z0 = TEREN[teren]
    z = max(ze, zmin)
    if sposob == "tablica":
        return e * (z / 10) ** ne * rho * vb**2 / 2000
    return pressure.q_p(ze, vb, zmin, z0, r * (z / 10) ** nr, 1.0, rho) / 1000


class Bryla:
    """Przekrój hali i siły, które na niego działają. Początek układu to podstawa lewego słupa."""

    def __init__(self, d: float, okap: float, tg: float):
        self.d, self.okap, self.tg = d, okap, tg
        self.H = self.V = self.M = 0.0

    def y(self, x: float) -> float:
        return self.okap + self.tg * min(x, self.d - x)

    def sila(self, x: float, y: float, fx: float, fy: float) -> None:
        self.H += fx
        self.V -= fy
        self.M += x * fy - y * fx

    def sciana(self, lewa: bool, q: float) -> None:
        """q w kN/m, dodatnie pcha ścianę do środka."""
        self.sila(0 if lewa else self.d, self.okap / 2, (1 if lewa else -1) * q * self.okap, 0)

    def dach(self, x1: float, x2: float, q: float) -> None:
        """Ciśnienie prostopadłe do połaci, q na metr jej długości, dodatnie dociska."""
        for a, b, znak in ((x1, min(x2, self.d / 2), 1), (max(x1, self.d / 2), x2, -1)):
            if b > a:
                xs = (a + b) / 2
                self.sila(xs, self.y(xs), znak * q * self.tg * (b - a), -q * (b - a))

    def snieg(self, x: np.ndarray, q: np.ndarray) -> None:
        """Pionowo, q na metr rzutu, próbki w środkach równych kawałków."""
        dx = self.d / len(x)
        for xi, qi in zip(x, q):
            self.sila(float(xi), 0.0, 0.0, float(-qi * dx))

    def wynik(self) -> list[float]:
        return [round(v, 6) for v in (self.H, self.V, self.M)]


def wspolny(p1: tuple, p2: tuple) -> float:
    return max(0.0, min(p1[1], p2[1]) - max(p1[0], p2[0]))


def srednie(strefy: list, wsp: dict, pasmo: tuple, d: float) -> list[tuple[float, float, float]]:
    """Strefy jako (nazwa, x1, x2, y1, y2). Średnia po paśmie ramy w każdym kawałku dachu."""
    xs = sorted({0.0, d, *(v for s in strefy for v in s[1:3])})
    wynik = []
    for a, b in zip(xs, xs[1:]):
        if b - a < 1e-9:
            continue
        m = (a + b) / 2
        wynik.append((a, b, sum(wsp[n][0] * wspolny((y1, y2), pasmo) for n, x1, x2, y1, y2 in strefy if x1 <= m <= x2) / (pasmo[1] - pasmo[0])))
    return wynik


def znak(v: float) -> str:
    return f"{'+' if v > 0 else '−'}{abs(v):g}".replace(".", ",")


def uklady_wiatru(h: dict) -> tuple[float, list[tuple]]:
    d, L, okap, spadek, pasmo = h["d"], h["L"], h["okap"], h["spadek"], tuple(h["pasmo"])
    w = h["dane"]["wiatr"]
    tg = math.tan(math.radians(spadek))
    wys = okap + tg * d / 2
    plaski = spadek < 5
    attyka = h["dane"]["hala"].get("attyka", 0)
    qp = szczytowe(w["strefa"], w["teren"], w["cisnienie"], h["dane"]["wysokoscNpm"], wys + attyka if plaski else max(wys, okap + attyka))
    sciany = coefficients.wall_cpe(wys / d)
    k = coefficients.correlation_factor(wys / d) if w["brakKorelacji"] else 1.0
    D, E = k * sciany["D"][0], k * sciany["E"][0]
    a = pasmo[1] - pasmo[0]
    odbijx = lambda s: [(n, d - x2, d - x1, y1, y2) for n, x1, x2, y1, y2 in s]
    odbijy = lambda s: [(n, x1, x2, L - y2, L - y1) for n, x1, x2, y1, y2 in s]
    obroc = lambda s: [(n, t1, t2, s1, s2) for n, s1, s2, t1, t2 in s]
    sa = lambda strefy, n: any(wspolny(s[3:5], pasmo) > 1e-9 for s in strefy if s[0] == n)

    uklady = []
    stosunek = attyka / wys
    plaskie = lambda i: coefficients.flat_roof_cpe(stosunek if stosunek >= 0.025 else 0.0, i)
    if plaski:
        s = coefficients.flat_roof_zones(L, d, wys)
        warianty = [(("pole I ssane" if i < 0 else "pole I dociskane") if sa(s, "I") else "dach ssany", plaskie(i)) for i in (-1, 1)]
    else:
        s = pitched.duo_roof_zones("duo_0", L, d, wys)
        slowa = lambda z: f"nawietrzna {'ssana' if z[0] < 0 else 'dociskana'}, zawietrzna {'ssana' if z[1] < 0 else 'bez ssania'}"
        # Tablica 7.4a nie ma przy 5° dodatniej wartości dla pola I. Biblioteka prowadzi wtedy prostą od −0,6 do +0,0, a uwaga 2 pozwala interpolować tylko
        # między wartościami tego samego znaku. Do 15° bierzemy więc 0, jak pakiet. To jedyne miejsce, w którym zmieniamy liczbę z biblioteki.
        bez_ssania = lambda z, c: {**c, "I": (0.0, 0.0)} if z[1] > 0 and spadek < 15 else c
        warianty = [(slowa(z), bez_ssania(z, pitched.roof_cpe("duo_0", spadek, z))) for z in pitched.variants("duo_0", spadek)]
    for nazwa, c in warianty:
        uklady.append((f"z lewej, {nazwa}", D, E, srednie(s, c, pasmo, d)))
        uklady.append((f"z prawej, {nazwa}", E, D, srednie(odbijx(s), c, pasmo, d)))

    boki = coefficients.side_wall_zones(d, L, wys)
    s = obroc(coefficients.flat_roof_zones(d, L, wys) if plaski else pitched.duo_roof_zones("duo_90", d, L, wys))
    warianty = [("pole I ssane", plaskie(-1)), ("pole I dociskane", plaskie(1))] if plaski else [("", pitched.roof_cpe("duo_90", spadek))]
    for skad, strefy, b in (("wzdłuż hali", s, boki), ("wzdłuż od dalszego szczytu", odbijy(s), [(n, L - y2, L - y1) for n, y1, y2 in boki])):
        bok = sum(sciany[n][0] * wspolny((y1, y2), pasmo) for n, y1, y2 in b) / a
        for nazwa, c in warianty:
            uklady.append((f"{skad}{f', {nazwa}' if nazwa and sa(strefy, 'I') else ''}", bok, bok, srednie(strefy, c, pasmo, d)))

    return qp, uklady


def wiatr(h: dict, probki: list[float]) -> tuple[float, list[dict]]:
    d, okap, tg = h["d"], h["okap"], math.tan(math.radians(h["spadek"]))
    a = h["pasmo"][1] - h["pasmo"][0]
    qp, uklady = uklady_wiatru(h)
    wynik = []
    for nazwa, lewa, prawa, dach in uklady:
        for cpi in (0.2, -0.3):
            q = lambda c: (c - cpi) * qp * a
            b = Bryla(d, okap, tg)
            b.sciana(True, q(lewa))
            b.sciana(False, q(prawa))
            for x1, x2, c in dach:
                b.dach(x1, x2, q(c))
            wynik.append({"nazwa": f"{nazwa}, c_pi = {znak(cpi)}", "wypadkowa": b.wynik(), "dach": [round(q(next(c for x1, x2, c in dach if x1 <= x <= x2)), 6) for x in probki]})
    return qp, wynik


def zaspy(h: dict, sk: float, mi1: float) -> dict:
    """Zaspy przy attykach dachu prawie poziomego, policzone w punktach zamiast ze wzorów na pola."""
    d, L, pasmo, hp = h["d"], h["L"], h["pasmo"], h["dane"]["hala"].get("attyka", 0)
    mi2 = min(2.0, max(0.8, 2 * hp / sk))
    if hp == 0 or h["spadek"] > 5 or mi2 <= mi1:
        return {}
    ls = min(15.0, max(5.0, 2 * hp))
    profil = lambda t: np.maximum(mi1, mi2 - (mi2 - mi1) * t / ls)
    wynik = {"zaspy przy attykach": lambda x: profil(np.minimum(x, d - x))}
    n = 200_000
    y = pasmo[0] + (np.arange(n) + 0.5) * (pasmo[1] - pasmo[0]) / n
    srednia = float(np.mean(profil(np.minimum(y, L - y))))
    if srednia > mi1 + 1e-9:
        wynik["zaspa przy attyce szczytowej"] = lambda x: np.full_like(x, srednia)
    return wynik


def snieg(h: dict) -> list[dict]:
    d, okap, spadek = h["d"], h["okap"], h["spadek"]
    s = h["dane"]["snieg"]
    sk = grunt(s["strefa"], h["dane"]["wysokoscNpm"])
    Ct = 1.0
    if "cieplyDach" in s and 1 < s["cieplyDach"]["U"] <= 4.5 and s["cieplyDach"]["temperatura"] > 5:
        # W załączniku 57,3 zamienia radiany na stopnie.
        Ct = 1 - 0.054 * (sk / 3.5) ** 0.25 * (min(18, s["cieplyDach"]["temperatura"]) - 5) * math.sin(57.3 * (0.4 * s["cieplyDach"]["U"] - 0.1) * math.pi / 180) ** 0.25
    q = EKSPOZYCJA[s["teren"]] * Ct * sk * (h["pasmo"][1] - h["pasmo"][0])
    mi = snow.pitched_roof(spadek, spadek)
    if "attyka" in h["dane"]["hala"]:
        mi = {k: tuple(max(0.8, snow.mu1(spadek)) * v / snow.mu1(spadek) if snow.mu1(spadek) > 0 else 0.8 * (0.5 if (k, i) in (("drifted_side_1", 0), ("drifted_side_2", 1)) else 1) for i, v in enumerate(t)) for k, t in mi.items()}
    if mi["undrifted"][0] == 0:
        return []
    polacie = lambda t: lambda x: np.where(x < d / 2, t[0], t[1])
    uklady = {"śnieg równy": polacie(mi["undrifted"])}
    if spadek > 0:
        uklady |= {"śnieg, z lewej połowa": polacie(mi["drifted_side_1"]), "śnieg, z prawej połowa": polacie(mi["drifted_side_2"])}
    uklady |= zaspy(h, sk, mi["undrifted"][0])
    n = 20_000
    x = (np.arange(n) + 0.5) * d / n
    wynik = []
    for nazwa, f in uklady.items():
        b = Bryla(d, okap, 0)
        b.snieg(x, q * f(x))
        wynik.append({"nazwa": nazwa, "wypadkowa": b.wynik()})
    return wynik


def losowa(los: random.Random, i: int) -> dict:
    u = lambda a, b, n=2: round(los.uniform(a, b), n)
    d = u(8, 36)
    spadek = [0.0, u(1, 4.9), u(5, 15), u(15, 45), u(45, 70)][i % 5]
    tg = math.tan(math.radians(spadek))
    okap = u(3, max(3.2, min(12.0, 13.8 - tg * d / 2)))
    L = u(max(12, 0.6 * d), 100)
    rozstaw = u(3, 10)
    odszczytu = los.choice([0.0, rozstaw, u(0, L / 2), round(L / 2, 2)])
    odszczytu = min(odszczytu, L / 2)
    dane = {
        "wysokoscNpm": u(0, 1200, 0),
        "snieg": {"strefa": los.randint(1, 5), "teren": los.choice(list(EKSPOZYCJA)), **({"cieplyDach": {"U": u(0.2, 5), "temperatura": u(0, 25, 1)}} if i % 4 == 0 else {})},
        "wiatr": {"strefa": los.randint(1, 3), "teren": los.choice(list(TEREN)), "cisnienie": los.choice(["tablica", "wzor"]), "brakKorelacji": los.random() < 0.5},
        "hala": {"rozpietosc": d, "dlugosc": L, "okap": okap, "dach": {"rodzaj": "plaski"} if spadek == 0 else {"rodzaj": "dwuspadowy", "spadek": spadek},
                 "rozstaw": rozstaw, "odSzczytu": odszczytu, **({"attyka": u(0.1, 1.1)} if i % 3 == 0 else {})},
    }
    return {"id": f"H{i + 1:03d}", "dane": dane, "d": d, "L": L, "okap": okap, "spadek": spadek, "pasmo": [max(0.0, odszczytu - rozstaw / 2), min(L, odszczytu + rozstaw / 2)]}


def main() -> None:
    los = random.Random(20261230)
    hale = []
    for i in range(ILE):
        h = losowa(los, i)
        wys = h["okap"] + math.tan(math.radians(h["spadek"])) * h["d"] / 2 + h["dane"]["hala"].get("attyka", 0)
        probki = [round(h["d"] * (t + 0.5) / 12, 4) for t in range(12)]
        wpis = {"id": h["id"], "dane": h["dane"], "probki": probki, "snieg": snieg(h)}
        if wys < 15:
            wpis["qp"], wpis["wiatr"] = wiatr(h, probki)
        hale.append(wpis)
    biblioteki = {b: version(b) for b in ("eurocodepy", "numpy")}
    Path(__file__).with_name("odniesienie.json").write_text(json.dumps({"biblioteki": biblioteki, "hale": hale}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(hale)} hal, {sum(len(h['snieg']) for h in hale)} schematów śniegu, {sum(len(h.get('wiatr', [])) for h in hale)} wiatru, za wysokich {sum('wiatr' not in h for h in hale)}")


if __name__ == "__main__":
    main()

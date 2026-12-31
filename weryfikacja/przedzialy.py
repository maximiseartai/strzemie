"""N, T i M w przekrojach, reakcje i obroty przy przegubach policzone od zera, z równowagi odciętej części pręta.

    cd weryfikacja && uv run przedzialy.py

Program wypisuje wzory w przedziałach. Tutaj nie ma wzorów ani przedziałów: siły w każdym przekroju wychodzą z sumy tego, co leży przed nim, a
największy moment i największe naprężenie z gęstego przejścia po pręcie. Układ niewyznaczalny rozwiązuje metoda sił z `metody.py`.
"""

import json
import random
from pathlib import Path

import numpy as np

from metody import Rozwiazany, cyfry
from przemieszczenia import losowa_rama, przyczyna, wybierz_wiezi

ZIARNO = 20261232
PRZEKROJE = 7
GESTO = 2001
# Pole, cm², i wskaźnik, cm³, prętów pierwszego i drugiego typu.
GRUPY = {"1": (53.8, 557.0), "2": (149.1, 1678.0)}


def main():
    r = random.Random(ZIARNO)
    zadania, nr = [], 0
    while len(zadania) < 80:
        nr += 1
        uklad = losowa_rama(r, nr)
        uklad["obciazenia"] = [o for o in uklad["obciazenia"] if przyczyna(o) == "sily"]
        zdjete = wybierz_wiezi(r, uklad)
        if zdjete is None or len(zdjete) > 4:
            continue
        s = Rozwiazany(uklad, zdjete)
        if not s.rama.wyznaczalny() or (s.n and np.linalg.cond(s.delta) > 1e6):
            continue
        stan = s.stan(uklad["obciazenia"])
        prety, sigma = [], dict.fromkeys(GRUPY, 0.0)
        for i, p in enumerate(s.rama.prety):
            f = stan["f"][3 * i : 3 * i + 3]
            # Siła poprzeczna z zajęć obraca kawałek pręta zgodnie z zegarem, niezależnie od tego, od którego końca pręt narysowano.
            sily = lambda x: (lambda N, V, M: [N, p["znak"] * V, M])(*s.rama._przekroj(p, f, stan["obciazenia"], x))
            miejsca = [p["L"] * (k + 0.5) / PRZEKROJE for k in range(PRZEKROJE)]
            # Pod siłą i momentem skupionym wykres się łamie albo skacze, więc liczy się tuż przed nimi i tuż za nimi.
            skoki = [x + d for o in uklad["obciazenia"] if o.get("prety") == [p["id"]] and "x" in o for x in [o["x"]] for d in (-1e-9, 1e-9)]
            gesto = [*np.linspace(1e-9, p["L"] * (1 - 1e-9), GESTO), *skoki]
            prety.append({"L": p["L"], "przekroje": [[x, *cyfry(sily(x))] for x in miejsca], "najwiekszyM": cyfry(max(abs(sily(x)[2]) for x in gesto))})
            A, W = GRUPY[p["przekroj"]]
            for x in gesto:
                N, _, M = sily(x)
                sigma[p["przekroj"]] = max(sigma[p["przekroj"]], 10 * (abs(N) / A + 100 * abs(M) / W))
        reakcje = {f"{w}.{k}": cyfry((-1 if k == "wokolZ" else 1) * stan["f"][3 * len(s.rama.prety) + j]) for j, (w, k) in enumerate(s.rama.reakcje)}
        # Obrót pręta tuż przy przegubie: moment 1 stoi na nim, a nie w węźle.
        obroty = {}
        for p in s.rama.prety:
            for koniec, x in (("Od", 1e-9), ("Do", 1 - 1e-9)):
                if p.get("praca") != "osiowa" and p.get(f"koniec{koniec}", {}).get("obrot") == "wolny":
                    wirtualny = s.rama.stan([{"rodzaj": "moment", "prety": [p["id"]], "x": x * p["L"], "M": 1}])
                    obroty[f'{p[koniec.lower()]}.{p["id"]}'] = cyfry(s.rama.praca(wirtualny, stan, s.ciecia))
        zadania.append({"id": uklad["nazwa"], "stopien": s.n, "uklad": uklad, "prety": prety, "reakcje": reakcje, "obroty": obroty, "sigma": {k: cyfry(v) for k, v in sigma.items()}})
    plik = Path(__file__).parent / "odniesienie" / "przedzialy.json"
    plik.write_text(json.dumps({"numpy": np.__version__, "grupy": GRUPY, "zadania": zadania}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(zadania)} układów z {nr} wylosowanych, wyznaczalnych {sum(z['stopien'] == 0 for z in zadania)}, {plik.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()

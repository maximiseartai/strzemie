# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.6.0", "scikit-learn==1.10.0"]
# ///
"""Model drzewiasty (gradient boosting) jako punkt odniesienia dla prostych wzorów. Nie jest częścią programu.

Uczy się logarytmów wyników na zbiorze pokazowym i szacuje wyniki belek z kolejnych plików.
Użycie: gbr.py <wejścia> <wielkości> <pokazowy.csv> <cel.csv>...
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np
from sklearn.ensemble import GradientBoostingRegressor


def wczytaj(sciezka, kolumny):
    with open(sciezka, encoding="utf-8") as f:
        return np.array([[float(w[k]) for k in kolumny] for w in csv.DictReader(f)])


wejscia, wielkosci = sys.argv[1].split(","), sys.argv[2].split(",")
pokazowy, *cele = sys.argv[3:]
X, Y = np.log(wczytaj(pokazowy, wejscia)), wczytaj(pokazowy, wielkosci)
modele = []
for k in range(len(wielkosci)):
    znane = Y[:, k] > 0
    model = GradientBoostingRegressor(n_estimators=300, max_depth=4, learning_rate=0.06, subsample=0.7, random_state=0)
    modele.append(model.fit(X[znane], np.log(Y[znane, k])))

wynik = {}
for cel in cele:
    x = np.log(wczytaj(cel, wejscia))
    wynik[Path(cel).name] = np.column_stack([np.exp(m.predict(x)) for m in modele]).tolist()
json.dump(wynik, sys.stdout)

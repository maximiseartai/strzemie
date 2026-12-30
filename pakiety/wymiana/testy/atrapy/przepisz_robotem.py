"""Lista plików dla Robota na wejściu, na wyjściu to samo odczytane z atrapy Robota po zbudowaniu i policzeniu każdego modelu."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "windows"))
import strzemie_robot as most  # noqa: E402

robot = most.win32.gencache.EnsureDispatch("Robot.Application")
wynik = []
for dane in json.load(sys.stdin):
    most.pisz(robot, dane)
    wynik.append(most.czytaj(robot))
json.dump(wynik, sys.stdout)

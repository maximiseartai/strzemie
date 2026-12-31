"""Odkształcenie od siły poprzecznej w prętach PyNite, których sama biblioteka nie ma. Tylko przy zginaniu w pionie (dy, rz).

Macierz sztywności jest macierzą Timoszenki, a reakcje utwierdzenia przelicza się z tych samych obrotów końców belki swobodnej, które dał
Bernoulli: na nie siła poprzeczna nie wpływa, chyba że w pręcie stoi moment skupiony. Zwolnienia na końcach biblioteka zwija sama.
"""

from collections.abc import Iterator
from contextlib import contextmanager

import numpy as np
from Pynite import FEModel3D
from Pynite.Member3D import Member3D

ZGINANE = np.array([1, 5, 7, 11])
KAPPA = 5 / 6


@contextmanager
def ze_scinaniem() -> Iterator[None]:
    """W tym bloku pręty prostokątne uginają się też od siły poprzecznej. Obejmuje analizę i odczyt wyników."""
    k_bernoulliego, fer_bernoulliego = Member3D._ke_unc, Member3D._fer_unc

    def cechy(pret: Member3D) -> tuple[float, float, float]:
        return pret.L(), pret.material.E * pret.section.Iz, KAPPA * pret.material.G * pret.section.A

    def k(self: Member3D):
        wynik = k_bernoulliego(self)
        L, EI, GA = cechy(self)
        fi = 12 * EI / (GA * L * L)
        wynik[np.ix_(ZGINANE, ZGINANE)] = EI / (L**3 * (1 + fi)) * np.array([
            [12, 6 * L, -12, 6 * L], [6 * L, (4 + fi) * L * L, -6 * L, (2 - fi) * L * L],
            [-12, -6 * L, 12, -6 * L], [6 * L, (2 - fi) * L * L, -6 * L, (4 + fi) * L * L],
        ])
        return wynik

    def fer(self: Member3D, combo_name: str = 'Combo 1'):
        wynik = fer_bernoulliego(self, combo_name)
        L, EI, GA = cechy(self)
        fi = 12 * EI / (GA * L * L)
        konce = np.array([wynik[5, 0], wynik[11, 0]])
        swobodne = -np.linalg.solve(EI / L * np.array([[4, 2], [2, 4]]), konce)
        mnozniki = self.model.load_combos[combo_name].factors
        momenty = sum(mnozniki.get(o[3], 0) * o[1] for o in self.PtLoads if o[0] == 'Mz')
        nowe = -EI / (L * (1 + fi)) * np.array([[4 + fi, 2 - fi], [2 - fi, 4 + fi]]) @ (swobodne + momenty / (L * GA))
        zmiana = (nowe - konce).sum() / L
        wynik[5, 0], wynik[11, 0] = nowe
        wynik[1, 0] += zmiana
        wynik[7, 0] -= zmiana
        return wynik

    Member3D._ke_unc, Member3D._fer_unc = k, fer
    try:
        yield
    finally:
        Member3D._ke_unc, Member3D._fer_unc = k_bernoulliego, fer_bernoulliego


def ugiecie(m: FEModel3D, i: int, lx: np.ndarray, skoki: list[float]) -> np.ndarray:
    """Ugięcie pręta w dół, m: krzywizna M/EI i kąt V/GA całkowane od lewego węzła, z którym pręt jest połączony na sztywno."""
    q = m.members[f'M{i}']
    L, blisko = q.L(), 1e-9
    EI, GA = q.material.E * q.section.Iz, KAPPA * q.material.G * q.section.A
    t = np.unique(np.concatenate([np.linspace(0, L, 4001), lx, *[[s - blisko, s + blisko] for s in skoki if 0 < s < L]]))
    calka = lambda y: np.concatenate([[0], np.cumsum(np.diff(t) * (y[1:] + y[:-1]) / 2)])
    kappa = -q.moment_array('Mz', len(t), x_array=t)[1] / EI
    V = q.shear_array('Fy', len(t), x_array=t)[1]
    wezel = m.nodes[f'N{i}']
    obrot = -wezel.RZ['Combo 1'] - calka(kappa)
    return np.interp(lx, t, -wezel.DY['Combo 1'] + calka(obrot + V / GA))


def moze_byc_krotka(L: float, miejsca: list[float], h: float) -> bool:
    """Szerzej niż 5.3.1(3): o tym, która część jest tarczą, rozstrzyga porównanie."""
    xs = sorted({0.0, L, *miejsca})
    return any(b - a < 3 * h for a, b in zip(xs, xs[1:]))


def _sprawdz() -> None:
    """Dwa przęsła pod obciążeniem równym z wzoru zamkniętego, a moment skupiony w pręcie jak ten sam moment w węźle."""
    E, I, A = 3e7, 0.003, 0.15
    EI, GA = E * I, E / 2.4 * KAPPA * A

    def model(xs: list[float], utwierdzone: bool) -> FEModel3D:
        m = FEModel3D()
        m.add_material('E', E, E / 2.4, 0.2, 0.0)
        m.add_section('S', A, I, I, 1e-3)
        for i, x in enumerate(xs):
            skrajny = i in (0, len(xs) - 1)
            m.add_node(f'N{i}', x, 0, 0)
            m.def_support(f'N{i}', i == 0, skrajny or not utwierdzone, True, True, True, utwierdzone and skrajny)
        for i in range(len(xs) - 1):
            m.add_member(f'M{i}', f'N{i}', f'N{i + 1}', 'E', 'S')
        return m

    L, q, C = 1.2, 100.0, 50.0
    with ze_scinaniem():
        m = model([0, L, 2 * L], False)
        for i in range(2):
            m.add_member_dist_load(f'M{i}', 'Fy', -q, -q)
        m.analyze_linear(check_stability=False)
        assert abs(abs(float(m.members['M0'].moment('Mz', L))) / (q * L * L / 8 / (1 + 3 * EI / (GA * L * L))) - 1) < 1e-9
        wPrecie, wWezle = model([0, L], True), model([0, 0.4 * L, L], True)
        wPrecie.add_member_pt_load('M0', 'Mz', C, 0.4 * L)
        wWezle.add_node_load('N1', 'MZ', C)
        for w in (wPrecie, wWezle):
            w.analyze_linear(check_stability=False)
        assert abs(float(wPrecie.members['M0'].moment('Mz', 0)) - float(wWezle.members['M0'].moment('Mz', 0))) < 1e-6 * C


_sprawdz()

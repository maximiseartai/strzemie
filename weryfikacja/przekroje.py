"""Przekrój żelbetowy z dwóch bibliotek: structuralcodes (sc) i concreteproperties (cp).

Każde domyślne założenie biblioteki, które zmienia wynik, jest tu ustawione jawnie:
- f_cd: podajemy gotową wartość z α_cc i γ_C projektu. Domyślnie sc ma γ_C = 1,5 i α_cc = 1,0, a cp nie zna współczynników.
- beton: parabola z prostokątem (3.17), ε_c2, ε_cu2 i n ze wzorów tabl. 3.1.
- stal: gałąź pozioma bez granicy odkształcenia, 3.2.7(2)b. W sc `eps_su=None` NIE znaczy "bez granicy", tylko 2·ε_yd,
  a gotowy materiał EC2 z sc ma gałąź wznoszącą i 0,9·ε_uk. Dlatego podajemy ε = 1,0.
- cp w `ultimate_bending_capacity` nigdy nie sprawdza zerwania pręta, więc nie nadaje się do gałęzi z ε_ud.
- cp przybliża parabolę łamaną o 10 odcinkach, tu 20.
- beton w miejscu pręta: cp go wycina (netto), sc zostawia (brutto). W sc liczymy obie wersje.
- E_c do przekroju zarysowanego: sc bierze styczną wykresu w zerze (dla paraboli 2·f_cd/ε_c2, nie E_cm), więc podajemy
  osobny, liniowy materiał.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from functools import cached_property

import concreteproperties as cp
import numpy as np
from concreteproperties import stress_strain_profile as ssp
from concreteproperties.results import MomentCurvatureResults
from scipy.optimize import newton
from sectionproperties.pre import Geometry
from shapely import Polygon
from structuralcodes.codes import ec2_2004 as ec
from structuralcodes.geometry import CompoundGeometry, PointGeometry, SurfaceGeometry
from structuralcodes.materials.basic import ElasticMaterial, GenericMaterial
from structuralcodes.materials.constitutive_laws import ElasticPlastic, Parallel, ParabolaRectangle
from structuralcodes.sections import BeamSection, calculate_elastic_cracked_properties

from geometria import ES, Ksztalt, Pret

BEZ_GRANICY = 1.0
PUNKTY_PARABOLI = 20
# Błąd structuralcodes 0.8.0: gdy oś obojętna trafia dokładnie w poziomą krawędź wielokąta (np. spód półki), siła w betonie
# wychodzi 0 i szukanie równowagi pada. Przesunięcie krawędzi o 1e-7 mm usuwa trafienie i nie zmienia wyniku.
ODSUNIECIE = 1.23e-7
KAT = {'dol': 0.0, 'gora': math.pi}


@dataclass(frozen=True)
class Materialy:
    fck: float
    fcd: float
    fyd: float
    k: float
    eps_uk: float

    @property
    def eps_c2(self) -> float:
        # Dla C90/105 wzór daje ε_c2 o 0,02% większe od ε_cu2, a wykres musi rosnąć.
        return min(ec.eps_c2(self.fck), self.eps_cu2)

    @property
    def eps_cu2(self) -> float:
        return ec.eps_cu2(self.fck)

    @property
    def n(self) -> float:
        return ec.n_parabolic_rectangular(self.fck)

    @property
    def Ecm(self) -> float:
        return ec.Ecm(ec.fcm(self.fck))

    @property
    def fctm(self) -> float:
        return ec.fctm(self.fck)


@dataclass(frozen=True)
class PrzekrojSc:
    k: Ksztalt
    prety: tuple[Pret, ...]
    m: Materialy

    @cached_property
    def _beton(self) -> ParabolaRectangle:
        return ParabolaRectangle(self.m.fcd, self.m.eps_c2, self.m.eps_cu2, self.m.n)

    def _sekcja(self, beton, stal) -> BeamSection:
        """`stal(pret)` zwraca materiał pręta."""
        geo = [SurfaceGeometry(Polygon([(z, y + ODSUNIECIE) for z, y in self.k.wielokat]), beton, concrete=True)]
        geo += [PointGeometry((p.z, p.y), p.fi, stal(p)) for p in self.prety]
        return BeamSection(CompoundGeometry(geo))

    def _obliczeniowa(self, netto: bool, wzmocnienie: bool = False) -> BeamSection:
        if wzmocnienie:
            eps_y = self.m.fyd / ES
            stal = ElasticPlastic(ES, self.m.fyd, (self.m.k - 1) * self.m.fyd / (self.m.eps_uk - eps_y), 0.9 * self.m.eps_uk)
        else:
            stal = ElasticPlastic(ES, self.m.fyd, 0.0, BEZ_GRANICY)
        granica = stal.get_ultimate_strain()
        prawo = Parallel([stal, self._beton], [1, -1], eps_u=granica) if netto else stal
        mat = GenericMaterial(density=7850, constitutive_law=prawo)
        return self._sekcja(GenericMaterial(density=2500, constitutive_law=self._beton), lambda _: mat)

    def nosnosc(self, strona: str, netto: bool, wzmocnienie: bool = False) -> dict:
        r = self._obliczeniowa(netto, wzmocnienie).section_calculator.calculate_bending_strength(theta=KAT[strona])
        y0 = -r.eps_a / r.chi_y
        return {'MRd': abs(r.m_y) / 1e6, 'x': self.k.h - y0 if strona == 'dol' else y0, 'krzywizna': abs(r.chi_y) * 1000}

    def krzywa(self, strona: str, krzywizny: list[float], netto: bool) -> tuple[list[float], list[float]]:
        """Momenty [kNm] przy zadanych krzywiznach [1/m] i odkształcenia włókna ściskanego. Beton rozciągany pominięty."""
        r = self._obliczeniowa(netto).section_calculator.calculate_moment_curvature(
            theta=KAT[strona], chi=-np.array(krzywizny) / 1000)
        # Odkształcenie skrajne podajemy przy ściskaniu dodatnie. sc opisuje płaszczyznę odkształceń od y = 0.
        eps = [-(float(e) - (k / 1000 * self.k.h if strona == 'dol' else 0.0)) for e, k in zip(r.eps_a, krzywizny)]
        return [abs(float(v)) / 1e6 for v in r.m_y], eps

    def _sprezysta(self, Ec: float, netto_w) -> BeamSection:
        beton = ElasticMaterial(Ec, 2500)
        pelna, netto = ElasticMaterial(ES, 7850), ElasticMaterial(ES - Ec, 7850)
        return self._sekcja(beton, lambda p: netto if netto_w(p.y) else pelna)

    def faza1(self, Ec: float) -> tuple[float, float]:
        """(E·I przekroju sprowadzonego netto [Nmm²], położenie środka od spodu)."""
        g = self._sprezysta(Ec, lambda _: True).gross_properties
        # E·I liczymy względem środka sprężystego, a sc podaje środek ważony masą. Stąd własne przesunięcie osi.
        ys = g.e_sy / g.ea
        return g.e_iyy - g.ea * ys**2, ys

    def faza2(self, strona: str, Ec: float, netto: bool) -> tuple[float, float]:
        """(E·I zarysowanego [Nmm²], wysokość strefy ściskanej x)."""
        y0 = -math.inf if strona == 'dol' else math.inf
        for _ in range(20):
            w_betonie = (lambda y: y > y0) if strona == 'dol' else (lambda y: y < y0)
            s = self._sprezysta(Ec, w_betonie if netto and math.isfinite(y0) else lambda _: False)
            g = calculate_elastic_cracked_properties(s, theta=KAT[strona])
            nowe = g.e_sy / g.ea
            if abs(nowe - y0) < 1e-9:
                break
            y0 = nowe
        return g.e_iyy - g.ea * y0**2, self.k.h - y0 if strona == 'dol' else y0


@dataclass(frozen=True)
class PrzekrojCp:
    k: Ksztalt
    prety: tuple[Pret, ...]
    m: Materialy

    def _sekcja(self, Ec: float) -> cp.ConcreteSection:
        m = self.m
        # Dla C90/105 ε_c2 = ε_cu2, a cp interpoluje wykres i dwa równe odkształcenia dają NaN.
        eps_c2 = min(m.eps_c2, m.eps_cu2 * (1 - 1e-5))
        parabola = ssp.EurocodeParabolicUltimate(
            compressive_strength=m.fcd, compressive_strain=eps_c2, ultimate_strain=m.eps_cu2, n=m.n, n_points=PUNKTY_PARABOLI)
        # Ten sam wykres obliczeniowy służy krzywej M-κ. Przekrój zarysowany używa tylko `elastic_modulus`.
        robocza = ssp.ConcreteServiceProfile(strains=[-1.0, *parabola.strains[1:]], stresses=list(parabola.stresses),
                                             ultimate_strain=m.eps_cu2)
        robocza.elastic_modulus = Ec
        beton = cp.Concrete(name='beton', density=2.5e-6, stress_strain_profile=robocza, ultimate_stress_strain_profile=parabola,
                            flexural_tensile_strength=m.fctm, colour='grey')
        stal = cp.SteelBar(name='stal', density=7.85e-6, colour='red',
                           stress_strain_profile=ssp.SteelElasticPlastic(m.fyd, ES, BEZ_GRANICY))
        geo = Geometry(Polygon(self.k.wielokat), material=beton)
        for p in self.prety:
            geo = cp.add_bar(geo, p.As, stal, p.z, p.y, n=16)
        return cp.ConcreteSection(geo)

    @cached_property
    def krotkotrwala(self) -> cp.ConcreteSection:
        return self._sekcja(self.m.Ecm)

    def nosnosc(self, strona: str) -> dict:
        r = self.krotkotrwala.ultimate_bending_capacity(theta=KAT[strona])
        return {'MRd': abs(r.m_x) / 1e6, 'x': float(r.d_n), 'krzywizna': self.m.eps_cu2 / r.d_n * 1000}

    def krzywa(self, strona: str, krzywizny: list[float], start: list[float]) -> list[float]:
        """`start` to przybliżone odkształcenia skrajne. Równowagę cp znajduje samo, metodą siecznych.

        Nie szukamy jej bisekcją od zera: przy ε = 0 pas betonu ma zerową wysokość i siatkownik Triangle kończy proces błędem segmentacji.
        """
        wynik = []
        for kappa, eps in zip(krzywizny, start):
            mk = MomentCurvatureResults(default_units=self.krotkotrwala.default_units, theta=KAT[strona], n_target=0)
            newton(self.krotkotrwala.service_normal_force_convergence, eps * 1.002, x1=eps * 0.998, args=(kappa / 1000, mk), tol=1e-9)
            assert abs(mk._n_i) < 50, f'brak równowagi: N = {mk._n_i} N'
            wynik.append(abs(float(mk._m_x_i)) / 1e6)
        return wynik

    def faza2(self, strona: str, Ec: float) -> tuple[float, float]:
        s = self.krotkotrwala if Ec == self.m.Ecm else self._sekcja(Ec)
        c = s.calculate_cracked_properties(theta=KAT[strona])
        return float(c.e_iuu_cr), float(c.d_nc)

    def moment_rysujacy(self, strona: str) -> float:
        return float(self.krotkotrwala.calculate_cracking_moment(theta=KAT[strona])) / 1e6


def naprezenia(EI: float, x: float, M: float, strona: str, h: float, Ec: float, prety: list[Pret]) -> dict:
    """Naprężenia [MPa] w przekroju zarysowanym z własności E·I i x podanych przez bibliotekę. Rozciąganie dodatnie."""
    krzywizna = abs(M) * 1e6 / EI
    od_osi = (lambda y: (h - x) - y) if strona == 'dol' else (lambda y: y - x)
    grupy = {p.grupa: ES * krzywizna * od_osi(p.y) for p in prety}
    return {'betonSkrajny': -Ec * krzywizna * x, 'prety': {str(g): s for g, s in sorted(grupy.items())}}

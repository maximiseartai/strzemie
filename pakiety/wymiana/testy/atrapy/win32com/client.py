"""Atrapa pywin32 i RobotOM do sprawdzania mostu bez Windows i bez Robota.

Zna tylko metody, właściwości i stałe, które występują w otwartych źródłach wymienionych w `znane-stale.txt`, i liczy ramę własnym solverem
z `rama.py`. Dowodzi, że most i tłumacz są spójne z opisem API. Nie dowodzi, że prawdziwy Robot zachowuje się tak, jak go opisano.
"""
import math
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from rama import Rama  # noqa: E402

ZNANE = [w.strip() for w in open(os.path.join(os.path.dirname(__file__), "..", "znane-stale.txt"), encoding="utf-8") if w.startswith("I_")]
KIERUNKI = ("UX", "UY", "UZ", "RX", "RY", "RZ")
SPREZYNY = ("KX", "KY", "KZ", "HX", "HY", "HZ")


class Stale:
    def __getattr__(self, nazwa):
        if nazwa not in ZNANE:
            raise AttributeError("RobotOM nie ma stałej " + nazwa)
        return ZNANE.index(nazwa) + 1000


constants = Stale()
c = constants


def CastTo(obiekt, interfejs):
    if not re.match(r"IRobot[A-Z]\w+$", interfejs):
        raise ValueError(interfejs)
    return obiekt


class Obiekt:
    """Przyjmuje tylko pola, które ma od początku, tak jak obiekt COM."""

    def __init__(self, **pola):
        self.__dict__.update(pola)

    def __setattr__(self, nazwa, wartosc):
        if nazwa not in self.__dict__:
            raise AttributeError("%s nie ma pola %s" % (type(self).__name__, nazwa))
        self.__dict__[nazwa] = wartosc


class Kolekcja:
    def __init__(self, lista):
        self.lista = lista

    Count = property(lambda self: len(self.lista))

    def Get(self, i):
        if not 1 <= i <= len(self.lista):
            raise IndexError("Kolekcje RobotOM liczą od 1.")
        return self.lista[i - 1]


class Wybor(Kolekcja):
    def __init__(self, serwer):
        super().__init__([])
        self.serwer = serwer

    def FromText(self, tekst):
        self.lista = sorted(self.serwer.rzeczy) if tekst == "all" else [int(n) for n in tekst.split()]


class ZEtykietami(Obiekt):
    def SetLabel(self, rodzaj, nazwa):
        self.etykiety[rodzaj] = nazwa

    def HasLabel(self, rodzaj):
        return -1 if rodzaj in self.etykiety else 0

    def GetLabelName(self, rodzaj):
        return self.etykiety[rodzaj]


class Serwer:
    def __init__(self):
        self.rzeczy = {}

    def GetAll(self):
        return Kolekcja([self.rzeczy[k] for k in sorted(self.rzeczy)])

    def Get(self, nr):
        return self.rzeczy[nr]


class Wezly(Serwer):
    def Create(self, nr, x, y, z):
        self.rzeczy[nr] = ZEtykietami(Number=nr, X=x, Y=y, Z=z, etykiety={})


class Prety(Serwer):
    def Create(self, nr, od, dokad):
        self.rzeczy[nr] = ZEtykietami(Number=nr, StartNode=od, EndNode=dokad, Gamma=0.0, TrussBar=False, etykiety={})


class Wartosci:
    """Dane czytane przez GetValue i SetValue ze stałymi z podanym początkiem nazwy."""

    def __init__(self, *poczatki):
        self.dozwolone = {getattr(c, n) for n in ZNANE if n.startswith(poczatki)}
        self.v = {}

    def SetValue(self, k, v):
        if k not in self.dozwolone:
            raise ValueError("Ten rekord nie ma takiej wartości.")
        self.v[k] = float(v)

    def GetValue(self, k):
        if k not in self.dozwolone:
            raise ValueError("Ten rekord nie ma takiej wartości.")
        return self.v.get(k, 0.0)

    def __call__(self, nazwa):
        return self.GetValue(getattr(c, nazwa))


class Przekroj(Obiekt):
    def __init__(self):
        super().__init__(MaterialName="", ShapeType=0, liczby=Wartosci("I_BSDV_"), Concrete=Wartosci("I_BSCDV_"))

    IsConcrete = property(lambda self: self.ShapeType in (c.I_BSST_CONCR_BEAM_RECT, c.I_BSST_CONCR_BEAM_T))

    def SetValue(self, k, v):
        self.liczby.SetValue(k, v)

    def GetValue(self, k):
        return self.liczby.GetValue(k)

    def CalcNonstdGeometry(self):
        b = self.Concrete
        if self.ShapeType == c.I_BSST_CONCR_BEAM_RECT:
            pasy = [(b("I_BSCDV_BEAM_B"), b("I_BSCDV_BEAM_H"), 0.0)]
        else:
            h, hf = b("I_BSCDV_BEAM_T_H"), b("I_BSCDV_BEAM_T_HF")
            pasy = [(b("I_BSCDV_BEAM_T_B"), h - hf, 0.0), (b("I_BSCDV_BEAM_T_BF"), hf, h - hf)]
        A = sum(s * w for s, w, _ in pasy)
        yc = sum(s * w * (y + w / 2) for s, w, y in pasy) / A
        dluzszy_krotszy = [(max(s, w), min(s, w)) for s, w, _ in pasy]
        for n, v in (("AX", A), ("IY", sum(s * w ** 3 / 12 + s * w * (y + w / 2 - yc) ** 2 for s, w, y in pasy)), ("IZ", sum(w * s ** 3 / 12 for s, w, _ in pasy)),
                     ("IX", sum(a * d ** 3 * (1 / 3 - 0.21 * d / a) for a, d in dluzszy_krotszy))):
            self.SetValue(getattr(c, "I_BSDV_" + n), v)


class DanePodpory(Obiekt):
    def __init__(self):
        super().__init__(Alpha=0.0, Beta=0.0, Gamma=0.0, **{k: 0 for k in KIERUNKI}, **{k: 0.0 for k in SPREZYNY})

    def GetOneDir(self, kierunek):
        return c.I_NSODFT_NONE


class DaneZwolnienia(Obiekt):
    def __init__(self):
        koniec = lambda: Obiekt(**{k: c.I_BERV_NONE for k in KIERUNKI}, **{k: 0.0 for k in SPREZYNY})
        super().__init__(StartNode=koniec(), EndNode=koniec())


class Etykiety:
    def __init__(self):
        self.rzeczy = {}

    def Create(self, rodzaj, nazwa):
        dane = {c.I_LT_MATERIAL: lambda: Obiekt(E=0.0, NU=0.0, Kirchoff=0.0, RO=0.0, LX=0.0), c.I_LT_SUPPORT: DanePodpory, c.I_LT_BAR_SECTION: Przekroj, c.I_LT_BAR_RELEASE: DaneZwolnienia}[rodzaj]()
        return Obiekt(Name=nazwa, Data=dane, rodzaj=rodzaj)

    def Store(self, e):
        self.rzeczy[e.rodzaj, e.Name] = e

    def Get(self, rodzaj, nazwa):
        return self.rzeczy[rodzaj, nazwa]


POCZATKI_REKORDOW = {
    "I_LRT_DEAD": ("I_DRV_",), "I_LRT_NODE_FORCE": ("I_NFRV_",), "I_LRT_NODE_DISPLACEMENT": ("I_NDRV_",), "I_LRT_BAR_UNIFORM": ("I_BURV_", "I_URV_"),
    "I_LRT_BAR_FORCE_CONCENTRATED": ("I_BFCRV_",), "I_LRT_BAR_TRAPEZOIDALE": ("I_BTRV_",), "I_LRT_BAR_THERMAL": ("I_BTRV_",), "I_LRT_BAR_MOMENT_DISTRIBUTED": ("I_BMDRV_", "I_URV_"),
}


class Rekordy(Kolekcja):
    def __init__(self, konstrukcja):
        super().__init__([])
        self.konstrukcja = konstrukcja

    def New(self, typ):
        nazwa = next(n for n in POCZATKI_REKORDOW if getattr(c, n) == typ)
        r = Wartosci(*POCZATKI_REKORDOW[nazwa])
        r.nazwa, r.Type, r.Objects = nazwa, typ, Wybor(self.konstrukcja.Nodes if "NODE" in nazwa else self.konstrukcja.Bars)
        self.lista.append(r)
        return len(self.lista)


class Skladniki(Kolekcja):
    def New(self, nr, mnoznik):
        self.lista.append(Obiekt(CaseNumber=nr, Factor=mnoznik))


class Przypadki(Serwer):
    def __init__(self, konstrukcja):
        super().__init__()
        self.konstrukcja = konstrukcja

    def CreateSimple(self, nr, nazwa, natura, analiza):
        assert analiza == c.I_CAT_STATIC_LINEAR
        self.rzeczy[nr] = Obiekt(Number=nr, Name=nazwa, Nature=natura, Type=c.I_CT_SIMPLE, Records=Rekordy(self.konstrukcja))
        return self.rzeczy[nr]

    def CreateCombination(self, nr, nazwa, rodzaj, natura, analiza):
        self.rzeczy[nr] = Obiekt(Number=nr, Name=nazwa, Nature=natura, Type=c.I_CT_COMBINATION, CaseFactors=Skladniki([]))
        return self.rzeczy[nr]


class Sily:
    def __init__(self, robot):
        self.robot = robot

    def Value(self, pret, przypadek, polozenie):
        assert 0 <= polozenie <= 1
        r = self.robot.rama
        q = self.robot.Project.Structure.Cases.Get(przypadek)
        skladniki = [(f.CaseNumber, f.Factor) for f in q.CaseFactors.lista] if q.Type == c.I_CT_COMBINATION else [(przypadek, 1.0)]
        f = [0.0] * 6
        for nr, m in skladniki:
            f = [a + m * b for a, b in zip(f, r.w_przekroju(pret, nr, polozenie * r.prety[pret].L))]
        return Obiekt(**dict(zip(("FX", "FY", "FZ", "MX", "MY", "MZ"), f)))


class Robot:
    def __init__(self):
        self.rama = None
        self.Visible = self.Interactive = self.UserControl = False
        self.Project = Obiekt(Name="", Type=None, Structure=None, New=self.nowy, CalcEngine=Obiekt(Calculate=self.licz))

    def nowy(self, typ):
        s = Obiekt(Nodes=Wezly(), Bars=Prety(), Labels=Etykiety(), Cases=None, Results=Obiekt(Available=False, Bars=Obiekt(Forces=Sily(self))))
        s.Cases = Przypadki(s)
        self.Project.Type, self.Project.Structure = typ, s

    def licz(self):
        s = self.Project.Structure
        r = Rama({w.Number: (w.X, w.Y, w.Z) for w in s.Nodes.GetAll().lista}, (1, 3, 5) if self.Project.Type == c.I_PT_FRAME_2D else ())
        for w in s.Nodes.GetAll().lista:
            if w.HasLabel(c.I_LT_SUPPORT):
                d = s.Labels.Get(c.I_LT_SUPPORT, w.GetLabelName(c.I_LT_SUPPORT)).Data
                assert (d.Alpha, d.Beta, d.Gamma) == (0, 0, 0), "Atrapa nie zna podpór obróconych."
                r.podpora(w.Number, [bool(getattr(d, k)) for k in KIERUNKI], [getattr(d, k) for k in SPREZYNY])
        materialy = {}
        for b in s.Bars.GetAll().lista:
            m = s.Labels.Get(c.I_LT_MATERIAL, b.GetLabelName(c.I_LT_MATERIAL)).Data
            p = s.Labels.Get(c.I_LT_BAR_SECTION, b.GetLabelName(c.I_LT_BAR_SECTION)).Data
            wolne, sprezyny = [False] * 12, [0.0] * 12
            if b.HasLabel(c.I_LT_BAR_RELEASE):
                z = s.Labels.Get(c.I_LT_BAR_RELEASE, b.GetLabelName(c.I_LT_BAR_RELEASE)).Data
                for k, koniec in enumerate((z.StartNode, z.EndNode)):
                    for i in range(6):
                        stan = getattr(koniec, KIERUNKI[i])
                        wolne[6 * k + i] = stan != c.I_BERV_NONE
                        sprezyny[6 * k + i] = getattr(koniec, SPREZYNY[i]) if stan == c.I_BERV_ELASTIC else 0.0
            if b.TrussBar:
                for i in (3, 4, 5, 9, 10, 11):
                    wolne[i] = True
                # Pręt kratownicy nie ma czym przenieść skręcania, więc jeden koniec trzyma je tylko po to, żeby macierz nie była osobliwa.
                wolne[3] = False
            a, z2 = r.wezly[b.StartNode], r.wezly[b.EndNode]
            pret = r.pret(b.Number, b.StartNode, b.EndNode, gora(a, z2, b.Gamma), (m.E, m.Kirchoff, *(p.GetValue(getattr(c, "I_BSDV_" + k)) for k in ("AX", "IX", "IY", "IZ"))), wolne, sprezyny, m.LX)
            materialy[b.Number] = m.RO * p.GetValue(c.I_BSDV_AX)
            assert pret.L > 0
        proste = [q for q in s.Cases.GetAll().lista if q.Type == c.I_CT_SIMPLE]
        for q in proste:
            for rek in q.Records.lista:
                obciaz(r, q.Number, rek, materialy)
        r.licz([q.Number for q in proste])
        self.rama = r
        s.Results.Available = True


def gora(a, b, gamma):
    """Kierunek osi z pręta. W pręcie pionowym oś y pokrywa się z Y układu, więc z patrzy w −X, gdy pręt idzie w górę, a w +X, gdy w dół."""
    d = [q - p for p, q in zip(a, b)]
    L = math.sqrt(sum(v * v for v in d))
    x = [v / L for v in d]
    z = [-math.copysign(1, x[2]), 0.0, 0.0] if math.hypot(d[0], d[1]) < 1e-3 * L else [0.0, 0.0, 1.0]
    rzut = sum(p * q for p, q in zip(x, z))
    z = [q - rzut * p for p, q in zip(x, z)]
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
    k, s = math.cos(math.radians(gamma)), math.sin(math.radians(gamma))
    # Obrót prawoskrętny wokół x prowadzi z w stronę −y.
    return [k * p - s * q for p, q in zip(z, y)]


def obciaz(r, nr, rek, ciezary):
    obiekty = rek.Objects.lista
    if rek.nazwa == "I_LRT_DEAD":
        for n in (sorted(r.prety) if rek("I_DRV_ENTIRE_STRUCTURE") else obiekty):
            q = [rek(k) * rek("I_DRV_COEFF") * ciezary[n] for k in ("I_DRV_X", "I_DRV_Y", "I_DRV_Z")]
            p = r.prety[n]
            f = w_precie(p, q) + [0.0] * 3
            p.ciagle.setdefault(nr, []).append((0.0, p.L, f, f))
        return
    for n in obiekty:
        if rek.nazwa == "I_LRT_NODE_FORCE":
            f = [rek("I_NFRV_" + k) for k in ("FX", "FY", "FZ", "CX", "CY", "CZ")]
            r.sily[n, nr] = [a + b for a, b in zip(r.sily.get((n, nr), [0.0] * 6), f)]
            continue
        if rek.nazwa == "I_LRT_NODE_DISPLACEMENT":
            r.ruchy[n, nr] = [a + rek("I_NDRV_" + k) for a, k in zip(r.ruchy.get((n, nr), [0.0] * 6), KIERUNKI)]
            continue
        p = r.prety[n]
        if rek.nazwa == "I_LRT_BAR_THERMAL":
            assert rek("I_BTRV_TY") == rek("I_BTRV_TZ") == 0
            p.dT[nr] = p.dT.get(nr, 0.0) + rek("I_BTRV_TX")
        elif rek.nazwa == "I_LRT_BAR_UNIFORM":
            assert not rek("I_URV_PROJECTED")
            q = [rek("I_BURV_P" + k) for k in "XYZ"]
            f = (q if rek("I_URV_LOCAL_SYSTEM") else w_precie(p, q)) + [0.0] * 3
            p.ciagle.setdefault(nr, []).append((0.0, p.L, f, f))
        elif rek.nazwa == "I_LRT_BAR_TRAPEZOIDALE":
            assert not rek("I_BTRV_PROJECTION")
            q1, q2 = ([rek("I_BTRV_P%s%d" % (k, i)) for k in "XYZ"] for i in (1, 2))
            if not rek("I_BTRV_LOCAL"):
                q1, q2 = w_precie(p, q1), w_precie(p, q2)
            m = p.L if rek("I_BTRV_RELATIVE") else 1.0
            p.ciagle.setdefault(nr, []).append((m * rek("I_BTRV_X1"), m * rek("I_BTRV_X2"), q1 + [0.0] * 3, q2 + [0.0] * 3))
        else:
            assert rek.nazwa == "I_LRT_BAR_FORCE_CONCENTRATED", rek.nazwa
            f, m = [rek("I_BFCRV_F" + k) for k in "XYZ"], [rek("I_BFCRV_C" + k) for k in "XYZ"]
            if not rek("I_BFCRV_LOC"):
                f, m = w_precie(p, f), w_precie(p, m)
            p.skupione.setdefault(nr, []).append((rek("I_BFCRV_X") * (p.L if rek("I_BFCRV_REL") else 1.0), f + m))


def w_precie(p, v):
    return [sum(a * b for a, b in zip(os_, v)) for os_ in p.osie]


otwarty = Robot()


class gencache:
    @staticmethod
    def EnsureDispatch(program):
        assert program == "Robot.Application"
        return otwarty

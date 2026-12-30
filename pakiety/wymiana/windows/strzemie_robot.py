"""Most między Autodesk Robot Structural Analysis a Strzemieniem.

    python strzemie_robot.py czytaj model.json    otwarty w Robocie model i siły -> plik
    python strzemie_robot.py pisz   model.json    plik -> nowy model w Robocie, od razu policzony

Potrzebuje Windows, zainstalowanego Robota i pakietu pywin32. Niczego nie wysyła do sieci. Przy czytaniu nie zmienia modelu.

Skrypt tylko przepisuje: jednostki (N, m, rad), osie i znaki zostają takie jak w Robocie. Tłumaczy je Strzemię.
Nazwy stałych i metod: Robot API Getting Started Guide oraz otwarte projekty BHoM/Robot_Toolkit i pyrobotstructural.
"""
import json
import sys

import win32com.client as win32

KIERUNKI = ("UX", "UY", "UZ", "RX", "RY", "RZ")
SPREZYNY = ("KX", "KY", "KZ", "HX", "HY", "HZ")
SILY = ("FX", "FY", "FZ", "MX", "MY", "MZ")
CECHY = {"AX": "I_BSDV_AX", "IX": "I_BSDV_IX", "IY": "I_BSDV_IY", "IZ": "I_BSDV_IZ"}
NATURY = ("I_CN_PERMANENT", "I_CN_EXPLOATATION", "I_CN_WIND", "I_CN_SNOW", "I_CN_TEMPERATURE", "I_CN_ACCIDENTAL", "I_CN_SEISMIC")
ZWOLNIENIA = ("I_BERV_NONE", "I_BERV_STD", "I_BERV_ELASTIC", "I_BERV_PLUS", "I_BERV_MINUS", "I_BERV_NONLINEAR",
              "I_BERV_ELASTIC_PLUS", "I_BERV_ELASTIC_MINUS", "I_BERV_ELASTIC_REDUCED", "I_BERV_ELASTIC_REDUCED_PLUS", "I_BERV_ELASTIC_REDUCED_MINUS")
# Co czytamy z rekordu każdego rodzaju obciążenia. Innych rodzajów nie rozumiemy, więc zapisujemy samą ich nazwę.
REKORDY = {
    "I_LRT_DEAD": ("I_DRV_X", "I_DRV_Y", "I_DRV_Z", "I_DRV_COEFF", "I_DRV_ENTIRE_STRUCTURE"),
    "I_LRT_NODE_FORCE": ("I_NFRV_FX", "I_NFRV_FY", "I_NFRV_FZ", "I_NFRV_CX", "I_NFRV_CY", "I_NFRV_CZ"),
    "I_LRT_NODE_DISPLACEMENT": ("I_NDRV_UX", "I_NDRV_UY", "I_NDRV_UZ", "I_NDRV_RX", "I_NDRV_RY", "I_NDRV_RZ"),
    "I_LRT_BAR_UNIFORM": ("I_BURV_PX", "I_BURV_PY", "I_BURV_PZ", "I_URV_LOCAL_SYSTEM", "I_URV_PROJECTED"),
    "I_LRT_BAR_FORCE_CONCENTRATED": ("I_BFCRV_FX", "I_BFCRV_FY", "I_BFCRV_FZ", "I_BFCRV_CX", "I_BFCRV_CY", "I_BFCRV_CZ",
                                     "I_BFCRV_X", "I_BFCRV_REL", "I_BFCRV_LOC"),
    "I_LRT_BAR_TRAPEZOIDALE": ("I_BTRV_PX1", "I_BTRV_PY1", "I_BTRV_PZ1", "I_BTRV_X1", "I_BTRV_PX2", "I_BTRV_PY2", "I_BTRV_PZ2",
                               "I_BTRV_X2", "I_BTRV_RELATIVE", "I_BTRV_LOCAL", "I_BTRV_PROJECTION"),
    "I_LRT_BAR_THERMAL": ("I_BTRV_TX", "I_BTRV_TY", "I_BTRV_TZ"),
}
NIEZNANE_REKORDY = ("I_LRT_UNIFORM", "I_LRT_IN_CONTOUR", "I_LRT_BAR_DILATATION", "I_LRT_BAR_MOMENT_DISTRIBUTED", "I_LRT_NODE_VELOCITY", "I_LRT_NODE_ACCELERATION")
PUNKTY = 10


def jako(obiekt, interfejs):
    """pywin32 oddaje niektóre obiekty bez typu. Rzutowanie odsłania ich właściwości."""
    try:
        return win32.CastTo(obiekt, interfejs)
    except (AttributeError, TypeError, ValueError):
        return obiekt


def stala(nazwa):
    return getattr(win32.constants, nazwa)


def nazwa_stalej(wartosc, nazwy):
    return next((n for n in nazwy if stala(n) == wartosc), None)


def wszystkie(kolekcja):
    return [kolekcja.Get(i) for i in range(1, kolekcja.Count + 1)]


def etykieta(obiekt, rodzaj):
    return obiekt.GetLabelName(rodzaj) if obiekt.HasLabel(rodzaj) else None


def dane_etykiety(konstrukcja, rodzaj, nazwa, interfejs):
    return jako(konstrukcja.Labels.Get(rodzaj, nazwa).Data, interfejs)


# --- Robot -> plik ---

def czytaj(robot):
    projekt = robot.Project
    s = projekt.Structure
    plaska = projekt.Type in (stala("I_PT_FRAME_2D"), getattr(win32.constants, "I_PT_TRUSS_2D", None))
    wezly = [{"nr": w.Number, "x": w.X, "y": w.Y, "z": w.Z, "podpora": etykieta(w, stala("I_LT_SUPPORT"))}
             for w in (jako(q, "IRobotNode") for q in wszystkie(s.Nodes.GetAll()))]
    prety = []
    for q in wszystkie(s.Bars.GetAll()):
        b = jako(q, "IRobotBar")
        prety.append({"nr": b.Number, "od": b.StartNode, "do": b.EndNode, "gamma": b.Gamma, "kratownica": bool(b.TrussBar),
                      "przekroj": etykieta(b, stala("I_LT_BAR_SECTION")), "material": etykieta(b, stala("I_LT_MATERIAL")),
                      "zwolnienie": etykieta(b, stala("I_LT_BAR_RELEASE"))})
    przekroje = [czytaj_przekroj(s, n) for n in bez_powtorzen(p["przekroj"] for p in prety)]
    materialy_przekrojow = {p["nazwa"]: p["material"] for p in przekroje}
    for p in prety:
        p["material"] = p["material"] or materialy_przekrojow.get(p["przekroj"])
    przypadki, kombinacje = [], []
    for q in wszystkie(s.Cases.GetAll()):
        if q.Type == stala("I_CT_SIMPLE"):
            c = jako(q, "IRobotSimpleCase")
            przypadki.append({"nr": c.Number, "nazwa": c.Name, "natura": nazwa_stalej(c.Nature, NATURY), "rekordy": [czytaj_rekord(r) for r in wszystkie(c.Records)]})
        elif q.Type == stala("I_CT_COMBINATION"):
            c = jako(q, "IRobotCaseCombination")
            kombinacje.append({"nr": c.Number, "nazwa": c.Name, "skladniki": [[f.CaseNumber, f.Factor] for f in wszystkie(c.CaseFactors)]})
    return {
        "rodzaj": "robot", "wersja": 1, "nazwa": projekt.Name or "Model z Robota", "plaska": plaska, "wezly": wezly, "prety": prety, "przekroje": przekroje,
        "podpory": [czytaj_podpore(s, n) for n in bez_powtorzen(w["podpora"] for w in wezly)],
        "materialy": [czytaj_material(s, n) for n in bez_powtorzen(p["material"] for p in prety)],
        "zwolnienia": [czytaj_zwolnienie(s, n) for n in bez_powtorzen(p["zwolnienie"] for p in prety)],
        "przypadki": przypadki, "kombinacje": kombinacje,
        "sily": czytaj_sily(s, prety, [c["nr"] for c in przypadki + kombinacje]) if s.Results.Available else [],
    }


def bez_powtorzen(nazwy):
    return list(dict.fromkeys(n for n in nazwy if n))


def czytaj_podpore(s, nazwa):
    d = dane_etykiety(s, stala("I_LT_SUPPORT"), nazwa, "IRobotNodeSupportData")
    jednostronna = any(d.GetOneDir(stala("I_NSFD_" + k)) != stala("I_NSODFT_NONE") for k in KIERUNKI)
    return {"nazwa": nazwa, "stale": [bool(getattr(d, k)) for k in KIERUNKI], "sprezyny": [getattr(d, k) for k in SPREZYNY],
            "obrot": [d.Alpha, d.Beta, d.Gamma], "jednostronna": jednostronna}


def czytaj_material(s, nazwa):
    d = dane_etykiety(s, stala("I_LT_MATERIAL"), nazwa, "IRobotMaterialData")
    return {"nazwa": nazwa, "E": d.E, "G": d.Kirchoff, "RO": d.RO, "LX": d.LX}


def czytaj_przekroj(s, nazwa):
    d = dane_etykiety(s, stala("I_LT_BAR_SECTION"), nazwa, "IRobotBarSectionData")
    wynik = {"nazwa": nazwa, "material": d.MaterialName or None, **{k: d.GetValue(stala(v)) for k, v in CECHY.items()}}
    if d.IsConcrete:
        b = jako(d.Concrete, "IRobotBarSectionConcreteData")
        if d.ShapeType == stala("I_BSST_CONCR_BEAM_RECT"):
            wynik["prostokat"] = [b.GetValue(stala("I_BSCDV_BEAM_B")), b.GetValue(stala("I_BSCDV_BEAM_H"))]
        elif d.ShapeType == stala("I_BSST_CONCR_BEAM_T"):
            wynik["teowy"] = [b.GetValue(stala("I_BSCDV_BEAM_T_" + k)) for k in ("B", "H", "BF", "HF")]
    return wynik


def czytaj_zwolnienie(s, nazwa):
    d = dane_etykiety(s, stala("I_LT_BAR_RELEASE"), nazwa, "IRobotBarReleaseData")
    koniec = lambda e: {"stan": [nazwa_stalej(getattr(e, k), ZWOLNIENIA) for k in KIERUNKI], "sprezyny": [getattr(e, k) for k in SPREZYNY]}
    return {"nazwa": nazwa, "od": koniec(d.StartNode), "do": koniec(d.EndNode)}


def czytaj_rekord(rekord):
    r = jako(rekord, "IRobotLoadRecord")
    typ = nazwa_stalej(r.Type, tuple(REKORDY) + NIEZNANE_REKORDY)
    return {"typ": typ or "nr %s" % r.Type, "obiekty": [r.Objects.Get(i) for i in range(1, r.Objects.Count + 1)],
            "wartosci": {n: r.GetValue(stala(n)) for n in REKORDY.get(typ, ())}}


def czytaj_sily(s, prety, przypadki):
    sily = s.Results.Bars.Forces
    wynik = []
    for p in prety:
        for c in przypadki:
            for i in range(PUNKTY + 1):
                v = sily.Value(p["nr"], c, i / PUNKTY)
                wynik.append([p["nr"], c, i / PUNKTY] + [getattr(v, k) for k in SILY])
    return wynik


# --- plik -> Robot ---

def pisz(robot, dane):
    robot.Project.New(stala("I_PT_FRAME_2D" if dane["plaska"] else "I_PT_FRAME_3D"))
    s = robot.Project.Structure
    for m in dane["materialy"]:
        e = s.Labels.Create(stala("I_LT_MATERIAL"), m["nazwa"])
        d = jako(e.Data, "IRobotMaterialData")
        d.E, d.NU, d.Kirchoff, d.RO, d.LX = m["E"], m["E"] / (2 * m["G"]) - 1, m["G"], m["RO"], m["LX"]
        s.Labels.Store(e)
    for p in dane["przekroje"]:
        pisz_przekroj(s, p)
    for p in dane["podpory"]:
        e = s.Labels.Create(stala("I_LT_SUPPORT"), p["nazwa"])
        d = jako(e.Data, "IRobotNodeSupportData")
        for k, v in zip(KIERUNKI, p["stale"]):
            setattr(d, k, 1 if v else 0)
        for k, v in zip(SPREZYNY, p["sprezyny"]):
            setattr(d, k, v)
        d.Alpha, d.Beta, d.Gamma = p["obrot"]
        s.Labels.Store(e)
    for z in dane["zwolnienia"]:
        e = s.Labels.Create(stala("I_LT_BAR_RELEASE"), z["nazwa"])
        d = jako(e.Data, "IRobotBarReleaseData")
        for koniec, v in ((d.StartNode, z["od"]), (d.EndNode, z["do"])):
            for k, n in zip(KIERUNKI, v["stan"]):
                setattr(koniec, k, stala(n))
            for k, n in zip(SPREZYNY, v["sprezyny"]):
                setattr(koniec, k, n)
        s.Labels.Store(e)
    for w in dane["wezly"]:
        s.Nodes.Create(w["nr"], w["x"], w["y"], w["z"])
        if w["podpora"]:
            s.Nodes.Get(w["nr"]).SetLabel(stala("I_LT_SUPPORT"), w["podpora"])
    for p in dane["prety"]:
        s.Bars.Create(p["nr"], p["od"], p["do"])
        b = jako(s.Bars.Get(p["nr"]), "IRobotBar")
        b.SetLabel(stala("I_LT_BAR_SECTION"), p["przekroj"])
        b.SetLabel(stala("I_LT_MATERIAL"), p["material"])
        if p["zwolnienie"]:
            b.SetLabel(stala("I_LT_BAR_RELEASE"), p["zwolnienie"])
        b.Gamma = p["gamma"]
        if p["kratownica"]:
            b.TrussBar = True
    for c in dane["przypadki"]:
        przypadek = jako(s.Cases.CreateSimple(c["nr"], c["nazwa"], stala(c["natura"]), stala("I_CAT_STATIC_LINEAR")), "IRobotSimpleCase")
        for r in c["rekordy"]:
            rekord = jako(przypadek.Records.Get(przypadek.Records.New(stala(r["typ"]))), "IRobotLoadRecord")
            rekord.Objects.FromText(" ".join(str(n) for n in r["obiekty"]) if r["obiekty"] else "all")
            for n, v in r["wartosci"].items():
                rekord.SetValue(stala(n), v)
    for k in dane["kombinacje"]:
        komb = jako(s.Cases.CreateCombination(k["nr"], k["nazwa"], stala("I_CBT_ULS"), stala("I_CN_PERMANENT"), stala("I_CAT_COMB")), "IRobotCaseCombination")
        for nr, m in k["skladniki"]:
            komb.CaseFactors.New(nr, m)
    robot.Project.CalcEngine.Calculate()


def pisz_przekroj(s, p):
    e = s.Labels.Create(stala("I_LT_BAR_SECTION"), p["nazwa"])
    d = jako(e.Data, "IRobotBarSectionData")
    if "prostokat" in p:
        d.ShapeType = stala("I_BSST_CONCR_BEAM_RECT")
        b = jako(d.Concrete, "IRobotBarSectionConcreteData")
        for k, v in zip(("B", "H"), p["prostokat"]):
            b.SetValue(stala("I_BSCDV_BEAM_" + k), v)
        d.CalcNonstdGeometry()
    elif "teowy" in p:
        d.ShapeType = stala("I_BSST_CONCR_BEAM_T")
        b = jako(d.Concrete, "IRobotBarSectionConcreteData")
        for k, v in zip(("B", "H", "BF", "HF"), p["teowy"]):
            b.SetValue(stala("I_BSCDV_BEAM_T_" + k), v)
        d.CalcNonstdGeometry()
    else:
        for k, v in CECHY.items():
            d.SetValue(stala(v), p[k])
    if p["material"]:
        d.MaterialName = p["material"]
    s.Labels.Store(e)


def main(argumenty):
    if len(argumenty) != 2 or argumenty[0] not in ("czytaj", "pisz"):
        print(__doc__)
        return 2
    robot = win32.gencache.EnsureDispatch("Robot.Application")
    if argumenty[0] == "czytaj":
        dane = czytaj(robot)
        with open(argumenty[1], "w", encoding="utf-8") as plik:
            json.dump(dane, plik, ensure_ascii=False)
        print("Zapisane: %d prętów, %d sił." % (len(dane["prety"]), len(dane["sily"])))
        if not dane["sily"]:
            print("Model nie jest policzony, więc w pliku nie ma sił.")
    else:
        with open(argumenty[1], encoding="utf-8") as plik:
            pisz(robot, json.load(plik))
        robot.Visible, robot.Interactive, robot.UserControl = True, True, True
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

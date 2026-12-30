"""Atrapa serwera MCP Soldisa PROJEKTANT.

Z publicznych materiałów producenta wzięte są: nazwa serwera, nazwy narzędzi, to, że `execute` wykonuje skrypt, a długa odpowiedź przychodzi
stronami, jednostki SI, oś Y w górę i to, że moment rozciągający dół belki ma znak minus.
ZMYŚLONE są: język skryptów i wszystkie jego polecenia, nazwy argumentów i wygląd odpowiedzi. Tych producent publicznie nie opisuje.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rama import Rama  # noqa: E402

STRONA = 1500
TEKST = {"type": "string"}
NARZEDZIA = [("get-specification", {}), ("get-cross-reference", {"name": TEKST}), ("get-template-scripts", {}), ("get-next-output-page", {}), ("execute", {"script": TEKST}), ("szoste-nieznane", {})]


class Model:
    """Polecenia skryptu. Rama stoi w płaszczyźnie X-Y, więc przed liczeniem Y staje się pionowym Z solvera."""

    def __init__(self, wypisz):
        self.wypisz, self.wezly, self.prety, self.grupy, self.rama = wypisz, {}, {}, [], None

    def wezel(self, n, x, y, podpora=None):
        self.wezly[n] = (x, y, podpora)

    def pret(self, n, a, b, E, A, I, przegub_a=False, przegub_b=False):
        self.prety[n] = (a, b, E, A, I, przegub_a, przegub_b, [], [])

    def grupa(self, n):
        self.grupy.append(n)

    def liniowe(self, n, grupa, x1, x2, q1, q2):
        self.prety[n][7].append((grupa, x1, x2, q1, q2))

    def sila(self, n, grupa, x, F):
        self.prety[n][8].append((grupa, x, F))

    def policz(self):
        r = Rama({n: (x, 0.0, y) for n, (x, y, _) in self.wezly.items()}, (1, 3, 5))
        for n, (_, _, p) in self.wezly.items():
            if p:
                r.podpora(n, [p[0] is True, False, p[1] is True, False, p[2] is True, False], [0.0 if v is True or not v else v for v in (p[0], 0, p[1], 0, p[2], 0)])
        for n, (a, b, E, A, I, pa, pb, liniowe, sily) in self.prety.items():
            pion = abs(self.wezly[a][0] - self.wezly[b][0]) < 1e-9
            wolne = [False] * 12
            wolne[4], wolne[10] = pa, pb
            p = r.pret(n, a, b, (-1, 0, 0) if pion else (0, 0, 1), (E, E / 2.6, A, I, I, I), wolne)
            wzdluz, gora = (p.osie[0], p.osie[2])
            w_precie = lambda F: [F[0] * wzdluz[0] + F[1] * wzdluz[2], 0.0, F[0] * gora[0] + F[1] * gora[2], 0.0, 0.0, 0.0]
            for g, x1, x2, q1, q2 in liniowe:
                p.ciagle.setdefault(g, []).append((x1, x2, w_precie(q1), w_precie(q2)))
            for g, x, F in sily:
                p.skupione.setdefault(g, []).append((x, w_precie(F)))
        r.licz(self.grupy)
        self.rama = r

    def sily_w_punkcie(self, n, grupa, t):
        """N dodatnia rozciąga, a My rozciągający dół jest ujemny, tak jak na wykresie w instrukcji producenta."""
        f = self.rama.w_przekroju(n, grupa, t * self.rama.prety[n].L)
        return {"N": -f[0], "Vz": f[2], "My": -f[4]}


def wykonaj(skrypt):
    wiersze = []
    model = wykonaj.model
    if "nowy()" in skrypt:
        model = wykonaj.model = Model(None)
    dostepne = {n: getattr(model, n) for n in dir(model) if not n.startswith("_") and callable(getattr(model, n))}
    exec(skrypt, {"__builtins__": {"range": range, "True": True, "None": None}, "nowy": lambda: None, "wypisz": lambda *a: wiersze.append(json.dumps(a)), **dostepne})
    return "\n".join(wiersze) or "OK"


wykonaj.model = Model(None)
strony = []


def oddaj_strone():
    return strony.pop(0) + ("\n[Dalej: get-next-output-page]" if strony else "")


def narzedzie(nazwa, a):
    if nazwa == "execute":
        tekst = wykonaj(a["script"])
        strony[:] = [tekst[i:i + STRONA] for i in range(0, len(tekst), STRONA)]
        return oddaj_strone()
    if nazwa == "get-next-output-page":
        return oddaj_strone()
    return "Atrapa: " + nazwa


def pisz(w):
    sys.stdout.write(json.dumps({"jsonrpc": "2.0", **w}) + "\n")
    sys.stdout.flush()


print("Soldis AI Assistant: start")  # Prawdziwe programy też potrafią dopisać coś na wyjściu.
for wiersz in sys.stdin:
    w = json.loads(wiersz)
    nr, metoda, p = w.get("id"), w.get("method"), w.get("params") or {}
    if metoda == "initialize":
        pisz({"id": nr, "result": {"protocolVersion": p["protocolVersion"], "capabilities": {"tools": {}}, "serverInfo": {"name": "soldis-mcp", "version": "atrapa"}}})
    elif metoda == "notifications/initialized":
        pisz({"id": "s1", "method": "sampling/createMessage", "params": {"messages": []}})
    elif metoda == "tools/list":
        od = int(p.get("cursor", 0))
        pisz({"id": nr, "result": {"tools": [{"name": n, "inputSchema": {"type": "object", "properties": s, "required": list(s)}} for n, s in NARZEDZIA[od:od + 4]], **({"nextCursor": "4"} if od == 0 else {})}})
    elif metoda == "tools/call":
        try:
            pisz({"id": nr, "result": {"content": [{"type": "text", "text": narzedzie(p["name"], p["arguments"])}]}})
        except Exception as e:
            pisz({"id": nr, "result": {"isError": True, "content": [{"type": "text", "text": "%s: %s" % (type(e).__name__, e)}]}})
    elif w.get("id") == "s1" and "error" not in w:
        sys.exit("Klient udaje, że ma model językowy.")

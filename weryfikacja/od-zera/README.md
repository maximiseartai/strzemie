# Rachunek od zera

Własny rachunek belek według PN-EN 1992-1-1 z polskim załącznikiem, napisany bez czytania silnika. `silnik.ts` tylko podaje mu projekty i zapisuje wyniki.

Wszystko uruchamiaj z tego katalogu, Pythonem 3.12 z numpy (`uv venv ../../.tmp/od-zera/venv`, `uv pip install numpy`). Wyniki pośrednie trafiają do `.tmp/od-zera/`.

| Polecenie | Co porównuje |
| --- | --- |
| `python zwykle.py SEED 50 ../../.tmp/od-zera/zSEED.json`, potem `npx tsx silnik.ts zSEED.json zSEED.wy.json`, SEED od 1 do 6 | przygotowanie 300 losowych belek dla poleceń z tego bloku |
| `porownaj_zwykle.py`, `przypodporze.py`, `konstrukcja.py`, `uzytkowe.py`, `reakcje.py`, `ugiecie_ciagle.py N`, `strona_proba.py N` | siły, nośności, rysy, ugięcia, zakotwienie, reakcje |
| `nowe.py SEED`, `ukosnie_proba.py SEED`, `drugi_rzad.py 0..3`, `statecznosc.py`, `strop.py`, `pozar.py SEED`, `wykaz.py`, `polka.py`, `uciete.py`, `ksztalty.py` | sytuacja wyjątkowa, zapas, „ile uniesie”, zginanie ukośne, drugi rząd, strop, tablice pożarowe, wykaz stali |
| `npx tsx ramy-po-rysach.ts ../../.tmp/od-zera/ramy.json 24`, potem `rama_po_rysach.py ramy.json wynik.json` | ugięcie rygli 24 losowych ram z rysami, pełzaniem i skurczem; wynik jest wzorcem w `pakiety/narzedzia/testy/dane/rama-po-rysach.json`, a sam rachunek zgadza się z OpenSees |
| `krance.py`, `krance2.py` | belki na krańcach zakresu, z oczekiwaniem zapisanym przed uruchomieniem |
| `kolokwium.py`, `slad.py '../../.tmp/od-zera/z*.wy.json'` | kroki śladu obliczeń |
| `bledy.py` | znaleziska jako test: projekty są w `bledy/`, a kod wyjścia 1 znaczy, że któreś wróciło |

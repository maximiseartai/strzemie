"""Temat 4: belki na krańcach zakresu. Dla każdej zapisuję, czego oczekuję od programu, zanim go uruchomię."""
import json
import subprocess

from belki import *

P = {'ksztalt': 'prostokat', 'b': 300, 'h': 500}


def std(L=6.0, przekroj=P, dol=(4, 20), gora=(2, 12), st=(8, 200), ob=None, podp=None, **k):
    pr = []
    if dol:
        pr.append(prety('d', 'dol', *dol, L))
    if gora:
        pr.append(prety('g', 'gora', *gora, L))
    s = [strzemie('s', 0, L, *st)] if st else []
    return projekt(L, podp or [podpora('A', 0), podpora('B', L)], przekroj, pr, s, ob if ob is not None else [liniowe('g', 10, L), liniowe('q', 10, L, 'A')], **k)


B = {
    'malutki 60x80': (std(1.5, {'ksztalt': 'prostokat', 'b': 60, 'h': 80}, (2, 8), (2, 6), (6, 50), [liniowe('q', .3, 1.5, 'A')], otulina=10), 'pręty się nie mieszczą, d bardzo małe'),
    'ogromny 2000x4000, L=20': (std(20.0, {'ksztalt': 'prostokat', 'b': 2000, 'h': 4000}, (20, 40), (20, 25), (16, 200), [liniowe('q', 200, 20, 'A')]), 'L/h = 5; rysy boków, As,min'),
    'tarcza L/h=2': (std(3.0, {'ksztalt': 'prostokat', 'b': 300, 'h': 1500}), 'odmowa 5.3.1(3)'),
    'wspornik L/h=1': (std(0.5, P, podp=[podpora('A', 0, 'utwierdzenie')]), 'krótki wspornik: odmowa, wzory belkowe nie działają'),
    'bez dolnych': (std(dol=None), 'zginanie niespełnione'),
    'bez gornych, moment w przesle': (std(gora=None), 'ostrzeżenie 9.2.1.2(1)'),
    'wspornik bez gornych': (std(2.0, dol=(4, 20), gora=None, podp=[podpora('A', 0, 'utwierdzenie')]), 'zginanie niespełnione'),
    'brak pretow w ogole': (std(dol=None, gora=None, st=None), 'niespełnione'),
    'bez strzemion mala sila': (std(st=None, ob=[liniowe('q', 2, 6, 'A')]), '9.2.2: strzemiona minimalne wymagane mimo VEd < VRd,c'),
    'jedna podpora przegubowa': (std(podp=[podpora('A', 3)]), 'mechanizm: odmowa'),
    'jedna podpora na koncu przegub': (std(podp=[podpora('A', 0)]), 'mechanizm: odmowa'),
    'bez obciazenia i ciezaru': (std(ob=[], ciezar=False), 'zera, bez NaN'),
    'bez obciazenia z ciezarem': (std(ob=[]), 'mały wynik'),
    'w gore': (std(ob=[liniowe('w', -30, 6, 'wiatr')], gora=(2, 12)), 'moment ujemny, odrywanie obu podpór'),
    'C90/105': (std(beton='C90/105', dol=(6, 28)), 'fctm, εcu2 = 2,6'),
    'St0S': (std(stal='St0S-b'), 'uwaga: fyk < 400 poza zakresem 3.2.2(3)'),
    'rozstaw 10 mm': (std(st=(8, 10)), 'strzemiona nie do ułożenia: s − φ < odstęp'),
    'rozstaw 1000 mm': (std(st=(8, 1000)), 'ponad 0,75d'),
    'strzemie 40 mm': (std(st=(40, 200)), 'dziwna średnica'),
    'pret 60 mm': (std(dol=(2, 60)), 'fi > 32/40: 8.8'),
    'otulina 1 mm': (std(otulina=1), 'otulina niespełniona'),
    'podpora 0 mm': (std(podp=[podpora('A', 0, szer=0), podpora('B', 6, szer=0)]), 'docisk i zakotwienie nieokreślone'),
    'pole strzemion z dziura': (projekt(6.0, [podpora('A', 0), podpora('B', 6)], P, [prety('d', 'dol', 4, 20, 6), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 2, 8, 200), strzemie('b', 4, 6, 8, 200)], [liniowe('g', 10, 6)]), 'środek bez strzemion: 9.2.2'),
    'prety tylko w srodku': (projekt(6.0, [podpora('A', 0), podpora('B', 6)], P, [prety('d', 'dol', 4, 20, 6, od=1, do=5), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 6, 8, 200)], [liniowe('g', 10, 6), liniowe('q', 10, 6, 'A')]), 'brak doprowadzenia prętów do podpory'),
    'podpory 10 cm od siebie': (std(podp=[podpora('A', 0), podpora('A2', 0.1), podpora('B', 6)]), 'reakcje ±, odrywanie'),
    'dwie podpory w tym samym miejscu': (std(podp=[podpora('A', 0), podpora('A2', 0), podpora('B', 6)]), 'odmowa albo ostrzeżenie'),
    'podpora poza belka': (std(podp=[podpora('A', 0), podpora('B', 8)]), 'odmowa'),
    'sila poza belka': (std(ob=[sila('P', 100, 7.5)]), 'odmowa albo uwaga, nie cisza'),
    'liniowe wychodzi poza belke': (std(ob=[liniowe('q', 20, 6, 'A', 4, 9)]), 'uwaga albo przycięcie'),
    'liniowe odwrocone x1>x2': (std(ob=[liniowe('q', 20, 6, 'A', 4, 2)]), 'odmowa'),
    'moment skrecajacy bez trzymania': (std(podp=[podpora('A', 0, blokujeSkrecanie=False), podpora('B', 6, blokujeSkrecanie=False)], ob=[liniowe('q', 10, 6, 'A', e=200)]), 'mechanizm skrętny: odmowa'),
    'cot theta poza NA 2,5': (std(parametry={'cotThetaMax': 2.5, 'cotTheta': 2.5}), 'uwaga: NA.2.5 daje najwyżej 2'),
    'gammaC 1,0': (std(parametry={'gammaC': 1.0}), 'uwaga o współczynniku'),
    'gammaQ 0': (std(parametry={'gammaQ': 0}), 'uwaga: obciążenia zmienne bez współczynnika'),
    'cotMin > cotMax': (std(parametry={'cotThetaMin': 2.0, 'cotThetaMax': 1.0}), 'odmowa albo uwaga'),
    'wiek 1 dzien': (std(srodowisko={'wiekObciazenia': 1}), 'fck(t) nieokreślone dla t < 3 dni'),
    'beton z badan 5 MPa': (std(materialy={'betonZBadan': {'charakterystyczna': 5}}), 'poza zakresem fck 12–90'),
    'beton z badan 120 MPa': (std(materialy={'betonZBadan': {'charakterystyczna': 120}}), 'poza zakresem'),
    'beton z badan srednia 15': (std(materialy={'betonZBadan': {'srednia': 15}}), 'fck = fcm − 8?'),
    'teownik bf 3000 L=4': (std(4.0, {'ksztalt': 'teowy', 'bw': 250, 'h': 400, 'bf': 3000, 'hf': 100, 'polka': 'gora'}), 'beff > granica 5.3.2.1: uwaga'),
    'trapez': (std(przekroj={'ksztalt': 'trapezowy', 'bg': 200, 'bd': 400, 'h': 500}), 'η·0,9 przy zwężeniu ku górze'),
    'pret 1 sztuka': (std(dol=(1, 25)), 'mniej niż 2 pręty w narożach'),
    'stal A i wyjatkowe': (std(stal='B500A', ob=[liniowe('g', 10, 6), sila('P', 50, 3, 'wyjatkowe')]), 'NA.2.4: klasa C'),
    'dlugi 60 m': (std(60.0, {'ksztalt': 'prostokat', 'b': 600, 'h': 3000}, (10, 40), (4, 25), (12, 200)), 'zakłady'),
    'fck i gammaC, C12/15': (std(beton='C12/15'), 'klasa < C20/25 dla XC1'),
}

if __name__ == '__main__':
    f = '../../.tmp/od-zera/krance'
    json.dump([{'id': k, 'projekt': v[0], 'zapas': True} for k, v in B.items()], open(f + '.json', 'w'))
    subprocess.run(['npx', 'tsx', 'silnik.ts', f + '.json', f + '.wy.json'], check=True)
    for w in json.load(open(f + '.wy.json')):
        print(f"\n## {w['id']}  | oczekuję: {B[w['id']][1]}")
        if w.get('schemat') or w.get('wyjatek') or not w.get('ok'):
            print('   ', str({k: v for k, v in w.items() if k != 'id'})[:500])
            continue
        zle = [f"{q['id']} {q['wytezenie'] if isinstance(q['wytezenie'], str) or q['wytezenie'] is None else round(q['wytezenie'], 2)}" for q in w['sprawdzenia'] if q['status'] == 'przekroczone']
        print('    przekroczone:', zle or 'NIC', '| zapas', w['zapas']['mnoznik'], w['zapas']['przyczyna'])
        for u in w['uwagi']:
            print('    ', u['poziom'][:4], u['pole'], '|', u['tresc'][:170])

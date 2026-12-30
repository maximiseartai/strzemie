"""Temat 4, druga seria: sprzeczne i dziwne dane. Oczekiwania zapisane przed uruchomieniem."""
import json
import subprocess
import sys

from belki import *
from krance import P, std

T = {'ksztalt': 'teowy', 'bw': 250, 'h': 500, 'bf': 1000, 'hf': 120, 'polka': 'gora'}
D = {'ksztalt': 'teowy', 'bw': 250, 'h': 500, 'bf': 1000, 'hf': 120, 'polka': 'dol'}
q = lambda v, L=6.0, **k: [liniowe('g', v, L), liniowe('q', v, L, 'A', **k)]


def z(p, **k):
    p['zbrojenie'].update(k)
    return p


B2 = {
    'podpora 0 mm': (std(podp=[podpora('A', 0, szer=0), podpora('B', 6, szer=0)]), 'docisk i zakotwienie: nie „spełnione”'),
    'otulina 200': (std(otulina=200), 'pręty dolne wyżej niż środek? nie wolno liczyć jak zwykle'),
    'otulina 260': (std(otulina=260), 'pręty dolne nad górnymi: odmowa'),
    'otulina 600': (std(otulina=600), 'pręty poza betonem: odmowa'),
    '20 fi 32 w b=300': (std(dol=(20, 32)), 'odstęp ujemny: przekroczone'),
    'beton 120 z badan': (std(materialy={'betonZBadan': {'charakterystyczna': 120}}, dol=(8, 32)), 'fck > 90 poza normą: uwaga albo obcięcie'),
    'beton 95 z badan': (std(materialy={'betonZBadan': {'charakterystyczna': 95}}, dol=(8, 32)), 'fck > 90 poza normą'),
    'dwie strefy strzemion na sobie': (projekt(6.0, [podpora('A', 0), podpora('B', 6)], P, [prety('d', 'dol', 4, 20, 6), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 6, 8, 200), strzemie('b', 0, 6, 8, 200)], q(30)), 'nie liczyć podwójnie albo uwaga'),
    'dwie grupy pretow w tym samym miejscu': (projekt(6.0, [podpora('A', 0), podpora('B', 6)], P, [prety('d', 'dol', 4, 20, 6), prety('d2', 'dol', 4, 20, 6), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 6, 8, 200)], q(30)), 'pręty na sobie: odstęp przekroczony'),
    'pret odX>doX': (projekt(6.0, [podpora('A', 0), podpora('B', 6)], P, [prety('d', 'dol', 4, 20, 6, od=5, do=1), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 6, 8, 200)], q(10)), 'pręta nie ma: przekroczone lub uwaga'),
    'warstwa 2 bez warstwy 1': (projekt(6.0, [podpora('A', 0), podpora('B', 6)], P, [prety('d', 'dol', 4, 20, 6, 2), prety('g', 'gora', 2, 12, 6)], [strzemie('a', 0, 6, 8, 200)], q(10)), 'd dla warstwy 2 mniejsze'),
    'sila dokladnie nad podpora': (std(ob=[sila('P', 500, 0)]), 'tylko docisk'),
    'sila 5 cm od podpory': (std(ob=[sila('P', 1500, .3)]), 'VRd,max przy licu, krzyżulec (6.5)/(6.19)'),
    'podwieszone od dolu': (std(ob=[liniowe('q', 60, 6, 'A', poziom='dolna_polka')], st=(8, 200)), '6.2.1(9): strzemiona podwieszające'),
    'podwieszona sila': (std(ob=[sila('P', 200, 3, poziom='dolna_polka')], st=(8, 200)), 'strzemiona podwieszające przy sile'),
    'osiadanie 50 mm, belka ciagla': (std(8.0, podp=[podpora('A', 0), podpora('B', 4, osiadanie=50), podpora('C', 8)], ob=q(10, 8.0)), 'duży moment'),
    'temperatura 40': (std(8.0, podp=[podpora('A', 0, 'utwierdzenie'), podpora('C', 8, 'utwierdzenie')], ob=[{'id': 't', 'nazwa': 't', 'dzialanie': 'temperatura', 'rodzaj': 'temperatura', 'roznica': 40}]), 'moment utwierdzenia EI·α·ΔT/h'),
    'teownik ze skrecaniem duzym': (std(przekroj=T, ob=q(10, e=600)), 'skręcanie'),
    'odwrocony teownik': (std(przekroj=D, ob=q(30)), 'pręty w środniku'),
    'utwierdzenie bez zakotwienia': (std(2.5, podp=[podpora('A', 0, 'utwierdzenie', zakotwienie=0)], gora=(4, 20), ob=q(20, 2.5)), 'zakotwienie w utwierdzeniu przekroczone'),
    'wspornik z prawej': (std(2.5, podp=[podpora('A', 2.5, 'utwierdzenie')], gora=(4, 20), ob=q(20, 2.5)), 'jak lustrzany'),
    '6 ramion fi6 w b=200': (std(przekroj={'ksztalt': 'prostokat', 'b': 200, 'h': 500}, dol=(2, 20)), 'ok'),
    'ksi 0': (std(parametry={'ksi': 0.01}), 'uwaga'),
    'gammaGsup 0,5': (std(parametry={'gammaGsup': 0.5}), 'uwaga: γG < 1'),
    'fi 40': (std(dol=(3, 40), przekroj={'ksztalt': 'prostokat', 'b': 400, 'h': 700}, ob=q(30)), '8.8: dodatkowe reguły dla ø > 32'),
    'ramiona 6 w b 300, fi 8 s 60': (std(st=(12, 40)), 'strzemiona co 40 mm, w świetle 28'),
    'beton z badan 200': (std(materialy={'betonZBadan': {'charakterystyczna': 260}}), 'ν = 0,6(1 − fck/250) < 0'),
    'slabe obciazenie w bok obustronne': (std(ob=[*q(10), liniowe('w', 5, 6, 'wiatr', kat=90, obustronne=True)]), 'zginanie ukośne'),
}

if __name__ == '__main__':
    f = '../../.tmp/od-zera/krance2'
    json.dump([{'id': k, 'projekt': v[0], 'slad': ['zginanie', 'scinanie']} for k, v in B2.items()], open(f + '.json', 'w'))
    subprocess.run(['npx', 'tsx', 'silnik.ts', f + '.json', f + '.wy.json'], check=True)
    for w in json.load(open(f + '.wy.json')):
        print(f"\n## {w['id']}  | oczekuję: {B2[w['id']][1]}")
        if w.get('schemat') or w.get('wyjatek') or not w.get('ok'):
            print('   ', str({k: v for k, v in w.items() if k != 'id'})[:500])
            continue
        s = lambda i: next(q for q in w['sprawdzenia'] if q['id'] == i)
        zle = [f"{q['id']} {q['wytezenie'] if isinstance(q['wytezenie'], str) or q['wytezenie'] is None else round(q['wytezenie'], 2)}" for q in w['sprawdzenia'] if q['status'] == 'przekroczone']
        print('    przekroczone:', zle or 'NIC', '| zapas', w['zapas']['mnoznik'], w['zapas']['przyczyna'])
        print('    MRd', round(s('zginanie')['granica'], 1), 'MEd', round(s('zginanie')['wartosc'], 1), 'VRd', round(s('scinanie')['granica'] or 0, 1), 'VEd', round(s('scinanie')['wartosc'], 1), '|', [(i, s(i)['status'], s(i)['wartosc'], s(i)['granica']) for i in ('docisk', 'zakotwienieNaPodporze', 'podwieszenie')])
        for u in w['uwagi']:
            print('    ', u['poziom'][:4], u['pole'], '|', u['tresc'][:170])

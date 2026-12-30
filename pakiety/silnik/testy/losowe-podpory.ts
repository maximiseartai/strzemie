/** Losowe belki na dowolnych podporach i z przegubami. Część z nich nie stoi, i to też jest poprawny wynik. */
import { nowyProjekt, POZAR_PO_WLACZENIU, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Obciazenie, type Projekt, type Wiez } from '../src/index.ts';
import { losowe, podpora } from './pomoc.ts';

export function losowyUklad(ziarno: number): Projekt {
  const r = losowe(ziarno * 7919);
  const szansa = (p: number) => r.los() < p;
  const L = Math.round(r.miedzy(3, 15) * 10) / 10;
  const wolne = Array.from({ length: Math.round(L * 10) - 9 }, (_, i) => (i + 5) / 10);
  const miejsce = () => wolne.splice(Math.floor(r.los() * wolne.length), 1)[0]!;
  const osie = [...(szansa(0.85) ? [0] : []), ...(szansa(0.75) ? [L] : []), ...Array.from({ length: r.z([0, 0, 1, 1, 2]) }, miejsce)];
  if (osie.length === 0) osie.push(0);
  const p = nowyProjekt();
  p.nazwa = `Układ ${ziarno}`;
  const podpory = osie.sort((a, b) => a - b).map((x, i) => {
    const rodzaje = (Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[]).filter((k) => k !== 'utwierdzeniePrzesuwneWPoprzek' || x === 0 || x === L);
    const s = podpora('ABCDEFGH'[i]!, x, r.z(rodzaje), { szerokosc: r.z([0, 200, 300]), osiadanie: szansa(0.15) ? r.miedzy(-5, 10) : 0 });
    for (const ruch of ['pion', 'obrot'] as const) if (typeof s.wiezy[ruch] === 'object') s.wiezy[ruch] = { sztywnosc: 10 ** r.miedzy(3, 5.5) } satisfies Wiez;
    if (szansa(0.1)) s.wiezy.wzdluz = { sztywnosc: 10 ** r.miedzy(4, 6) };
    return s;
  });
  const przeguby = Array.from({ length: r.z([0, 0, 1, 1, 2]) }, (_, i) => ({
    id: `p${i}`, x: miejsce(), zwalnia: { ...RODZAJE_PRZEGUBOW[r.z(Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[])].zwalnia },
  }));
  p.belka = { dlugosc: L, podpory, ...(przeguby.length > 0 && { przeguby }) };
  p.przekroj = r.z([{ ksztalt: 'prostokat', b: 300, h: 500 }, { ksztalt: 'teowy', bw: 300, h: 550, bf: 1100, hf: 120, polka: 'gora' }] as const);
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: r.z([2, 4]), srednica: r.z([12, 20]), odX: 0, doX: L }));
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: r.z([100, 200]) }];
  // Silnik zaokrągla położenia do mikrometra, więc losujemy je co centymetr, żeby równowaga wychodziła dokładnie.
  const x = () => Math.round(r.los() * L * 100) / 100;
  const [a, b] = [x(), x()];
  const wspolne = (id: string) => ({ id, nazwa: id, dzialanie: 'G' as const });
  const bok = szansa(0.2);
  p.obciazenia = [
    { ...wspolne('g'), rodzaj: 'liniowe', x1: 0, x2: L, q1: r.miedzy(2, 12), q2: r.miedzy(2, 12), mimosrod: 0 },
    { ...wspolne('P'), rodzaj: 'sila', x: x(), P: r.miedzy(-20, 60), mimosrod: 0 },
    { ...wspolne('M'), rodzaj: 'moment', x: x(), M: r.miedzy(-30, 30) },
    { ...wspolne('q'), dzialanie: 'A', rodzaj: 'liniowe', x1: Math.min(a, b), x2: Math.max(a, b), q1: r.miedzy(0, 10), q2: r.miedzy(0, 10), mimosrod: 0 },
    ...(szansa(0.2) ? [{ ...wspolne('N'), rodzaj: 'sila', x: x(), P: r.miedzy(-200, 80), mimosrod: 0, pochylenie: 90 } satisfies Obciazenie] : []),
    ...(szansa(0.2) ? [{ ...wspolne('t'), dzialanie: 'temperatura', rodzaj: 'temperatura', roznica: r.miedzy(-15, 15), rownomierna: r.miedzy(-20, 20) } satisfies Obciazenie] : []),
    ...(bok ? [{ ...wspolne('w'), dzialanie: 'wiatr', rodzaj: 'liniowe', x1: 0, x2: L, q1: 1, q2: 1, mimosrod: 0, kat: 90, obustronne: true } satisfies Obciazenie] : []),
  ];
  if (szansa(0.15)) p.pozar = { ...POZAR_PO_WLACZENIU };
  return p;
}

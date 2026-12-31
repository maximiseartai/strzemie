import { opisGrupy } from '../dobor/elementy.ts';
import { zbudujModel } from '../model.ts';
import { KLASY_BETONU, type GrupaPretow, type Projekt } from '../schemat.ts';
import { przypadkiPodstawowe } from '../statyka/belka.ts';
import { wspolczynnikiStanu, zlozStan } from '../statyka/kombinacje.ts';
import { stacjaPrzy } from '../przekroj/w-miejscu.ts';
import type { NosnoscZginania } from '../nieliniowa/osobno.ts';
import { zapisKrotko } from '../zapis.ts';

export const POMYLKI = ['coDrugieStrzemie', 'gorneNaDole', 'zgubionyPret', 'pretyOsiadly', 'slabszyBeton'] as const;

export type IdPomylki = (typeof POMYLKI)[number];

export const NAZWY_POMYLEK: Record<IdPomylki, string> = {
  gorneNaDole: 'Pręty górne położone na dole',
  coDrugieStrzemie: 'Co drugie strzemię',
  zgubionyPret: 'Zgubiony pręt',
  pretyOsiadly: 'Otulina dwa razy większa',
  slabszyBeton: 'Słabszy beton',
};

export type BelkaZPomylka = { ok: true; projekt: Projekt; zmiana: string } | { ok: false; powod: string };

const UDZIAL_MOMENTU_PODPOROWEGO = 0.05;

const NAJDALSZA_WARSTWA = 4;

const KLAS_NIZEJ = 2;

const TUZ_PRZY = 1e-6;

function podporyRozciaganeGora(projekt: Projekt): number[] {
  const model = zbudujModel(projekt);
  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) return [];

  const { sily: { M } } = zlozStan(przypadki.wartosc, wspolczynnikiStanu(model, przypadki.wartosc, 'teraz'));
  const najwiekszy = M.reduce((naj, v) => Math.max(naj, Math.abs(v)), 0);

  return projekt.belka.podpory.flatMap(({ x }) => (M[stacjaPrzy(model.x, x)]! < -UDZIAL_MOMENTU_PODPOROWEGO * najwiekszy ? [x] : []));
}

const zPretami = (projekt: Projekt, prety: GrupaPretow[]): Projekt => ({ ...projekt, zbrojenie: { ...projekt.zbrojenie, prety } });

const zachodza = (a: GrupaPretow, b: GrupaPretow): boolean => Math.min(a.doX, b.doX) - Math.max(a.odX, b.odX) > TUZ_PRZY;

const wSrodniku = ({ id, warstwa, liczba, srednica, odX, doX }: GrupaPretow, polozenie: GrupaPretow['polozenie']): GrupaPretow => ({ id, polozenie, warstwa, liczba, srednica, odX, doX });

function wolnaWarstwa(grupa: GrupaPretow, dolne: readonly GrupaPretow[]): GrupaPretow['warstwa'] {
  const zajeta = dolne.reduce((naj, g) => (zachodza(g, grupa) ? Math.max(naj, g.warstwa) : naj), 0);

  return Math.min(NAJDALSZA_WARSTWA, zajeta + 1);
}

function klatkaDoGoryNogami(projekt: Projekt): BelkaZPomylka {
  const naDruga = { dol: 'gora', gora: 'dol', bok: 'bok' } as const;
  const prety = projekt.zbrojenie.prety.map((g) => wSrodniku(g, naDruga[g.polozenie]));

  return { ok: true, projekt: zPretami(projekt, prety), zmiana: 'Klatka zbrojenia leży do góry nogami: pręty z dołu są na górze.' };
}

const siegaDo = ({ odX, doX }: GrupaPretow, x: number): boolean => odX <= x + TUZ_PRZY && doX >= x - TUZ_PRZY;

function gorneNaDole(projekt: Projekt): BelkaZPomylka {
  const nadPodporami = podporyRozciaganeGora(projekt);

  if (nadPodporami.length === 0) return klatkaDoGoryNogami(projekt);

  const { zbrojenie: { prety }, belka: { dlugosc } } = projekt;
  const nosne = prety.filter((g) => g.polozenie === 'gora' && nadPodporami.some((x) => siegaDo(g, x)));
  const krotkie = nosne.filter((g) => g.odX > TUZ_PRZY || g.doX < dlugosc - TUZ_PRZY);
  const przelozone = krotkie.length > 0 ? krotkie : nosne;

  if (przelozone.length === 0) return { ok: false, powod: 'Nad podporą nie ma prętów górnych, więc nie ma czego położyć na dole.' };

  const dolne = prety.filter((g) => g.polozenie === 'dol');
  const id = new Set(przelozone.map((g) => g.id));

  return {
    ok: true,
    projekt: zPretami(projekt, prety.map((g) => (id.has(g.id) ? { ...wSrodniku(g, 'dol'), warstwa: wolnaWarstwa(g, dolne) } : g))),
    zmiana: `Pręty ${[...new Set(przelozone.map(opisGrupy))].join(' i ')} leżą na dole zamiast na górze.`,
  };
}

function coDrugieStrzemie(projekt: Projekt): BelkaZPomylka {
  const { zbrojenie } = projekt;

  if (zbrojenie.strzemiona.length === 0) return { ok: false, powod: 'W tej belce nie ma strzemion.' };

  const strzemiona = zbrojenie.strzemiona.map((s) => ({ ...s, rozstaw: 2 * s.rozstaw }));
  const [najgestsze] = zbrojenie.strzemiona.map((s) => s.rozstaw).toSorted((a, b) => a - b);

  return { ok: true, projekt: { ...projekt, zbrojenie: { ...zbrojenie, strzemiona } }, zmiana: `Strzemiona stoją co ${zapisKrotko(2 * najgestsze!)}\u202fmm tam, gdzie miały być co ${zapisKrotko(najgestsze!)}\u202fmm.` };
}

const poleGrupy = ({ liczba, srednica }: GrupaPretow): number => liczba * srednica ** 2;

function zgubionyPret(projekt: Projekt, { x, strona }: NosnoscZginania): BelkaZPomylka {
  const { prety } = projekt.zbrojenie;
  const [nosna] = prety.filter((g) => g.polozenie === strona && siegaDo(g, x)).toSorted((a, b) => poleGrupy(b) - poleGrupy(a));

  if (!nosna) return { ok: false, powod: 'Tam, gdzie belka pęka, nie ma prętów, które można zgubić.' };

  const reszta = nosna.liczba - 1;

  return {
    ok: true,
    projekt: zPretami(projekt, reszta === 0 ? prety.filter((g) => g.id !== nosna.id) : prety.map((g) => (g.id === nosna.id ? { ...g, liczba: reszta } : g))),
    zmiana: reszta === 0 ? `Brakuje jedynego pręta fi ${zapisKrotko(nosna.srednica)} ${strona === 'dol' ? 'na dole' : 'na górze'}.` : `Jest ${opisGrupy({ ...nosna, liczba: reszta })} zamiast ${opisGrupy(nosna)}.`,
  };
}

function pretyOsiadly(projekt: Projekt): BelkaZPomylka {
  const { otulina, prety } = projekt.zbrojenie;
  const nadPodporami = podporyRozciaganeGora(projekt);
  const osiadla = (g: GrupaPretow): boolean => (nadPodporami.length === 0 ? g.polozenie === 'dol' : g.polozenie === 'gora' && nadPodporami.some((x) => siegaDo(g, x)));
  const zmieniony = zPretami(projekt, prety.map((g) => (osiadla(g) ? { ...g, glebiejMm: (g.glebiejMm ?? 0) + otulina } : g)));
  const model = zbudujModel(zmieniony);
  const zaSrodkiem = model.prety.some((grupa, i) => osiadla(prety[i]!) && grupa.some(({ y }) => (prety[i]!.polozenie === 'dol') === (y > model.geometria.h / 2)));

  if (!prety.some(osiadla)) return { ok: false, powod: 'Po stronie rozciąganej nie ma prętów, które mogłyby osiąść.' };

  if (zaSrodkiem) return { ok: false, powod: 'Belka jest tak niska, że przy dwa razy większej otulinie pręty minęłyby jej środek.' };

  return { ok: true, projekt: zmieniony, zmiana: `Pręty ${nadPodporami.length === 0 ? 'dolne' : 'górne'} są ${zapisKrotko(2 * otulina)}\u202fmm od brzegu betonu zamiast ${zapisKrotko(otulina)}\u202fmm.` };
}

function slabszyBeton(projekt: Projekt): BelkaZPomylka {
  const { beton, betonZBadan } = projekt.materialy;

  if (betonZBadan) return { ok: false, powod: 'Wytrzymałość tego betonu zmierzono w gotowej belce, więc wiadomo, jaki jest.' };

  const nizsza = KLASY_BETONU[Math.max(0, KLASY_BETONU.indexOf(beton) - KLAS_NIZEJ)]!;

  if (nizsza === beton) return { ok: false, powod: `${beton} to najsłabsza klasa, jaką zna program.` };

  return { ok: true, projekt: { ...projekt, materialy: { ...projekt.materialy, beton: nizsza } }, zmiana: `Przyjechał beton ${nizsza} zamiast ${beton}.` };
}

export function zPomylka(projekt: Projekt, pomylka: IdPomylki, zginanie: NosnoscZginania): BelkaZPomylka {
  switch (pomylka) {
    case 'gorneNaDole': return gorneNaDole(projekt);
    case 'coDrugieStrzemie': return coDrugieStrzemie(projekt);
    case 'zgubionyPret': return zgubionyPret(projekt, zginanie);
    case 'pretyOsiadly': return pretyOsiadly(projekt);
    case 'slabszyBeton': return slabszyBeton(projekt);
    default: return pomylka satisfies never;
  }
}

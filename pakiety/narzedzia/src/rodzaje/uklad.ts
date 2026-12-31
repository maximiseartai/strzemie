import { jestLista, jestPolami, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import { ODDZIALYWANIA, osiePozaPretem, RODZAJE_PODPOR, type OsPozaPretem, type IdOddzialywania, type Krok, PROFILE, type Strop, type Uwaga, zPrzekroj } from '@strzemie/silnik';
import { klucze, ostatni, wymagane } from '@strzemie/silnik/krotki';
import { idStopy, oznaczeniaPretow, pretyPoNazwie, stopaPoNazwie, wezelPoNazwie } from '@strzemie/edycja/nazwy';
import { elementStaliPreta, stalowe, ustawStalPreta, wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { czemuBezOceny, maWybraneZbrojenie, otwieraSieJakZelbet } from '@strzemie/edycja/ocena-pretow';
import { liczonaSprezyscie, PRETY_PRZYKLADOWE } from '@strzemie/edycja/zastrzezenia';
import { maPrzykladoweZbrojenie, rygielRamy } from '@strzemie/edycja/rygiel';
import { KLIMAT_NA_POCZATEK, czegoKlimatNieDal, wMiejscowosci } from '@strzemie/edycja/klimat';
import { dodajSchemat, schematy, zObwiednia, type Schemat } from '@strzemie/edycja/schematy';
import { klimatRamy, MIASTA, polozKlimat, usunKlimat, zKlimatem } from '@strzemie/klimat';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { jestWlasny, materialPreta, opisMaterialu, zmienMaterial, zZwyklegoMaterialu } from '@strzemie/edycja/material';
import { dodajOsiadanie, trzymaneRuchy } from '@strzemie/edycja/osiadanie';
import { jestProfilem, SERIE_PRETOW } from '@strzemie/edycja/profil-stalowy';
import { dodajTemperature, przyjmujeSily } from '@strzemie/edycja/wymuszenia';
import { dodajStropRamie, razemZeStropem, ryglePodStropem, stropObciazeniaRamy, stropyWUkladzie, stropZgodny, ulozStrop } from '@strzemie/edycja/warstwy-rygla';
import { daSieOtworzycSlup, podstawa } from '@strzemie/edycja/slup';
import {
  dlugosc, dlugoscCiagu, dodajMoment, dodajPret, dodajRozlozone, dodajSile, jestKratownica, KIERUNKI, nazwaPoRoli, nazwaStopy, osadzWezel, oznaczenieCiagu, pret, przelaczPrzegub, przelaczPrzegubWezla, przesunWezel, rola, uporzadkuj, usun, ustawDlugosc, ustawKratownice, ustawKsztalt, ustawProfil,
  ustawPochodzenie, zCiezarem, type Miejsce, type Punkt, zmienObciazenie, type UkladZId,
} from '@strzemie/edycja/uklad';
import { cechyMaterialu, ciagPreta, jestZKlimatu, krokiUkladu, ostrzezenia, policzKonstrukcje, ramaWKombinacjach, zmienUklad, zalozeniaBelki, zElementBelkaStalowa, zObciazenieUkladu, zUstawieniaKlimatu, type ElementBelkaStalowa, type ObciazenieUkladu, type Pret, type Uklad, type UstawieniaKlimatu } from '@strzemie/uklady';
import { przyjmijUklad } from '../czytnik.ts';
import { czemuNieZmieniono } from '../pusty.ts';
import { przyjmij, scalone, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { informacja, zaokraglij, wTekscie, zaokraglijWszystko, zdania, type Rachunek } from '../wspolne.ts';
import { rachunekBelki } from './belka.ts';
import { rachunekStali } from './belka-stalowa.ts';
import { ustawPoleStropu } from './pole-stropu.ts';
import { najwiekszeWPretach, silyWPretach } from './sily-ramy.ts';
import { zStropRygla } from './schematy.ts';
import { rachunekSlupa } from './slup.ts';
import { pretyZNazwy, punktNaPretach, wezelZ } from './prety-z-nazwy.ts';
import { statecznoscKonstrukcji } from './statecznosc.ts';
import { policzStalowe, type PoliczoneStalowe } from './stal-porcjami.ts';
import { rachunekStopy } from './stopa.ts';
import { dodana, jakoLiczba, jakoTekst, nieDodaje, type Czesc, type Dodane, type Edytor } from './typ.ts';
import { krotko } from '../slowami.ts';
import { cudze, cytat, idy, zdanie } from '../zdanie.ts';
import { z } from 'zod';

const PODPORY = klucze(RODZAJE_PODPOR);

const KIERUNKI_ID = klucze(KIERUNKI);

const DO_DODANIA = ['pret', 'podpora', 'przegub', 'obciazenie', 'stopa', 'klimat', 'strop'] as const;

const opisPrzekroju = (u: Uklad, p: Pret): string => {
  const s = u.przekroje.find((q) => q.id === p.przekroj);

  if (s?.rodzaj === 'ksztalt') return JSON.stringify(s.ksztalt);

  return s?.rodzaj === 'kolo' ? `koło ⌀${s.srednica}` : (s && 'nazwa' in s && s.nazwa) || p.przekroj;
};

const ostrzezeniaRamy = (u: Uklad): Uwaga[] => {
  const r = ramaWKombinacjach(u);

  return r.ok ? ostrzezenia(r) : [];
};

export function rachunekPreta(u: Uklad, id: string): Rachunek {
  const p = pret(u, id);

  if (daSieOtworzycSlup(u, p)) return rachunekSlupa(u, id);
  const rygiel = rygielRamy(u, id);
  const r = rachunekBelki(rygiel.policz(rygiel.poczatek));

  return { ...r, nieObejmuje: [rygiel.uwaga, ...r.nieObejmuje], uwagi: [...(maPrzykladoweZbrojenie(rygiel.poczatek) ? [informacja(PRETY_PRZYKLADOWE)] : []), ...ostrzezeniaRamy(u), ...r.uwagi] };
}

const zZelbetu = (u: Uklad): Pret[] => u.prety.filter((p) => otwieraSieJakZelbet(u, p));

export const oznaczenieElementu = (u: Uklad, p: Pret): string => (rola(u, p) === 'slup' ? p.id : oznaczenieCiagu(u, p));

export const elementyZelbetowe = (u: Uklad): Pret[] => zZelbetu(u).filter((p) => rola(u, p) === 'slup' || ciagPreta(u, p.id)[0] === p.id);

function niesprawdzonePrety(u: Uklad): string[] {
  const bezZbrojenia = elementyZelbetowe(u).filter((p) => !maWybraneZbrojenie(u, p)).map((p) => oznaczenieElementu(u, p));

  const pozaProgramem = Map.groupBy(u.prety.flatMap((p) => {
    const czemu = czemuBezOceny(u, p);

    return czemu === null ? [] : [{ id: p.id, czemu }];
  }), (q) => q.czemu);

  return [
    ...(bezZbrojenia.length > 0 ? [`Pręty ${bezZbrojenia.join(', ')} nie mają jeszcze wybranego zbrojenia, więc ich nośności nie sprawdzono. Słupom daje je dobierz z polem element, ryglowi zmien z polem element.`] : []),
    ...[...pozaProgramem].map(([czemu, prety]) => `${prety.map((q) => q.id).join(', ')}: ${czemu}`),
  ];
}

function krokiKlimatu(u: Uklad, co: 'snieg' | 'wiatr'): readonly Krok[] {
  const k = u.klimat && klimatRamy(u, u.klimat);

  return k?.ok && k[co].ok ? [...k[co].rozdzialy.flatMap((r) => r.kroki), ...k[co].schematy.flatMap((s) => s.kroki)] : [];
}

interface NazwanyElement {
  readonly id: string;
  readonly nazwa: string;
}

const nazwany = (u: Uklad, p: Pret): NazwanyElement => ({ id: oznaczenieElementu(u, p), nazwa: nazwaPoRoli(u, p) });

const pierwszyPret = (u: Uklad, { id, prety: [pierwszy] }: ElementBelkaStalowa): Pret => pret(u, wymagane(pierwszy, `pręt elementu ${id}`));

const Z_NAZWY = 3;

interface OElemencie {
  readonly nazwa: string;
  readonly tresc: string;
}

function toSamoRaz(zdaniaElementow: readonly OElemencie[]): string[] {
  return [...Map.groupBy(zdaniaElementow, (o) => o.tresc)].map(([tresc, elementy]) => {
    const nazwy = [...new Set(elementy.map((e) => e.nazwa))];

    return `${nazwy.slice(0, Z_NAZWY).join(', ')}${nazwy.length > Z_NAZWY ? ` i ${nazwy.length - Z_NAZWY} innych` : ''}: ${tresc}`;
  });
}

const zapytajZaChwile = ({ gotowe, brakuje }: PoliczoneStalowe): string => `Policzono ${gotowe.length} z ${gotowe.length + brakuje} prętów stalowych. Program liczy resztę dalej, więc zapytaj jeszcze raz za chwilę. Policzonych nie liczy od nowa.`;

function zPretow(u: Uklad): Omit<Rachunek, 'kroki' | 'zapas'> {
  const elementy = elementyZelbetowe(u).filter((p) => maWybraneZbrojenie(u, p));
  const stal = policzStalowe(u);

  const wyniki = [
    ...elementy.map((p) => ({ ...nazwany(u, p), r: rachunekPreta(u, p.id) })),
    ...(u.elementy ?? []).flatMap((e) => (e.rodzaj === 'stopa' ? [{ id: idStopy(e.wezel), nazwa: nazwaStopy(e.wezel), r: rachunekStopy(u, e.wezel) }] : [])),
    ...stal.gotowe.filter((e) => wynikPretaStalowego(u, e.id).ok).map((e) => ({ ...nazwany(u, pierwszyPret(u, e)), r: rachunekStali(u, e.id) })),
  ];

  return {
    sprawdzenia: wyniki.flatMap(({ id, nazwa, r }) => r.sprawdzenia.map((s) => ({ ...s, id: `${id}/${s.id}`, nazwa: `${nazwa}: ${s.nazwa}` }))),
    bledy: [...(stal.brakuje > 0 ? [zapytajZaChwile(stal)] : []), ...toSamoRaz(wyniki.flatMap(({ nazwa, r }) => r.bledy.map((tresc) => ({ nazwa, tresc }))))],
    niesprawdzone: [...niesprawdzonePrety(u), ...new Set(wyniki.flatMap(({ r }) => r.niesprawdzone))],
    nieObejmuje: [...(zZelbetu(u).length > 0 ? [liczonaSprezyscie(u)] : []), ...toSamoRaz(wyniki.flatMap(({ nazwa, r }) => r.nieObejmuje.map((tresc) => ({ nazwa, tresc }))))],
    uwagi: wyniki.flatMap(({ nazwa, r }) => ostrzezenia(r).map((q) => ({ ...q, tresc: `${nazwa}: ${q.tresc}` }))),
  };
}

function krokiElementu(u: Uklad, nazwa: string, zrodlo: string): readonly Krok[] {
  const oznaczenia = new Set([nazwa, ...pretyPoNazwie(u, nazwa).map((p) => oznaczenieElementu(u, p))]);
  const toTen = ({ id, nazwa: naEkranie }: NazwanyElement): boolean => oznaczenia.has(id) || naEkranie === nazwa;
  const zelbetowy = elementyZelbetowe(u).find((p) => maWybraneZbrojenie(u, p) && toTen(nazwany(u, p)));

  if (zelbetowy) return rachunekPreta(u, zelbetowy.id).kroki(zrodlo);
  const stopa = (u.elementy ?? []).find((e) => e.rodzaj === 'stopa' && toTen({ id: idStopy(e.wezel), nazwa: nazwaStopy(e.wezel) }));

  if (stopa?.rodzaj === 'stopa') return rachunekStopy(u, stopa.wezel).kroki(zrodlo);
  const stalowy = stalowe(u).find((e) => toTen(nazwany(u, pierwszyPret(u, e))));

  return stalowy ? rachunekStali(u, stalowy.id).kroki(zrodlo) : [];
}

function rachunekUkladu(u: Uklad): Rachunek {
  const w = policzKonstrukcje(u);

  if (!w.ok) {
    const poprawki = w.mechanizm?.poprawki.map((q, i) => `${i} = ${JSON.stringify(q)}`) ?? [];

    return { sprawdzenia: [], bledy: [...zdania(w.uwagi), ...(poprawki.length > 0 ? [`Pomoże jedna z poprawek, w zmien {co: popraw, nr}: ${poprawki.join('; ')}`] : [])], niesprawdzone: [], nieObejmuje: [], uwagi: [], kroki: () => [] };
  }

  let policzone: ReturnType<typeof zPretow> | null = null;
  const pretami = (): ReturnType<typeof zPretow> => (policzone ??= zPretow(u));

  return {
    get sprawdzenia() { return pretami().sprawdzenia; },
    get bledy() { return pretami().bledy; },
    get niesprawdzone() { return pretami().niesprawdzone; },
    get nieObejmuje() { return pretami().nieObejmuje; },
    get uwagi() { return [...ostrzezenia(w), ...w.uwagi, ...czegoKlimatNieDal(u).map((tresc): Uwaga => ({ poziom: 'ostrzezenie', pole: 'klimat', tresc })), ...pretami().uwagi]; },
    kroki: (id) => {
      const [p = '', ...reszta] = id.split('/');

      if (id === 'snieg' || id === 'wiatr') return krokiKlimatu(u, id);

      return reszta.length > 0 ? krokiElementu(u, p, reszta.join('/')) : krokiUkladu(w).flatMap((r) => r.czesci.flatMap((c) => c.kroki));
    },
  };
}

function profilPreta(u: Uklad, p: Pret): string | undefined {
  const s = u.przekroje.find((q) => q.id === p.przekroj);

  return jestProfilem(s) ? s.nazwa : undefined;
}

const cechyPreta = (u: Uklad, p: Pret): PolaJson => {
  const { eMPa: E, gMPa: G, alfaT, ciezarKNm3: ciezar } = cechyMaterialu(materialPreta(u, p)!);

  return { E, G, alfaT, ciezar };
};

const opisPreta = (u: Uklad, p: Pret): string => {
  const m = materialPreta(u, p);

  return [rola(u, p), `${wTekscie(dlugosc(u, p))} m`, opisPrzekroju(u, p), ...(m && jestWlasny(m) ? [`własny materiał: ${opisMaterialu(m)}`] : [])].join(', ');
};

const daneUkladu = (u: Uklad): PolaJson => ({
  nazwa: u.nazwa, kratownica: jestKratownica(u), ciezarWlasny: u.przypadki.some((p) => p.ciezarWlasny),
  ...(stropyWUkladzie(u).length > 0 && { stropy: stropyWUkladzie(u).map((q) => ({ ...q, rygle: ryglePodStropem(u, q.id), ...(!stropZgodny(u, q) && { uwaga: 'obciążenia z tego stropu ktoś zmienił ręką, nie zgadzają się z warstwami' }) })) }),
  wezly: u.wezly.map((q) => `${q.id} (${q.x}, ${q.y}${q.z === 0 ? '' : `, ${q.z}`})${q.podpora ? ' podparty' : ''}`),
  prety: u.prety.map((p) => `${p.id}: ${opisPreta(u, p)}`), ...(u.klimat && { klimat: u.klimat }), ...((u.obwiednia ?? u.klimat) && { schematy: schematy(u).map(opisSchematu) }),
});

const zKlimatuRazem = (u: Uklad): Czesc[] => schematy(u).flatMap(({ p, symbol }) => {
  const swoje = u.obciazenia.filter((o) => o.przypadek === p.id).map((o) => o.id);

  return jestZKlimatu(p) && swoje.length > 0 ? [{ id: p.id, co: `${symbol}, obciążenia policzone z klimatu: ${swoje.join(', ')}. Wartości ze stan z calosc: true` }] : [];
});

const DLUGOSC_CO_DO_M = 1e-6;

function bezOczywistych(u: Uklad, o: ObciazenieUkladu): PolaJson {
  const pominiete = new Set(['id', 'przypadek', 'zeStropu', ...(o.rodzaj === 'liniowe' && o.x1 === 0 && Math.abs(o.x2 - dlugoscCiagu(u, o.prety)) < DLUGOSC_CO_DO_M ? ['x1', 'x2'] : [])]);

  return Object.fromEntries(Object.entries(o).filter(([k]) => !pominiete.has(k)));
}

const osieObok = (poza: readonly OsPozaPretem[]): string => poza.map(({ nr }) => `, oś ${nr} stoi poza prętem i go nie obciąża`).join('');

function czesciUkladu(u: Uklad): Czesc[] {
  const zKlimatu = new Set(u.przypadki.filter(jestZKlimatu).map((p) => p.id));

  return [...u.obciazenia.filter((o) => !zKlimatu.has(o.przypadek)).map((o) => {
    const strop = stropObciazeniaRamy(o);
    const skad = u.obwiednia ? { schemat: o.przypadek } : { dzialanie: u.przypadki.find((p) => p.id === o.przypadek)?.dzialanie };

    return { id: o.id, co: `obciążenie ${JSON.stringify(zaokraglijWszystko({ ...skad, ...bezOczywistych(u, o) }))}${strop ? `, z warstw stropu ${strop.id}` : ''}${o.rodzaj === 'pojazd' && !o.przejazd ? osieObok(osiePozaPretem(o, dlugoscCiagu(u, o.prety))) : ''}` };
  }), ...zKlimatuRazem(u)];
}

function punkt(u: Uklad, v: Json, gdzie: string): Punkt {
  if (jestTekstem(v)) return wezelZ(u, v);

  if (!jestPolami(v)) throw new BladNarzedzia(zdanie`${cudze(gdzie)} to id węzła albo {x, y} w metrach.`);

  return { x: jakoLiczba(v.x, `${gdzie}.x`), y: jakoLiczba(v.y, `${gdzie}.y`), z: v.z === undefined ? 0 : jakoLiczba(v.z, `${gdzie}.z`) };
}

const pretyZ = (u: Uklad, v: Json, gdzie: string): Pret[] => {
  if (!jestLista(v)) throw new BladNarzedzia(zdanie`${cudze(gdzie)} to lista id prętów.`);

  return [...new Set(v.flatMap((nazwa) => pretyZNazwy(u, nazwa)))];
};

function miejsce(u: Uklad, { wezel, pret: idPreta, x }: PolaJson): Miejsce {
  if (wezel !== undefined) return { wezel: wezelZ(u, wezel).id };

  const prety = pretyZNazwy(u, idPreta);
  const polowa = dlugoscCiagu(u, prety.map((p) => p.id)) / 2;
  const { pret: p, x: naPrecie } = punktNaPretach(u, prety, x === undefined ? polowa : jakoLiczba(x, 'x'));

  return { pret: p.id, t: naPrecie / dlugosc(u, p) };
}

const NOWY_SCHEMAT = 'nowy';

interface WybranySchemat {
  readonly u: Uklad;
  readonly id?: string;
}

function schematObciazenia(u: Uklad, dzialanie: IdOddzialywania | undefined, schemat: Json): WybranySchemat {
  if (schemat === NOWY_SCHEMAT) return dodajSchemat(u, dzialanie ?? 'A');

  if (schemat !== undefined) {
    const wskazany = u.przypadki.find((p) => p.id === schemat) ?? schematy(u).find((s) => s.symbol === schemat)?.p;

    if (!wskazany) throw new BladNarzedzia(zdanie`Nie ma schematu ${cudze(krotko(schemat))}. Są: ${idy(u.przypadki.map((p) => p.id))}, a „${NOWY_SCHEMAT}” dodaje kolejny.`);

    if (!przyjmujeSily(u, wskazany)) throw new BladNarzedzia(zdanie`Schemat ${idy([wskazany.id])} jest tylko na temperaturę albo osiadanie. Dla siły wybierz inny: ${idy(u.przypadki.filter((p) => przyjmujeSily(u, p)).map((p) => p.id))}.`);

    return { u, id: wskazany.id };
  }

  if (!u.obwiednia) return { u };
  const tegoPochodzenia = u.przypadki.find((p) => p.dzialanie === (dzialanie ?? 'A') && !p.ciezarWlasny);

  return tegoPochodzenia ? { u, id: tegoPochodzenia.id } : dodajSchemat(u, dzialanie ?? 'A');
}

function naSwoimSchemacie(s: UkladZId, schemat: Json): UkladZId {
  const { przypadek } = s.u.obciazenia.find((o) => o.id === s.id)!;

  if (schemat !== undefined && schemat !== przypadek && schematy(s.u).find((q) => q.p.id === przypadek)?.symbol !== schemat) throw new BladNarzedzia(zdanie`Temperatura i osiadanie mają własne schematy. Pomiń schemat, a obciążenie trafi na ${idy([przypadek])}.`);

  return s;
}

function ogrzane(u: Uklad, { prety, rownomierna, roznica, roznicaBok, schemat }: PolaJson): UkladZId {
  const ogrzewane = pretyZ(u, prety, 'prety').map((p) => p.id);
  const [pierwszy, ...reszta] = ogrzewane;

  if (pierwszy === undefined) throw new BladNarzedzia(zdanie`Podaj choć jeden pręt w polu prety.`);
  const s = naSwoimSchemacie(dodajTemperature(u, [pierwszy, ...reszta]), schemat);
  const podane = { roznica: roznica ?? 0, ...(rownomierna !== undefined && { rownomierna }), ...(roznicaBok !== undefined && { roznicaBok }) };

  return { ...s, u: zmienObciazenie(s.u, s.id, ({ id, przypadek }) => przyjmij({ surowe: { id, przypadek, rodzaj: 'temperatura', prety: ogrzewane, ...podane } }, zObciazenieUkladu)) };
}

function osiadajaca(u: Uklad, { wezel: idWezla, ruch, schemat }: PolaJson): UkladZId {
  const w = wezelZ(u, idWezla);
  const trzyma = trzymaneRuchy(u, u.wezly.find((q) => q.id === w.id)?.podpora);
  const podane = jestPolami(ruch) ? Object.keys(ruch) : [];
  const obce = podane.filter((r) => !trzyma.some((t) => t === r));

  if (trzyma.length === 0) throw new BladNarzedzia(zdanie`Osiada podpora, a w węźle ${idy([w.id])} jej nie ma.`);

  if (obce.length > 0 || podane.length === 0) throw new BladNarzedzia(zdanie`Podpora ${idy([w.id])} trzyma tylko w kierunkach ${idy(trzyma)}, więc tylko w nich można ją przesunąć.`);
  const s = naSwoimSchemacie(dodajOsiadanie(u, w.id), schemat);

  return { ...s, u: zmienObciazenie(s.u, s.id, (o) => przyjmij({ surowe: { ...o, ruch } }, zObciazenieUkladu)) };
}

function dodajObciazenie(u0: Uklad, dane: PolaJson): UkladZId {
  if (dane.prety !== undefined) return ogrzane(u0, dane);

  if (dane.ruch !== undefined) return osiadajaca(u0, dane);
  const kierunek = dane.kierunek === undefined ? 'dol' : jakoTekst(dane.kierunek, 'kierunek', KIERUNKI_ID);
  const dzialanie = dane.dzialanie === undefined ? undefined : jakoTekst(dane.dzialanie, 'dzialanie', ODDZIALYWANIA);
  const { u, id: schemat } = schematObciazenia(u0, dzialanie, dane.schemat);
  const zPochodzeniem = (s: UkladZId): UkladZId => (schemat !== undefined || dzialanie === undefined ? s : { ...s, u: ustawPochodzenie(s.u, s.id, dzialanie) });

  if (dane.q !== undefined) {
    const [pierwszy, ...dalsze] = pretyZNazwy(u, dane.pret);
    const prety = [pierwszy, ...dalsze].map((p) => p.id);
    const s = dodajRozlozone(u, pierwszy.id, jakoLiczba(dane.q, 'q'), kierunek, schemat);
    const naCalym = dalsze.length > 0 && { prety, x2: dlugoscCiagu(u, prety) };
    const pola = Object.fromEntries((['x1', 'x2', 'q1', 'q2', 'nazwa'] as const).flatMap((k) => (dane[k] === undefined ? [] : [[k, dane[k]]])));

    return zPochodzeniem({ ...s, u: { ...s.u, obciazenia: s.u.obciazenia.map((o) => (o.id === s.id ? { ...o, ...naCalym, ...pola } : o)) } });
  }

  if (dane.P !== undefined) return zPochodzeniem(dodajSile(u, miejsce(u, dane), jakoLiczba(dane.P, 'P'), kierunek, schemat));

  if (dane.M !== undefined) return zPochodzeniem(dodajMoment(u, miejsce(u, dane), jakoLiczba(dane.M, 'M'), schemat));
  throw new BladNarzedzia(zdanie`Obciążenie konstrukcji to {pret, q}, {wezel lub pret i x, P}, {wezel lub pret i x, M}, {prety, rownomierna} albo {wezel, ruch}. Pola podaje opis.`);
}

const opisSchematu = ({ p, symbol, nazwa }: Schemat): string => `${p.id}: ${[symbol === p.id ? '' : symbol, nazwa, p.dzialanie, p.grupa === undefined ? '' : `naraz działa jeden z grupy ${p.grupa}`, jestZKlimatu(p) ? 'policzony z klimatu' : ''].filter(Boolean).join(', ')}`;

const zMiejscowosci = z.object({ miejscowosc: z.string() });

function wPodanejMiejscowosci(przed: UstawieniaKlimatu, wartosc: Json): UstawieniaKlimatu {
  const podana = zMiejscowosci.safeParse(wartosc);

  if (!podana.success) return przed;
  const { miejscowosc } = podana.data;

  if (!MIASTA.some((m) => m.nazwa === miejscowosc)) throw new BladNarzedzia(zdanie`Program nie zna klimatu miejscowości ${cudze(miejscowosc)}. Zna: ${cytat(MIASTA.map((m) => m.nazwa).join(', '))}. Dla innej podaj strefy i wysokość z mapy normy.`);

  return wMiejscowosci(miejscowosc)(przed);
}

function ustawKlimat(u0: Uklad, kroki: readonly string[], wartosc: Json): Uklad {
  if (kroki.length === 0 && wartosc === null) return usunKlimat(u0);
  const u = zObwiednia(u0);
  const [pierwszy] = kroki;
  const przed = wPodanejMiejscowosci(u.klimat ?? KLIMAT_NA_POCZATEK, pierwszy === undefined ? wartosc : { [pierwszy]: wartosc });
  const klimat = przyjmij(kroki.length === 0 ? { surowe: scalone(przed, wartosc) } : ustawPole(przed, kroki, wartosc), zUstawieniaKlimatu);
  const r = u.klimat ? { ok: true as const, uklad: zKlimatem({ ...u, klimat }) } : polozKlimat(u, klimat);

  if (!r.ok) throw new BladNarzedzia(zdanie`Śniegu i wiatru nie położono. ${cytat(r.powod)}`);

  return r.uklad;
}

function stropZ(u: Uklad, id: string): Strop {
  const s = stropyWUkladzie(u).find((q) => q.id === id);

  if (!s) throw new BladNarzedzia(zdanie`Na ryglach tej konstrukcji nie leży strop ${cudze(id)}. Są: ${idy(stropyWUkladzie(u).map((q) => q.id))}.`);

  return s;
}

function dodanyStrop(u: Uklad, { rygle, szerokosc, ...reszta }: PolaJson): Dodane<Uklad> {
  const prety = pretyZ(u, rygle, 'rygle');
  const inne = prety.filter((p) => rola(u, p) !== 'rygiel').map((p) => p.id);

  if (inne.length > 0) throw new BladNarzedzia(zdanie`Strop leży na ryglach, a ${idy(inne)} nimi nie są.`);
  const s = dodajStropRamie(u, prety.map((p) => p.id));
  const strop = stropObciazeniaRamy(s.u.obciazenia.find((o) => o.id === s.id)!)!;
  const rozklad = szerokosc === undefined ? strop.rozklad : { ...strop.rozklad, szerokosc };

  return dodana(ulozStrop(s.u, przyjmij({ surowe: { ...strop, rozklad, ...reszta } }, zStropRygla)), strop.id);
}

function nazwaProfilu(v: Json, gdzie: string): string {
  if (jestTekstem(v) && PROFILE.has(v)) return v;
  throw new BladNarzedzia(zdanie`${cudze(gdzie)} to nazwa profilu z katalogu, na przykład HEB 200. Serie: ${idy(SERIE_PRETOW)}. Programowi nie jest znany ${cudze(krotko(v))}.`);
}

const zCechy = z.object({ E: z.number().positive(), G: z.number().positive(), alfaT: z.number().nonnegative(), ciezar: z.number().nonnegative() });

function ustawCechy(u: Uklad, p: Pret, kroki: readonly string[], wartosc: Json): Uklad {
  const ten = new Set([p.id]);

  if (kroki.length === 0 && wartosc === null) return zZwyklegoMaterialu(u, ten);
  const przed = zCechy.parse(cechyPreta(u, p));
  const podane: Json = kroki.length === 0 ? wartosc : { [kroki[0]!]: wartosc };
  const po = przyjmij({ surowe: scalone(przed, podane) }, zCechy);
  const G = jestPolami(podane) && podane.G === undefined ? (przed.G * po.E) / przed.E : po.G;

  return zmienMaterial(u, ten, () => ({ eMPa: po.E, gMPa: G, alfaT: po.alfaT, ciezarKNm3: po.ciezar }));
}

const zUstawieniaStali = zElementBelkaStalowa.pick({ gatunek: true, gornyPas: true, obciazenieNa: true, metoda: true, ugiecieGraniczne: true, oparcie: true, zebra: true });

const ustawieniaStali = (u: Uklad, id: string): PolaJson | undefined => {
  const e = elementStaliPreta(u, id);

  return e ? { gatunek: e.gatunek, gornyPas: e.gornyPas, ...zalozeniaBelki(e), oparcie: e.oparcie, zebra: e.zebra } : undefined;
};

function ustawStal(u: Uklad, id: string, kroki: readonly string[], wartosc: Json): Uklad {
  const teraz = ustawieniaStali(u, id);

  if (!teraz) throw new BladNarzedzia(zdanie`Pręt ${idy([id])} nie jest stalowy. Najpierw daj mu profil z tablic, polem profil.`);

  return ustawStalPreta(u, [id], przyjmij(ustawPole(teraz, kroki, wartosc), zUstawieniaStali));
}

function ustawPolaUkladu(u: Uklad, kroki: readonly string[], wartosc: Json, gdzie: string): Uklad {
  const [a, b, c] = kroki;

  if (a === 'kratownica') return ustawKratownice(u, wartosc === true);

  if (a === 'ciezarWlasny') return zCiezarem(u, wartosc === true);

  if (a === 'wezly' && b !== undefined && kroki.length === 3) {
    const w = wezelZ(u, b);

    if (c === 'podpora') return ustawPodpore(u, new Set([b]), wartosc === null ? null : { rodzaj: jakoTekst(wartosc, gdzie, PODPORY), kat: 0, wBok: false });

    if (c === 'x' || c === 'y' || c === 'z') return osadzWezel(przesunWezel(u, b, { ...w, [c]: jakoLiczba(wartosc, gdzie) }), b);
  }

  if (a === 'prety' && b !== undefined && kroki.length >= 3) {
    const prety = pretyZNazwy(u, b);
    const [p, ...dalsze] = prety;

    if (dalsze.length > 0 && c === 'dlugosc') throw new BladNarzedzia(zdanie`${cudze(b)} składa się z prętów ${idy(prety.map((q) => q.id))}. Podaj długość każdego osobno.`);

    if (p.id !== b) return prety.reduce((w, { id }) => ustawPolaUkladu(w, [a, id, ...kroki.slice(2)], wartosc, gdzie), u);

    if (c === 'dlugosc') return ustawDlugosc(u, b, jakoLiczba(wartosc, gdzie));

    if (c === 'profil') return ustawProfil(u, new Set([b]), wartosc === null ? null : nazwaProfilu(wartosc, gdzie));

    if (c === 'material') return ustawCechy(u, p, kroki.slice(3), wartosc);

    if (c === 'stal') return ustawStal(u, b, kroki.slice(3), wartosc);

    if (c === 'przekroj') {
      const s = u.przekroje.find((q) => q.id === p.przekroj);

      if (kroki.length > 3 && s?.rodzaj !== 'ksztalt') throw new BladNarzedzia(zdanie`Pręt ${idy([b])} nie ma kształtu z betonu. Podaj cały przekrój jako obiekt.`);

      return ustawKsztalt(u, new Set([b]), przyjmij(ustawPole(s?.rodzaj === 'ksztalt' ? s.ksztalt : {}, kroki.slice(3), wartosc), zPrzekroj));
    }
  }

  if (a === 'klimat') return ustawKlimat(u, kroki.slice(1), wartosc);

  if (a === 'stropy' && b !== undefined) return ulozStrop(u, ustawPoleStropu(stropZ(u, b), kroki.slice(2), wartosc));

  if (a === 'obciazenia' && b !== undefined && c !== undefined) {
    if (!u.obciazenia.some((o) => o.id === b)) throw new BladNarzedzia(zdanie`Nie ma obciążenia ${cudze(b)}. Są: ${idy(u.obciazenia.map((o) => o.id))}.`);

    return zmienObciazenie(u, b, (o) => przyjmij(ustawPole(o, kroki.slice(2), wartosc), zObciazenieUkladu));
  }

  return uporzadkuj(przyjmijUklad(ustawPole(u, kroki, wartosc)));
}

export const edytorUkladu: Edytor<Uklad> = {
  co: 'konstrukcja z prętów',
  dane: daneUkladu,
  pola: (u) => ({ ...u, stropy: stropyWUkladzie(u), kratownica: jestKratownica(u), ciezarWlasny: u.przypadki.some((p) => p.ciezarWlasny), prety: u.prety.map((p) => ({ ...p, dlugosc: zaokraglij(dlugosc(u, p)), profil: profilPreta(u, p), material: cechyPreta(u, p), stal: ustawieniaStali(u, p.id) })) }),
  czesci: czesciUkladu,
  rachunek: rachunekUkladu,
  liczby: najwiekszeWPretach,
  sily: (u, x) => silyWPretach(u, null, x),
  statecznosc: statecznoscKonstrukcji,
  ustaw: ustawPolaUkladu,
  dodaj: (u, rodzaj, dane) => {
    switch (rodzaj) {
      case 'pret': {
        const s = dodajPret(u, punkt(u, dane.od, 'od'), punkt(u, dane.do, 'do'), dane.kratownica === undefined ? undefined : dane.kratownica === true, dane.profil === undefined ? undefined : nazwaProfilu(dane.profil, 'profil'));

        if (s.pret === null) throw new BladNarzedzia(zdanie`Taki pręt już jest albo nie ma długości.`);

        return dodana(s.u, s.pret);
      }

      case 'podpora': {
        const w = wezelZ(u, dane.wezel);

        return dodana(ustawPodpore(u, new Set([w.id]), { rodzaj: dane.rodzaj === undefined ? 'przegubowaNieprzesuwna' : jakoTekst(dane.rodzaj, 'rodzaj', PODPORY), kat: dane.kat === undefined ? 0 : jakoLiczba(dane.kat, 'kat'), wBok: false }), w.id);
      }

      case 'przegub': {
        if (dane.wezel !== undefined) {
          const w = wezelZ(u, dane.wezel);

          return dodana(przelaczPrzegubWezla(u, w.id), w.id);
        }

        const prety = pretyZNazwy(u, dane.pret);
        const koniec = jakoTekst(dane.koniec, 'koniec', ['od', 'do']);
        const p = koniec === 'od' ? prety[0] : ostatni(prety);

        return dodana(przelaczPrzegub(u, p.id, koniec), p.id);
      }

      case 'obciazenie': {
        const s = dodajObciazenie(u, dane);

        return dodana(s.u, s.id);
      }

      case 'klimat': return dodana(ustawKlimat(u, [], dane), 'klimat');
      case 'strop': return dodanyStrop(u, dane);
      case 'stopa': {
        const { id } = wezelZ(u, dane.wezel);
        const doly = u.prety.flatMap((p) => (daSieOtworzycSlup(u, p) ? podstawa(u, [p.id]) ?? [] : []));

        if (!doly.includes(id)) throw new BladNarzedzia(zdanie`Stopa staje pod żelbetowym słupem, w węźle z podporą. Takie są: ${idy(doly)}.`);
        const rama = zObwiednia(u);
        const po = zeStopaRamy(rama, id);

        if (po === rama) throw new BladNarzedzia(zdanie`Pod węzłem ${idy([id])} stopa już jest: ${idy([idStopy(id)])}.`);

        return dodana(po, idStopy(id));
      }

      default: return nieDodaje('Konstrukcja', DO_DODANIA)(rodzaj);
    }
  },
  usun: (u, id) => {
    const stopa = stopaPoNazwie(u, id);

    if (stopa) return { ...u, elementy: (u.elementy ?? []).filter((e) => e !== stopa) };

    const zeStropu = u.obciazenia.find((o) => stropObciazeniaRamy(o)?.id === id);

    if (zeStropu) return usun(u, new Set(razemZeStropem(u, zeStropu.id)));

    const nazwane = [...pretyPoNazwie(u, id), wezelPoNazwie(u, id)].flatMap((q) => (q ? [q.id] : []));
    const usuwane = nazwane.length > 0 ? nazwane : u.obciazenia.some((o) => o.id === id) ? razemZeStropem(u, id) : [];

    if (usuwane.length === 0) throw new BladNarzedzia(zdanie`Nie ma ${cudze(id)}. Pręty: ${idy(oznaczeniaPretow(u))}. Obciążenia: ${idy(u.obciazenia.map((o) => o.id))}.`);
    const po = usun(u, new Set(usuwane));

    if (po.prety.length === 0) throw new BladNarzedzia(zdanie`To był ostatni pręt. Zamiast usuwać wszystko, otwórz nowy dokument.`);

    return po;
  },
  popraw: (u, nr) => {
    const pusto = czemuNieZmieniono(u);

    if (pusto) throw new BladNarzedzia(pusto);
    const w = policzKonstrukcje(u);
    const poprawka = w.ok ? undefined : w.mechanizm?.poprawki[nr];

    if (!poprawka) throw new BladNarzedzia(w.ok ? zdanie`Ta konstrukcja stoi, więc nie ma czego poprawiać.` : zdanie`Nie ma poprawki ${nr}.`);

    return uporzadkuj(zmienUklad(u, poprawka));
  },
};

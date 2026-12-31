import { jestLista, jestPolami, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import { laczySame, powiel, wytnij } from '@strzemie/edycja/powiel';
import { powtorzone, type Przeksztalcenie } from '@strzemie/edycja/przeksztalcenie';
import { OSIE, type Punkt } from '@strzemie/edycja/uklad';
import { GRANICE } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { krotko } from '../slowami.ts';
import { BladNarzedzia } from '../typ.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';
import { dodana, jakoLiczba, jakoTekst, type Dodane } from './typ.ts';

const liczbaAlboZero = (v: Json, gdzie: string): number => (v === undefined ? 0 : jakoLiczba(v, gdzie));

function trojka(v: Json, gdzie: string): Punkt {
  if (!jestPolami(v)) throw new BladNarzedzia(zdanie`${cudze(gdzie)} to {x, y, z} w metrach. Pominięte znaczy zero.`);

  return { x: liczbaAlboZero(v.x, `${gdzie}.x`), y: liczbaAlboZero(v.y, `${gdzie}.y`), z: liczbaAlboZero(v.z, `${gdzie}.z`) };
}

function srodek(u: Uklad, v: Json): Punkt {
  const w = jestTekstem(v) ? u.wezly.find((q) => q.id === v) : undefined;

  return w ? { x: w.x, y: w.y, z: w.z } : trojka(v, 'obrot.srodek');
}

function dokad(u: Uklad, { przesun, lustro, obrot }: PolaJson): Przeksztalcenie {
  if (przesun !== undefined) return { rodzaj: 'przesuniecie', o: trojka(przesun, 'przesun') };

  if (jestPolami(lustro)) return { rodzaj: 'lustro', os: jakoTekst(lustro.os, 'lustro.os', OSIE), miejsce: jakoLiczba(lustro.miejsce, 'lustro.miejsce') };

  if (jestPolami(obrot)) return { rodzaj: 'obrot', wokol: jakoTekst(obrot.wokol, 'obrot.wokol', OSIE), srodek: srodek(u, obrot.srodek), stopnie: jakoLiczba(obrot.stopnie, 'obrot.stopnie') };
  throw new BladNarzedzia(zdanie`Kopia to {przesun: {x, y, z}}, {lustro: {os, miejsce}} albo {obrot: {wokol, srodek, stopnie}}. Pola podaje opis.`);
}

function ileRazy(v: Json): number {
  const [najmniej, najwiecej] = GRANICE.ileKopii.zakres;
  const razy = v === undefined ? 1 : jakoLiczba(v, 'razy');

  if (!Number.isInteger(razy) || razy < najmniej || razy > najwiecej) throw new BladNarzedzia(zdanie`razy to liczba całkowita od ${najmniej} do ${najwiecej}.`);

  return razy;
}

function wybrane(u: Uklad, v: Json): string[] {
  const sa = u.prety.map((p) => p.id);

  if (v === undefined) return sa;

  if (!jestLista(v)) throw new BladNarzedzia(zdanie`${cudze('prety')} to lista id prętów.`);
  const obcy = v.find((id) => !jestTekstem(id) || !sa.includes(id));

  if (obcy !== undefined) throw new BladNarzedzia(zdanie`Nie ma pręta ${cudze(krotko(obcy))}. Są: ${idy(sa)}.`);

  return v.filter(jestTekstem);
}

export function dodanaKopia(u: Uklad, dane: PolaJson): Dodane<Uklad> {
  const kawalek = wytnij(u, wybrane(u, dane.prety));

  if (kawalek === null) throw new BladNarzedzia(zdanie`Nie ma czego kopiować. Podaj pręty.`);
  const jak = powtorzone(dokad(u, dane), ileRazy(dane.razy));
  const po = powiel(u, { kawalek, jak, polacz: dane.polacz === undefined ? laczySame(jak) : dane.polacz === true });
  const [pierwszy] = po.prety;

  if (pierwszy === undefined) throw new BladNarzedzia(zdanie`Kopia leży dokładnie na prętach, które już stoją, więc nic nie doszło.`);

  return dodana(po.u, pierwszy);
}

import { jestProfilemBelki, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';

const TO_SAMO_MIEJSCE_M = 1e-6;

const oparta = ({ podpora }: Uklad['wezly'][number]): boolean => podpora?.wiezy.y === 'zablokowany' && podpora.wiezy.wokolZ === 'wolny' && !podpora.obrot;

const jakStrop = (L: number) => (o: ObciazenieUkladu): boolean =>
  o.rodzaj === 'liniowe' && o.x1 === 0 && Math.abs(o.x2 - L) < TO_SAMO_MIEJSCE_M && o.q1 === o.q2 && o.q1 >= 0 && !o.kat && !o.pochylenie && !o.mimosrod;

export function jestSamaBelkaStalowa({ prety, elementy, wezly, obciazenia, przekroje }: Pick<Uklad, 'prety' | 'elementy' | 'wezly' | 'obciazenia' | 'przekroje'>): boolean {
  const [pret, ...inne] = prety;
  const [element, ...inneElementy] = elementy ?? [];

  if (!pret || inne.length > 0 || element?.rodzaj !== 'belkaStalowa' || inneElementy.length > 0) return false;

  if (!jestProfilemBelki(przekroje.find((p) => p.id === pret.przekroj))) return false;
  const [od, dokad] = [pret.od, pret.do].map((id) => wezly.find((w) => w.id === id));

  return od !== undefined && dokad !== undefined && [od, dokad].every(oparta) && od.y === dokad.y && obciazenia.every(jakStrop(Math.hypot(dokad.x - od.x, dokad.z - od.z)));
}

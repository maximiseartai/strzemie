import { TABELA_ODDZIALYWAN } from '@strzemie/silnik';
import { jestZKlimatu, relacjaPrzypadku, zRelacja, type ObciazenieUkladu, type PrzypadekUkladu, type Uklad, type UstawieniaKlimatu } from '@strzemie/uklady';
import { zDaneHali, type DaneHali } from './dane.ts';
import { halaZRamy, naRame, type Odpowiedz } from './rama.ts';
import { policzSnieg } from './snieg.ts';
import { policzWiatr } from './wiatr.ts';
import type { Czesc, Grupa, Schemat } from './wynik.ts';

type Rama = Pick<Uklad, 'wezly' | 'prety'>;

export interface KlimatNaRamie {
  dane: DaneHali;
  snieg: Czesc;
  wiatr: Czesc;
  przypadki: PrzypadekUkladu[];
  obciazenia: ObciazenieUkladu[];
}

const RODZINY = ['snieg', 'wiatr'] as const satisfies readonly Grupa[];

const nalezyDo = (rodzina: Grupa) => (p: PrzypadekUkladu): boolean => TABELA_ODDZIALYWAN[p.dzialanie].grupa === rodzina;

export const schematyCzesci = (c: Czesc): readonly Schemat[] => (c.ok ? c.schematy : []);

export function daneHali(rama: Rama, ustawienia: UstawieniaKlimatu): Odpowiedz<{ dane: DaneHali }> {
  const zRamy = halaZRamy(rama);

  if (!zRamy.ok) return zRamy;
  const dane = zDaneHali.safeParse({ ...ustawienia, hala: { ...ustawienia.hala, ...zRamy.hala } });

  return dane.success ? { ok: true, dane: dane.data } : { ok: false, powod: dane.error.issues[0]!.message };
}

function policz(rama: Rama, ustawienia: UstawieniaKlimatu): Odpowiedz<KlimatNaRamie> {
  const hala = daneHali(rama, ustawienia);

  if (!hala.ok) return hala;
  const [snieg, wiatr] = [policzSnieg(hala.dane), policzWiatr(hala.dane)];
  const naPretach = naRame([...schematyCzesci(snieg), ...schematyCzesci(wiatr)], hala.dane.hala, rama);

  return naPretach.ok ? { ...naPretach, dane: hala.dane, snieg, wiatr } : naPretach;
}

const pamiec = new WeakMap<Uklad['prety'], { wezly: Uklad['wezly']; ustawienia: UstawieniaKlimatu; wynik: Odpowiedz<KlimatNaRamie> }>();

export function klimatRamy(rama: Rama, ustawienia: UstawieniaKlimatu): Odpowiedz<KlimatNaRamie> {
  const jest = pamiec.get(rama.prety);

  if (jest && jest.wezly === rama.wezly && jest.ustawienia === ustawienia) return jest.wynik;
  const wynik = policz(rama, ustawienia);
  pamiec.set(rama.prety, { wezly: rama.wezly, ustawienia, wynik });

  return wynik;
}

function zRodzina(u: Uklad, k: KlimatNaRamie, rodzina: Grupa): Uklad {
  const swoj = nalezyDo(rodzina);
  const wlasne = new Set(u.przypadki.filter((p) => !jestZKlimatu(p)).map((p) => p.id));
  const pominiete = new Set(u.klimat?.pominiete);
  const policzone = k.przypadki.filter(swoj);
  const dotychczasowy = u.przypadki.find((p) => swoj(p) && jestZKlimatu(p));

  const nowe = new Map(policzone.filter((p) => !wlasne.has(p.id) && !pominiete.has(p.id))
    .map((p) => [p.id, zRelacja({ ...p, zKlimatu: true }, p.dzialanie, relacjaPrzypadku(dotychczasowy ?? p))]));

  const zastapione = new Set(u.przypadki.filter((p) => swoj(p) && jestZKlimatu(p)).map((p) => p.id));
  const dzialanie = policzone[0]?.dzialanie;

  const zostaja = u.przypadki.flatMap((p): PrzypadekUkladu[] => {
    if (zastapione.has(p.id)) return nowe.has(p.id) ? [nowe.get(p.id)!] : [];

    return [dzialanie !== undefined && swoj(p) && p.dzialanie !== dzialanie ? zRelacja(p, dzialanie, relacjaPrzypadku(p)) : p];
  });

  return {
    ...u, przypadki: [...zostaja, ...[...nowe.values()].filter((p) => !zastapione.has(p.id))],
    obciazenia: [...u.obciazenia.filter((o) => !zastapione.has(o.przypadek)), ...k.obciazenia.filter((o) => nowe.has(o.przypadek))],
  };
}

export function zKlimatem(u: Uklad): Uklad {
  if (!u.klimat) return u;
  const k = klimatRamy(u, u.klimat);

  return k.ok ? RODZINY.reduce((s, rodzina) => (k[rodzina].ok ? zRodzina(s, k, rodzina) : s), u) : u;
}

const BEZ_OBCIAZEN: Uklad['przypadki'] = [{ id: 'A', nazwa: '', dzialanie: 'A' }];

function bezPrzypadkow(u: Uklad, zbedny: (p: PrzypadekUkladu) => boolean): Uklad {
  const usuniete = new Set(u.przypadki.filter(zbedny).map((p) => p.id));
  const przypadki = u.przypadki.filter((p) => !usuniete.has(p.id));

  return { ...u, przypadki: przypadki.length > 0 ? przypadki : BEZ_OBCIAZEN, obciazenia: u.obciazenia.filter((o) => !usuniete.has(o.przypadek)) };
}

export function polozKlimat(u: Uklad, ustawienia: UstawieniaKlimatu): Odpowiedz<{ uklad: Uklad }> {
  const k = klimatRamy(u, ustawienia);

  if (!k.ok) return k;
  const policzone = RODZINY.filter((rodzina) => k[rodzina].ok);
  const pierwszyRaz = u.klimat === undefined;
  const bez = bezPrzypadkow(u, (p) => jestZKlimatu(p) || (pierwszyRaz && policzone.some((rodzina) => nalezyDo(rodzina)(p))));

  return { ok: true, uklad: zKlimatem({ ...bez, klimat: ustawienia }) };
}

export function usunKlimat(uklad: Uklad): Uklad {
  const { klimat: _, ...u } = uklad;

  return bezPrzypadkow(u, (p) => jestZKlimatu(p));
}

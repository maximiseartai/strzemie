import { krokiStopy, rodzajSprawdzenia, type DaneStopy, type Krok, type RodzajSprawdzeniaStopy, type RozdzialStopy, type WynikStopy, type WynikZestawu } from '@strzemie/silnik';
import { krokiSlupaUkladu, type SlupUkladu } from '@strzemie/uklady';

type CzesciRozdzialu = readonly [rozdzial: string, czesc?: number];

const zginanie = (czesc: 0 | 1): readonly CzesciRozdzialu[] => [['slup-smuklosc', czesc], ['slup-imperfekcje', czesc], ['slup-momenty', czesc], ['slup-nosnosc', czesc]];

const RACHUNEK: readonly { id: RegExp; ile: (z: WynikZestawu) => number; gdzie: readonly CzesciRozdzialu[] }[] = [
  { id: /^silaSlupa$/, ile: (z) => z.sila, gdzie: [['slup-sily'], ['slup-nosnosc', 2]] },
  { id: /^zginanieSlupa-pion$/, ile: (z) => z.kierunki.pion.wytezenie, gdzie: zginanie(0) },
  { id: /^zginanieSlupa-bok$/, ile: (z) => z.kierunki.bok.wytezenie, gdzie: zginanie(1) },
  { id: /^zginanieUkosneSlupa$/, ile: (z) => z.ukosne.wytezenie, gdzie: [['slup-ukosne']] },
  { id: /^scinanieSlupa-pion$/, ile: (z) => z.scinanie.pion.VEd / z.scinanie.pion.VRd, gdzie: [['slup-scinanie', 0]] },
  { id: /^scinanieSlupa-bok$/, ile: (z) => z.scinanie.bok.VEd / z.scinanie.bok.VRd, gdzie: [['slup-scinanie', 1]] },
  { id: /^skrecanieSlupa$/, ile: (z) => z.skrecanie?.wytezenie ?? 0, gdzie: [['slup-skrecanie']] },
  { id: /^rysySlupa$/, ile: (z) => z.rysa?.w ?? 0, gdzie: [['slup-rysy', 0]] },
  { id: /^skrocenieSlupa$/, ile: (z) => z.rysa?.sily.N ?? 0, gdzie: [['slup-rysy', 1]] },
  { id: /^pozar-slup$/, ile: () => 0, gdzie: [['slup-pozar']] },
];

export function krokiWarunkuSlupa(s: SlupUkladu, id: string): { kroki: Krok[]; zestaw: string } | null {
  const r = RACHUNEK.find((q) => q.id.test(id));

  if (!r) return null;
  const nr = s.wynik.zestawy.reduce((naj, z, i) => (r.ile(z) > r.ile(s.wynik.zestawy[naj]!) ? i : naj), 0);
  const wszystkie = krokiSlupaUkladu(s, nr);

  return { zestaw: s.dane.zestawy[nr]!.nazwa, kroki: r.gdzie.flatMap(([rozdzial, czesc]) => {
    const { czesci = [] } = wszystkie.find((x) => x.id === rozdzial) ?? {};

    return (czesc === undefined ? czesci : czesci.slice(czesc, czesc + 1)).flatMap((c) => c.kroki);
  }) };
}

const ROZDZIAL: Readonly<Record<RodzajSprawdzeniaStopy, RozdzialStopy['id']>> = {
  naprezeniePodStopa: 'grunt', nosnoscZOdplywem: 'grunt', nosnoscBezOdplywu: 'grunt', nosnoscWarstwy: 'warstwy', wyparcieDna: 'grunt',
  osiadanieStopy: 'osiadanie', przesuwStopy: 'przesuw', obrotStopy: 'przesuw',
  odrywanieStopy: 'naprezenia', rdzenStopy: 'naprezenia', rdzenZeZmiennymi: 'naprezenia',
  zakotwienieStopy: 'zakotwienie', przebicieStopy: 'przebicie', przebiciePrzyLicu: 'przebicie', scinanieStopy: 'scinanie', rysyStopy: 'rysy',
  zginanieStopy: 'zginanie', minimumStopy: 'zginanie', rozstawStopy: 'zginanie', odstepStopy: 'zginanie', otulinaStopy: 'zginanie', srednicaStopy: 'zginanie',
  dociskSlupa: 'polaczenie', rozszczepienieStopy: 'polaczenie', stykSlupa: 'polaczenie', zakotwienieSlupa: 'polaczenie', zakladSlupa: 'polaczenie',
};

const ROZDZIALY = {
  dane: true, obciazenia: true, naprezenia: true, grunt: true, warstwy: true, osiadanie: true, przesuw: true, zginanie: true, zakotwienie: true, przebicie: true, scinanie: true, rysy: true, polaczenie: true,
} as const satisfies Record<RozdzialStopy['id'], true>;

const jestRozdzialem = (id: string): id is RozdzialStopy['id'] => id in ROZDZIALY;

export const rozdzialWarunku = (id: string): RozdzialStopy['id'] => (jestRozdzialem(id) ? id : ROZDZIAL[rodzajSprawdzenia(id)]);

const KIERUNEK = /-([BL])$/;

const CZESCI_POLACZENIA: Readonly<Partial<Record<RodzajSprawdzeniaStopy, readonly string[]>>> = {
  dociskSlupa: ['Docisk'], rozszczepienieStopy: ['Docisk', 'Rozszczepienie'], stykSlupa: ['Styk'], zakotwienieSlupa: ['Pręty startowe'], zakladSlupa: ['Pręty startowe'],
};

const Z_NAPREZEN: ReadonlySet<RozdzialStopy['id']> = new Set(['grunt', 'warstwy']);

export interface RachunekStopy {
  readonly kroki: Krok[];
  readonly dlaCzego: string | undefined;
}

export function krokiWarunkuStopy(dane: DaneStopy, wynik: WynikStopy, id: string): RachunekStopy {
  const rozdzialy = krokiStopy(dane, wynik);
  const czesci = (ktory: RozdzialStopy['id']): RozdzialStopy['czesci'] => rozdzialy.find((r) => r.id === ktory)?.czesci ?? [];
  const rozdzial = rozdzialWarunku(id);
  const kierunek = KIERUNEK.exec(id)?.[1];
  const polaczenie = CZESCI_POLACZENIA[rodzajSprawdzenia(id)];
  const zPolaczenia = polaczenie && czesci(rozdzial).filter(({ nazwa }) => polaczenie.some((poczatek) => nazwa.startsWith(poczatek)));
  const wlasne = zPolaczenia ?? (kierunek === undefined ? czesci(rozdzial) : czesci(rozdzial).filter((c) => c.nazwa.startsWith(`Kierunek ${kierunek},`)).slice(0, 1));

  return { kroki: [...(Z_NAPREZEN.has(rozdzial) ? czesci('naprezenia') : []), ...wlasne].flatMap((c) => c.kroki), dlaCzego: wlasne[0]?.nazwa };
}

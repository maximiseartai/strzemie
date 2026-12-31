import { rodzajSprawdzenia, type Krok, type RodzajSprawdzeniaStopy, type RozdzialStopy, type WynikZestawu } from '@strzemie/silnik';
import { krokiSlupaUkladu, type SlupUkladu } from '@strzemie/uklady';

const RACHUNEK: readonly { id: RegExp; ile: (z: WynikZestawu) => number; rozdzialy: readonly string[]; czesc?: 0 | 1 }[] = [
  { id: /^silaSlupa$/, ile: (z) => z.sila, rozdzialy: ['slup-sily'] },
  { id: /^zginanieSlupa-pion$/, ile: (z) => z.kierunki.pion.wytezenie, rozdzialy: ['slup-smuklosc', 'slup-imperfekcje', 'slup-momenty', 'slup-nosnosc'], czesc: 0 },
  { id: /^zginanieSlupa-bok$/, ile: (z) => z.kierunki.bok.wytezenie, rozdzialy: ['slup-smuklosc', 'slup-imperfekcje', 'slup-momenty', 'slup-nosnosc'], czesc: 1 },
  { id: /^zginanieUkosneSlupa$/, ile: (z) => z.ukosne.wytezenie, rozdzialy: ['slup-ukosne'] },
  { id: /^scinanieSlupa-pion$/, ile: (z) => z.scinanie.pion.VEd / z.scinanie.pion.VRd, rozdzialy: ['slup-scinanie'], czesc: 0 },
  { id: /^scinanieSlupa-bok$/, ile: (z) => z.scinanie.bok.VEd / z.scinanie.bok.VRd, rozdzialy: ['slup-scinanie'], czesc: 1 },
  { id: /^rysySlupa$/, ile: (z) => z.rysa?.w ?? 0, rozdzialy: ['slup-rysy'], czesc: 0 },
  { id: /^skrocenieSlupa$/, ile: (z) => z.rysa?.sily.N ?? 0, rozdzialy: ['slup-rysy'], czesc: 1 },
  { id: /^pozar-slup$/, ile: () => 0, rozdzialy: ['slup-pozar'] },
];

export function krokiWarunkuSlupa(s: SlupUkladu, id: string): { kroki: Krok[]; zestaw: string } | null {
  const r = RACHUNEK.find((q) => q.id.test(id));

  if (!r) return null;
  const nr = s.wynik.zestawy.reduce((naj, z, i) => (r.ile(z) > r.ile(s.wynik.zestawy[naj]!) ? i : naj), 0);
  const wszystkie = krokiSlupaUkladu(s, nr);

  return { zestaw: s.dane.zestawy[nr]!.nazwa, kroki: r.rozdzialy.flatMap((q) => {
    const { czesci = [] } = wszystkie.find((x) => x.id === q) ?? {};

    return (r.czesc === undefined ? czesci : czesci.slice(r.czesc, r.czesc + 1)).flatMap((c) => c.kroki);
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

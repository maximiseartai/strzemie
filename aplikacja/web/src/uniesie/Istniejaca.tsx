/** Co wiadomo o belce, która już stoi. „Nie wiem” jest tu taką samą odpowiedzią jak każda inna. */
import { stalGatunku, type GatunekStali, type KlasaBetonu, type Niewiadoma, type Projekt } from '@strzemie/silnik';
import { bez, zmienRaz } from '../dane/edycja.ts';
import { dlugoscZaLicem, OPCJE_BETONU, OPCJE_STALI } from '../dane/opisy.ts';
import { PoleWyboru } from '../dane/pola.tsx';
import { zJednostka } from '../format.ts';
import { useUniesie } from './stan.ts';

const NIE_WIEM = 'nieWiem';
const NIE_WIEM_OPCJA = { wartosc: NIE_WIEM, etykieta: 'Nie wiem' } as const;
const Z_BADAN = 'zBadan';
/** W takiej belce prawie na pewno jest dawny gatunek, więc dawne stoją pierwsze. */
const STALE = [...OPCJE_STALI].sort((a, b) => Number(stalGatunku(b.wartosc).dawna) - Number(stalGatunku(a.wartosc).dawna))
  .map(({ wartosc, etykieta }) => ({ wartosc, etykieta, opis: `${stalGatunku(wartosc).fyk} MPa` }));

const zMaterialami = (z: Partial<Projekt['materialy']>) => zmienRaz((p) => ({ ...p, materialy: { ...p.materialy, ...z } }));

export default function Istniejaca({ projekt: { materialy: m, zbrojenie, belka }, niewiadome }: { projekt: Projekt; niewiadome: readonly Niewiadoma[] }) {
  const nieWiem = (n: Niewiadoma) => niewiadome.includes(n);
  const ustaw = (n: Niewiadoma, nieznana: boolean) => useUniesie.setState({ niewiadome: [...niewiadome.filter((q) => q !== n), ...(nieznana ? [n] : [])] });
  /** Wiadomo albo nie: wartość z danych belki obok „Nie wiem”. */
  const zDanych = (n: Niewiadoma, nazwa: string, wartosc: string | null) => (wartosc === null ? null : (
    <PoleWyboru
      nazwa={nazwa} wartosc={nieWiem(n) ? NIE_WIEM : 'zDanych'} opcje={[{ wartosc: 'zDanych', etykieta: wartosc }, NIE_WIEM_OPCJA]}
      onZmiana={(v) => ustaw(n, v === NIE_WIEM)}
    />
  ));
  const gorne = zbrojenie.prety.filter((g) => g.polozenie === 'gora');
  const [strefa] = zbrojenie.strzemiona;
  return (
    <>
      <PoleWyboru<KlasaBetonu | typeof NIE_WIEM | typeof Z_BADAN>
        nazwa="Beton" wartosc={nieWiem('beton') ? NIE_WIEM : m.betonZBadan ? Z_BADAN : m.beton}
        opcje={[NIE_WIEM_OPCJA, ...(m.betonZBadan ? [{ wartosc: Z_BADAN, etykieta: 'Z odwiertów' } as const] : []), ...OPCJE_BETONU]}
        onZmiana={(v) => {
          ustaw('beton', v === NIE_WIEM);
          // Klasa wybrana ręcznie zastępuje wynik badań, bo inaczej silnik dalej liczyłby z badań.
          if (v !== NIE_WIEM && v !== Z_BADAN) zmienRaz((p) => ({ ...p, materialy: { ...bez(p.materialy, 'betonZBadan'), beton: v } }));
        }}
      />
      <PoleWyboru<GatunekStali | typeof NIE_WIEM>
        nazwa="Stal prętów" wartosc={nieWiem('stal') ? NIE_WIEM : m.stalPodluzna} opcje={[NIE_WIEM_OPCJA, ...STALE]}
        onZmiana={(v) => {
          ustaw('stal', v === NIE_WIEM);
          if (v !== NIE_WIEM) zMaterialami({ stalPodluzna: v, ...dawneStrzemiona(v, m.stalStrzemion) });
        }}
      />
      {nieWiem('stal') ? null : <PoleWyboru nazwa="Stal strzemion" wartosc={m.stalStrzemion} opcje={STALE} onZmiana={(stalStrzemion) => zMaterialami({ stalStrzemion })} />}
      {zDanych('strzemiona', 'Strzemiona', strefa ? `⌀${strefa.srednica} co ${strefa.rozstaw}` : null)}
      {zDanych('pretyGorne', 'Pręty górne', gorne.length > 0 ? gorne.map((g) => `${g.liczba}⌀${g.srednica}`).join(', ') : null)}
      {zDanych('zakotwienie', 'Zakotwienie', zJednostka(Math.min(...belka.podpory.map((p) => dlugoscZaLicem(p, zbrojenie.otulina))), 'wymiar'))}
    </>
  );
}

/** Przy dawnych prętach dzisiejsze strzemiona byłyby zbyt dobrym założeniem. Najczęściej była to stal gładka. */
const dawneStrzemiona = (prety: GatunekStali, strzemiona: GatunekStali): Partial<Projekt['materialy']> =>
  (stalGatunku(prety).dawna && !stalGatunku(strzemiona).dawna ? { stalStrzemion: 'St0S-b' } : {});

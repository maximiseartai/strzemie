import { memo } from 'react';
import { DOMYSLNE, podporyWzdluz, type Podpora } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { Dymek, Przycisk } from '../ui/index.tsx';
import { reakcjePodpor } from '../wykresy/reakcje.ts';
import { LIMITY, bez, dodaj, dodajPodpore, edytuj, zakresPodpory, zmienBelke, zmienDlugosc, zmienPodpore, zmienRaz } from './edycja.ts';
import { dlugoscZaLicem } from './opisy.ts';
import { Element, Liczba, Pole, PoleWyboru, Wiecej, Zaznacznik, ZPowrotem, useZaznaczony } from './pola.tsx';
import css from './dane.module.css';

const RODZAJE = [
  { wartosc: 'przegubowa', etykieta: 'Przegubowa' },
  { wartosc: 'utwierdzenie', etykieta: 'Utwierdzenie' },
] as const;

export default function Belka() {
  const { dlugosc, podpory } = useProjekt((s) => s.projekt.belka);
  const zaznaczony = useZaznaczony('podpora');
  return (
    <>
      <Pole
        nazwa="Długość" jednostka="m" wartosc={dlugosc} miejsca={2} krok={0.1} krokDuzy={1} min={0.5} max={LIMITY.dlugosc}
        uwagi="belka.dlugosc" onZmiana={(v) => edytuj('dlugosc', (p) => zmienDlugosc(p, v))}
      />
      <ul className={css.lista} aria-label="Podpory">
        {podpory.map((s, i) => (
          <WierszPodpory key={s.id} s={s} nr={i} zaznaczony={s.id === zaznaczony} jedyna={podpory.length === 1} />
        ))}
      </ul>
      {podpory.length < LIMITY.podpory ? (
        <Przycisk onClick={() => dodaj('podpora', dodajPodpore)}>Dodaj podporę</Przycisk>
      ) : null}
      <Wiecej pola={['belka.stezonaZBoku', 'belka.przyrostGraniczny', 'belka.strzalkaOdwrotna', 'belka.obrot']}><Rzadsze /></Wiecej>
    </>
  );
}

const bezPola = (klucz: 'stezonaZBoku' | 'przyrostGraniczny' | 'strzalkaOdwrotna' | 'obrot') => zmienRaz((p) => ({ ...p, belka: bez(p.belka, klucz) }));

function Rzadsze() {
  const { stezonaZBoku, przyrostGraniczny, strzalkaOdwrotna, obrot } = useProjekt((s) => s.projekt.belka);
  return (
    <>
      <PoleWyboru
        nazwa="Trzymana z boku" uwagi="belka.stezonaZBoku" wartosc={stezonaZBoku === undefined ? 'brak' : stezonaZBoku ? 'tak' : 'nie'}
        opcje={[{ wartosc: 'brak', etykieta: 'Nie podano' }, { wartosc: 'tak', etykieta: 'Tak', opis: 'na przykład stropem' }, { wartosc: 'nie', etykieta: 'Nie' }]}
        onZmiana={(v) => (v === 'brak' ? bezPola('stezonaZBoku') : zmienRaz(zmienBelke({ stezonaZBoku: v === 'tak' })))}
      />
      <PoleWyboru
        nazwa="Ścianki na belce" uwagi="belka.przyrostGraniczny" wartosc={przyrostGraniczny === undefined ? 'brak' : przyrostGraniczny === null ? 'nie' : 'tak'}
        opcje={[{ wartosc: 'brak', etykieta: 'Nie podano' }, { wartosc: 'tak', etykieta: 'Będą', opis: 'albo szkło, płytki' }, { wartosc: 'nie', etykieta: 'Nie będzie' }]}
        onZmiana={(v) => (v === 'brak' ? bezPola('przyrostGraniczny') : zmienRaz(zmienBelke({ przyrostGraniczny: v === 'nie' ? null : DOMYSLNE.przyrostGraniczny })))}
      />
      {typeof przyrostGraniczny === 'number' ? (
        <Pole
          nazwa={<>Ugięcie po nich do <i>L</i> /</>} jednostka="" wartosc={przyrostGraniczny} miejsca={0} krok={10} min={50} max={2000}
          onZmiana={(v) => edytuj('przyrostGraniczny', zmienBelke({ przyrostGraniczny: v }))}
        />
      ) : null}
      <ZPowrotem zmienione={strzalkaOdwrotna !== undefined} domyslna={zJednostka(DOMYSLNE.strzalkaOdwrotna, 'wymiar')} onPowrot={() => bezPola('strzalkaOdwrotna')}>
        <Pole
          nazwa={<Dymek tresc="O tyle szalunek jest wygięty w górę w środku przęsła."><span>Strzałka odwrotna</span></Dymek>} jednostka="mm" uwagi="belka.strzalkaOdwrotna"
          wartosc={strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna} miejsca={0} krok={1} krokDuzy={5} min={0} max={300}
          onZmiana={(v) => edytuj('strzalkaOdwrotna', zmienBelke({ strzalkaOdwrotna: v }))}
        />
      </ZPowrotem>
      <ZPowrotem zmienione={obrot !== undefined} domyslna="belka stoi prosto" onPowrot={() => bezPola('obrot')}>
        <Pole
          nazwa={<Dymek tresc="Na spadku dachu belka jest przechylona razem z połacią. Obciążenia nadal działają prosto w dół."><span>Obrót przekroju</span></Dymek>} jednostka="°" uwagi="belka.obrot"
          wartosc={obrot ?? DOMYSLNE.obrot} miejsca={1} krok={1} krokDuzy={5} min={-90} max={90}
          onZmiana={(v) => edytuj('obrot', zmienBelke({ obrot: v }))}
        />
      </ZPowrotem>
    </>
  );
}

const WierszPodpory = memo(function WierszPodpory({ s, nr, zaznaczony, jedyna }: { s: Podpora; nr: number; zaznaczony: boolean; jedyna: boolean }) {
  const min = useProjekt((st) => zakresPodpory(st.projekt, s.id).min);
  const max = useProjekt((st) => zakresPodpory(st.projekt, s.id).max);
  return (
    <Element
      zaznaczenie={{ rodzaj: 'podpora', id: s.id }}
      zaznaczony={zaznaczony}
      miejsce={`belka.podpory.${nr}`}
      nazwa={`Podpora ${s.id}`}
      opis={`Podpora ${s.id}, ${s.rodzaj}`}
      pola={<Liczba nazwa={`Położenie podpory ${s.id}`} jednostka="m" bezJednostki wartosc={s.x} miejsca={2} krok={0.05} krokDuzy={0.5} min={min} max={max} onZmiana={(x) => edytuj(`podpora:${s.id}:x`, zmienPodpore(s.id, { x }))} />}
      usunNazwa={jedyna ? null : 'Usuń podporę'}
    >
      <SzczegolyPodpory s={s} />
    </Element>
  );
});

function SzczegolyPodpory({ s }: { s: Podpora }) {
  const otulina = useProjekt((st) => st.projekt.zbrojenie.otulina);
  // Pręty kotwi się w podporze tylko tam, gdzie belka się kończy.
  const skrajna = useProjekt(({ projekt: { belka } }) => Math.min(s.x, belka.dlugosc - s.x) <= s.szerokosc / 2000);
  const wzdluz = useProjekt(({ projekt }) => podporyWzdluz(projekt).some((i) => projekt.belka.podpory[i]!.id === s.id));
  const zmien = (pole: string, z: Partial<Podpora>) => edytuj(`podpora:${s.id}:${pole}`, zmienPodpore(s.id, z));
  const wroc = (klucz: 'zakotwienie' | 'kotwa' | 'wBok') => zmienRaz((p) => ({ ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((q) => (q.id === s.id ? bez(q, klucz) : q)) } }));
  return (
    <>
      <PoleWyboru nazwa="Rodzaj" wartosc={s.rodzaj} opcje={RODZAJE} onZmiana={(rodzaj) => zmienRaz(zmienPodpore(s.id, { rodzaj }))} />
      <Pole nazwa="Szerokość oparcia" jednostka="mm" wartosc={s.szerokosc} miejsca={0} krok={10} min={0} max={2000} uwagi="podpora.szerokosc" onZmiana={(szerokosc) => zmien('szerokosc', { szerokosc })} />
      <Reakcja id={s.id} />
      <Wiecej pola={['podpora.zakotwienie', 'podpora.kotwa']}>
        {skrajna ? (
          <ZPowrotem zmienione={s.zakotwienie !== undefined} domyslna={`${zJednostka(dlugoscZaLicem({ szerokosc: s.szerokosc }, otulina), 'wymiar')}, z szerokości oparcia`} onPowrot={() => wroc('zakotwienie')}>
            <Pole
              nazwa={<Dymek tresc="Jak daleko pręty wchodzą w podporę za jej lico, razem z zagięciem."><span>Zakotwienie prętów</span></Dymek>} jednostka="mm" uwagi="podpora.zakotwienie"
              wartosc={dlugoscZaLicem(s, otulina)} miejsca={0} krok={10} min={0} max={3000} onZmiana={(zakotwienie) => zmien('zakotwienie', { zakotwienie })}
            />
          </ZPowrotem>
        ) : null}
        {s.rodzaj === 'przegubowa' ? (
          <ZPowrotem zmienione={s.kotwa !== undefined} domyslna="bez kotwy" onPowrot={() => wroc('kotwa')}>
            <Pole
              nazwa={<Dymek tresc="Obliczeniowa siła, którą kotwa przytrzyma belkę, gdy ta chce się unieść."><span>Kotwa trzyma</span></Dymek>} jednostka="kN" uwagi="podpora.kotwa"
              wartosc={s.kotwa ?? DOMYSLNE.kotwa} miejsca={1} krok={1} min={0} max={10_000} onZmiana={(kotwa) => zmien('kotwa', { kotwa })}
            />
          </ZPowrotem>
        ) : null}
        <Pole nazwa="Osiadanie" jednostka="mm" wartosc={s.osiadanie} miejsca={1} krok={1} min={-200} max={200} onZmiana={(osiadanie) => zmien('osiadanie', { osiadanie })} />
        <PoleWyboru
          nazwa="W bok" wartosc={s.wBok ?? 'jak'}
          opcje={[{ wartosc: 'jak', etykieta: 'Jak w pionie' }, { wartosc: 'przegubowa', etykieta: 'Przegubowa' }, { wartosc: 'utwierdzenie', etykieta: 'Utwierdzenie' }, { wartosc: 'wolna', etykieta: 'Nie trzyma' }]}
          onZmiana={(v) => (v === 'jak' ? wroc('wBok') : zmienRaz(zmienPodpore(s.id, { wBok: v })))}
        />
        <Zaznacznik nazwa="Trzyma wzdłuż belki" wartosc={wzdluz} onZmiana={(v) => zmienRaz(zmienPodpore(s.id, { wzdluz: v }))} />
        <Zaznacznik nazwa="Blokuje obrót przy skręcaniu" wartosc={s.blokujeSkrecanie} onZmiana={(blokujeSkrecanie) => zmienRaz(zmienPodpore(s.id, { blokujeSkrecanie }))} />
      </Wiecej>
    </>
  );
}

/** Siła do zaprojektowania podpory, w obu skrajnych układach obciążeń. */
function Reakcja({ id }: { id: string }) {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  const r = wynik.ok ? reakcjePodpor(projekt, wynik.analiza, 'sgn').find((q) => q.podpora.id === id) : undefined;
  if (!r) return null;
  const { Rmin, Rmax } = r.zakres;
  return (
    <div className={css.wartosc}>
      <span className={css.etykieta}>Reakcja obliczeniowa</span>
      <span className={css.wynik}>{liczba(Rmin, 'sila')} do {zJednostka(Rmax, 'sila')}</span>
    </div>
  );
}

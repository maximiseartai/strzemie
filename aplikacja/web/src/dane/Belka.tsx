import { memo } from 'react';
import { Plus } from 'lucide-react';
import { DOMYSLNE, oparcieWProjekcie, oparta, rodzajPodpory, RODZAJE_PODPOR, rozpietosciPrzesel, trzyma, type Podpora, zGranic } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { Dodaj, Dymek, Przycisk } from '../ui/index.tsx';
import { LIMITY, bez, dodaj, dodajPodpore, dodajPrzegub, edytuj, najszerszaPodpora, poszerzPodpore, ustawPodpore, zakresPodpory, zmienBelke, zmienDlugosc, zmienPodpore, zmienRaz, zmienSwiatlo } from './edycja.ts';
import { dlugoscZaLicem } from './opisy.ts';
import { ReakcjePodpory, RuchyPodpory, SlupPodPodpora, WyborPodpory } from './Podpora.tsx';
import { PoprawkiWGrupie } from './Poprawki.tsx';
import { Przeguby } from './Przegub.tsx';
import { Sztywnosc } from './Sztywnosc.tsx';
import { Element, Liczba, Pole, PoleWyboru, Wiecej, Zaznacznik, ZPowrotem, useZaznaczony } from './pola.tsx';
import css from './dane.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const W_BOK = {
  przegubowa: { przesuw: 'zablokowany', obrot: 'wolny' }, utwierdzenie: { przesuw: 'zablokowany', obrot: 'zablokowany' }, wolna: { przesuw: 'wolny', obrot: 'wolny' },
} as const satisfies Record<string, Podpora['wBok']>;
const jakWBok = ({ przesuw, obrot }: NonNullable<Podpora['wBok']>): keyof typeof W_BOK => (trzyma(obrot) ? 'utwierdzenie' : trzyma(przesuw) ? 'przegubowa' : 'wolna');

export default function Belka() {
  const { dlugosc, podpory, przeguby } = useProjekt((s) => s.projekt.belka);
  const zaznaczony = useZaznaczony('podpora');
  const wynik = useAnaliza();
  return (
    <>
      {!wynik.ok && wynik.mechanizm ? <PoprawkiWGrupie mechanizm={wynik.mechanizm} /> : null}
      <Pole
        nazwa="Długość" jednostka="m" wartosc={dlugosc} miejsca={2} krok={0.1} krokDuzy={1} {...zGranic('dlugoscBelki')}
        uwagi="belka.dlugosc" onZmiana={(v) => edytuj('dlugosc', (p) => zmienDlugosc(p, v))}
      />
      <ul className={css.lista} aria-label="Podpory">
        {podpory.map((s, i) => (
          <WierszPodpory key={s.id} s={s} nr={i} zaznaczony={s.id === zaznaczony} jedyna={podpory.length === 1} />
        ))}
      </ul>
      <Przeguby />
      <Wiecej
        nazwa="Więcej o belce" pola={['belka.swiatlo', 'belka.stezonaZBoku', 'belka.przyrostGraniczny', 'belka.strzalkaOdwrotna', 'belka.obrot']}
        obok={(
          <>
            {podpory.length < LIMITY.podpory ? <Przycisk znak={Plus} onClick={() => dodaj('podpora', dodajPodpore)}><Dodaj />Podpora</Przycisk> : null}
            {(przeguby?.length ?? 0) < LIMITY.przeguby ? (
              <Dymek tresc="Klawisz G na bryle i na schemacie stawia go tam, gdzie wskazujesz przekrój.">
                <Przycisk znak={Plus} aria-keyshortcuts="G" onClick={() => dodaj('przegub', dodajPrzegub)}><Dodaj />Przegub</Przycisk>
              </Dymek>
            ) : null}
          </>
        )}
      >
        <ZeSwiatla />
        <Rzadsze />
      </Wiecej>
    </>
  );
}

const bezPola = (klucz: 'stezonaZBoku' | 'przyrostGraniczny' | 'strzalkaOdwrotna' | 'obrot') => zmienRaz((p) => ({ ...p, belka: bez(p.belka, klucz) }));

/** Wymiary z rysunku budowlanego: światło i szerokości oparcia. Program liczy z nich rozstaw osi, a zmieniona szerokość nie rusza światła. */
function ZeSwiatla() {
  const belka = useProjekt((s) => s.projekt.belka);
  const przekroj = useProjekt((s) => s.projekt.przekroj);
  const przesla = rozpietosciPrzesel({ belka, przekroj });
  if (przesla.length === 0) return null;
  const podpory = [wymagane(przesla[0], 'przęsło').lewa, ...przesla.map((q) => q.prawa)];
  return (
    <>
      {przesla.map((q, i) => (
        <Pole
          key={q.lewa.id} nazwa={<Dymek tresc="Odległość między licami podpór, z rysunku. Długość belki zmieni się razem z nią."><span>Światło{przesla.length > 1 ? ` ${q.lewa.id}–${q.prawa.id}` : ''}</span></Dymek>}
          jednostka="m" wartosc={q.ln} miejsca={3} krok={0.1} krokDuzy={1} min={0.1} max={LIMITY.dlugosc} {...(i === 0 ? { uwagi: 'belka.swiatlo' } : {})}
          onZmiana={(ln) => edytuj(`swiatlo:${i}`, (p) => zmienSwiatlo(p, { przeslo: i, ln }))}
        />
      ))}
      {podpory.map((s) => (
        <Pole
          key={s.id} nazwa={`Oparcie ${s.id}`} jednostka="mm" wartosc={s.szerokosc} miejsca={0} krok={10} {...zGranic('oparcie')}
          onZmiana={(szerokosc) => edytuj(`oparcie:${s.id}`, (p) => zmienSwiatlo(p, { podpora: s.id, szerokosc }))}
        />
      ))}
    </>
  );
}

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
          nazwa={<>Ugięcie po nich do <i>L</i> /</>} jednostka="" wartosc={przyrostGraniczny} miejsca={0} krok={10} {...zGranic('ugiecie')}
          onZmiana={(v) => edytuj('przyrostGraniczny', zmienBelke({ przyrostGraniczny: v }))}
        />
      ) : null}
      <ZPowrotem zmienione={strzalkaOdwrotna !== undefined} domyslna={zJednostka(DOMYSLNE.strzalkaOdwrotna, 'wymiar')} onPowrot={() => bezPola('strzalkaOdwrotna')}>
        <Pole
          nazwa={<Dymek tresc="O tyle szalunek jest wygięty w górę w środku przęsła."><span>Strzałka odwrotna</span></Dymek>} jednostka="mm" uwagi="belka.strzalkaOdwrotna"
          wartosc={strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna} miejsca={0} krok={1} krokDuzy={5} {...zGranic('strzalka')}
          onZmiana={(v) => edytuj('strzalkaOdwrotna', zmienBelke({ strzalkaOdwrotna: v }))}
        />
      </ZPowrotem>
      <ZPowrotem zmienione={obrot !== undefined} domyslna="belka stoi prosto" onPowrot={() => bezPola('obrot')}>
        <Pole
          nazwa={<Dymek tresc="Na spadku dachu belka jest przechylona razem z połacią. Obciążenia nadal działają prosto w dół."><span>Obrót przekroju</span></Dymek>} jednostka="°" uwagi="belka.obrot"
          wartosc={obrot ?? DOMYSLNE.obrot} miejsca={1} krok={1} krokDuzy={5} {...zGranic('obrot')}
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
      opis={`Podpora ${s.id}, ${nazwaRodzaju(s)}`}
      pola={<Liczba nazwa={`Położenie podpory ${s.id}`} jednostka="m" wartosc={s.x} miejsca={2} krok={0.05} krokDuzy={0.5} min={min} max={max} onZmiana={(x) => edytuj(`podpora:${s.id}:x`, (p) => ustawPodpore(p, s.id, x))} />}
      usunNazwa={jedyna ? null : 'Usuń podporę'}
    >
      <SzczegolyPodpory s={s} />
    </Element>
  );
});

function SzczegolyPodpory({ s }: { s: Podpora }) {
  const otulina = useProjekt((st) => st.projekt.zbrojenie.otulina);
  // Pręty kotwi się w podporze tylko tam, gdzie belka się kończy.
  const skrajna = useProjekt(({ projekt }) => oparcieWProjekcie(projekt, s).belkaBiegnieTylkoW !== null);
  const najszersza = useProjekt((st) => najszerszaPodpora(st.projekt, s.id));
  const zmien = (pole: string, z: Partial<Podpora>) => edytuj(`podpora:${s.id}:${pole}`, zmienPodpore(s.id, z));
  const wroc = (klucz: 'zakotwienie' | 'kotwa' | 'wBok' | 'zespolona') => zmienRaz((p) => ({ ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((q) => (q.id === s.id ? bez(q, klucz) : q)) } }));
  return (
    <>
      <WyborPodpory s={s} />
      <RuchyPodpory s={s} />
      <ReakcjePodpory s={s} />
      <SlupPodPodpora s={s} />
      <Sztywnosc s={s} />
      <Wiecej nazwa="Więcej o podporze" pola={['podpora.szerokosc', 'podpora.zakotwienie', 'podpora.kotwa']}>
        <Pole nazwa="Szerokość oparcia" jednostka="mm" wartosc={s.szerokosc} miejsca={0} krok={10} {...zGranic('oparcie')} max={Math.max(najszersza, s.szerokosc)} uwagi="podpora.szerokosc" onZmiana={(szerokosc) => edytuj(`podpora:${s.id}:szerokosc`, (p) => poszerzPodpore(p, s.id, szerokosc))} />
        {skrajna ? (
          <ZPowrotem zmienione={s.zakotwienie !== undefined} domyslna={`${zJednostka(dlugoscZaLicem({ szerokosc: s.szerokosc }, otulina), 'wymiar')}, z szerokości oparcia`} onPowrot={() => wroc('zakotwienie')}>
            <Pole
              nazwa={<Dymek tresc="Jak daleko pręty wchodzą w podporę za jej lico, razem z zagięciem."><span>Zakotwienie prętów</span></Dymek>} jednostka="mm" uwagi="podpora.zakotwienie"
              wartosc={dlugoscZaLicem(s, otulina)} miejsca={0} krok={10} {...zGranic('zakotwienie')} onZmiana={(zakotwienie) => zmien('zakotwienie', { zakotwienie })}
            />
          </ZPowrotem>
        ) : null}
        {oparta(s) ? (
          <ZPowrotem zmienione={s.kotwa !== undefined} domyslna="bez kotwy" onPowrot={() => wroc('kotwa')}>
            <Pole
              nazwa={<Dymek tresc="Obliczeniowa siła, którą kotwa przytrzyma belkę, gdy ta chce się unieść."><span>Kotwa trzyma</span></Dymek>} jednostka="kN" uwagi="podpora.kotwa"
              wartosc={s.kotwa ?? DOMYSLNE.kotwa} miejsca={1} krok={1} {...zGranic('kotwa')} onZmiana={(kotwa) => zmien('kotwa', { kotwa })}
            />
          </ZPowrotem>
        ) : null}
        {!skrajna && oparta(s) ? (
          <PoleWyboru
            nazwa="Belka i podpora" wartosc={s.zespolona ? 'jeden' : 'lezy'}
            opcje={[{ wartosc: 'lezy', etykieta: 'Belka leży', opis: 'na murze, na podkładce' }, { wartosc: 'jeden', etykieta: 'Jeden beton', opis: 'z podciągiem albo słupem' }]}
            onZmiana={(v) => (v === 'lezy' ? wroc('zespolona') : zmienRaz(zmienPodpore(s.id, { zespolona: true })))}
          />
        ) : null}
        <Pole nazwa="Osiadanie" jednostka="mm" wartosc={s.osiadanie} miejsca={1} krok={1} {...zGranic('osiadanie')} onZmiana={(osiadanie) => zmien('osiadanie', { osiadanie })} />
        <PoleWyboru
          nazwa="W bok" wartosc={s.wBok ? jakWBok(s.wBok) : 'jak'}
          opcje={[{ wartosc: 'jak', etykieta: 'Jak w pionie' }, { wartosc: 'przegubowa', etykieta: 'Przegubowa' }, { wartosc: 'utwierdzenie', etykieta: 'Utwierdzenie' }, { wartosc: 'wolna', etykieta: 'Nie trzyma' }]}
          onZmiana={(v) => (v === 'jak' ? wroc('wBok') : zmienRaz(zmienPodpore(s.id, { wBok: W_BOK[v] })))}
        />
        <Zaznacznik nazwa="Trzyma wzdłuż belki" wartosc={trzyma(s.wiezy.wzdluz)} onZmiana={(v) => zmienRaz(zmienPodpore(s.id, { wiezy: { ...s.wiezy, wzdluz: v ? 'zablokowany' : 'wolny' } }))} />
        <Zaznacznik nazwa="Blokuje obrót przy skręcaniu" wartosc={s.blokujeSkrecanie} onZmiana={(blokujeSkrecanie) => zmienRaz(zmienPodpore(s.id, { blokujeSkrecanie }))} />
      </Wiecej>
    </>
  );
}

const nazwaRodzaju = (s: Podpora): string => {
  const rodzaj = rodzajPodpory(s);
  return rodzaj ? RODZAJE_PODPOR[rodzaj].nazwa.toLowerCase() : 'własny zestaw';
};

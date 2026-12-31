/** Zadanie dla studentów: wykładowca układa je z belki na ekranie, a student sprawdza w nim swoje liczby. */
import { useEffect, useRef } from 'react';
import { FolderInput, Plus, Trash2 } from 'lucide-react';
import { ZPaskami } from '../powloka/Paski.tsx';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakZadania } from '../ui/znaki.tsx';
import { kiedy } from '../api/Projekty.tsx';
import { Rozwiazywanie } from './Rozwiazywanie.tsx';
import { KlopotZPamiecia, KLOPOT_PROWADZACEGO } from './KlopotZPamiecia.tsx';
import { otworzPlikZadania, otworzZapisane, ulozZBelki, usunZaczete, usunZapisane, useZadania, wejdz, wrocDoZaczetego } from './stan.ts';
import { Ukladanie } from './Ukladanie.tsx';
import css from './zadania.module.css';

export default function Zadania() {
  const tryb = useZadania((s) => s.tryb);
  const ukladane = useZadania((s) => s.ukladane);
  const rozwiazywane = useZadania((s) => s.rozwiazywane);
  useEffect(() => { void wejdz(); }, []);
  if (tryb === 'uklada' && ukladane) return <Ukladanie key={ukladane.klucz} u={ukladane} />;
  if (tryb === 'rozwiazuje' && rozwiazywane) return <Rozwiazywanie key={rozwiazywane.klucz} r={rozwiazywane} />;
  return <Start />;
}

/** Zadania z tej przeglądarki. Kto jeszcze żadnego nie ma, trafia od razu do układania. */
function Start() {
  const zapisane = useZadania((s) => s.zapisane) ?? [];
  const zaczete = useZadania((s) => s.zaczete) ?? [];

  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        <h1 className={css.zdanie}>{zapisane.length + zaczete.length > 0 ? 'Które zadanie?' : 'Zadanie z tej belki'}</h1>
        <Przyciski>
          <Przycisk znak={Plus} wariant="glowny" onClick={() => ulozZBelki()}>Nowe z tej belki</Przycisk>
          <OtworzPlik />
        </Przyciski>
        <KlopotZPamiecia slowa={KLOPOT_PROWADZACEGO} />
      </div>
    )}
    >
      <div className={css.arkusz}>
        <ul className={css.lista}>
          {zaczete.map((z) => <Wiersz key={z.klucz} tytul={z.zadanie.tytul} dopisek={`Twój numer ${z.numer}`} onOtworz={() => void wrocDoZaczetego(z)} onUsun={() => void usunZaczete(z)} />)}
          {zapisane.map((u) => <Wiersz key={u.klucz} tytul={u.zadanie.tytul} dopisek={kiedy(u.zmieniono)} onOtworz={() => void otworzZapisane(u)} onUsun={() => void usunZapisane(u)} />)}
        </ul>
      </div>
    </ZPaskami>
  );
}

interface PropsWiersza {
  readonly tytul: string;
  readonly dopisek: string;
  readonly onOtworz: () => void;
  readonly onUsun: () => void;
}

function Wiersz({ tytul, dopisek, onOtworz, onUsun }: PropsWiersza) {
  return (
    <li>
      <button type="button" className={css.wierszZadania} onClick={onOtworz}><ZnakZadania aria-hidden /><span>{tytul}</span><span className={css.dopisek}>{dopisek}</span></button>
      <Przycisk znak={Trash2} ikona={`Usuń „${tytul}”`} onClick={onUsun} />
    </li>
  );
}

function OtworzPlik() {
  const wejscie = useRef<HTMLInputElement>(null);
  return (
    <>
      <Przycisk znak={FolderInput} onClick={() => wejscie.current?.click()}>Otwórz z pliku</Przycisk>
      <input
        ref={wejscie} type="file" accept=".json,application/json" hidden aria-label="Plik zadania"
        onChange={(e) => {
          const plik = e.target.files?.[0];
          e.target.value = '';
          if (plik) void otworzPlikZadania(plik);
        }}
      />
    </>
  );
}

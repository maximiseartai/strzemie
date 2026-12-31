import { ArrowDown, Box, Plus, Ruler, Trash2 } from 'lucide-react';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { dana } from '../przemieszczenia/liczby.ts';
import { PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { dodajBryle, dodajSile, useNacisk, ustawNacisk, usunBryle, usunSile, zmienBryle, zmienFundament, zmienSile } from './stan.ts';

const METRY = { jednostka: 'm', krok: 0.1, miejsca: 3 } as const;

const SILA = { jednostka: 'kN', krok: 5, miejsca: 2 } as const;

const NACISK = { jednostka: 'kPa', krok: 5, min: 0, miejsca: 2 } as const;

function Podstawa({ zPlyta, bezSzerokosci = false }: { zPlyta: boolean; bezSzerokosci?: boolean }) {
  const { podstawa, grubosc, ciezarKNm3 } = useNacisk((s) => s.fundament);
  const streszczenie = [...(bezSzerokosci ? [] : [podstawa.L]), podstawa.B, ...(zPlyta ? [grubosc] : [])].map((v) => dana(v)).join(' × ');

  return (
    <WierszDanych znak={Ruler} nazwa="Podstawa" streszczenie={`${streszczenie} m`}>
      {bezSzerokosci ? null : <PoleLiczbowe etykieta="Szerokość b" {...METRY} min={0.05} wartosc={podstawa.L} onZmiana={(L) => zmienFundament({ podstawa: { ...podstawa, L } })} />}
      <PoleLiczbowe etykieta="Długość l" {...METRY} min={0.05} wartosc={podstawa.B} onZmiana={(B) => zmienFundament({ podstawa: { ...podstawa, B } })} />
      {zPlyta ? (
        <>
          <PoleLiczbowe etykieta="Grubość płyty" {...METRY} min={0} wartosc={grubosc} onZmiana={(v) => zmienFundament({ grubosc: v })} />
          <PoleLiczbowe etykieta="Ciężar γ" jednostka="kN/m³" krok={1} min={0} miejsca={2} wartosc={ciezarKNm3} onZmiana={(v) => zmienFundament({ ciezarKNm3: v })} />
        </>
      ) : null}
    </WierszDanych>
  );
}

function Bryly() {
  const { bryly, podstawa } = useNacisk((s) => s.fundament);

  return (
    <WierszDanych znak={Box} nazwa="Bryły na płycie" streszczenie={bryly.length === 0 ? 'żadnej' : bryly.map((b) => `${dana(b.szerokosc)} × ${dana(b.wysokosc)}`).join(', ')}>
      {bryly.map((b, i) => (
        <fieldset key={b.id}>
          <legend>Bryła {i + 1}</legend>
          <PoleLiczbowe etykieta="Szerokość" nazwa={`Bryła ${i + 1}, szerokość`} {...METRY} min={0.01} wartosc={b.szerokosc} onZmiana={(szerokosc) => zmienBryle(b.id, { szerokosc })} />
          <PoleLiczbowe etykieta="Wysokość" nazwa={`Bryła ${i + 1}, wysokość`} {...METRY} min={0} wartosc={b.wysokosc} onZmiana={(wysokosc) => zmienBryle(b.id, { wysokosc })} />
          <PoleLiczbowe etykieta="Długość" nazwa={`Bryła ${i + 1}, długość`} {...METRY} min={0.01} wartosc={b.dlugosc ?? podstawa.B} onZmiana={(dlugosc) => zmienBryle(b.id, { dlugosc: dlugosc === podstawa.B ? null : dlugosc })} />
          <PoleLiczbowe etykieta="Środek w prawo o" nazwa={`Bryła ${i + 1}, środek w prawo`} {...METRY} wartosc={b.srodek.L} onZmiana={(L) => zmienBryle(b.id, { srodek: { ...b.srodek, L } })} />
          <PoleLiczbowe etykieta="Środek w poprzek o" nazwa={`Bryła ${i + 1}, środek w poprzek`} {...METRY} wartosc={b.srodek.B} onZmiana={(B) => zmienBryle(b.id, { srodek: { ...b.srodek, B } })} />
          <Przyciski><Przycisk znak={Trash2} wariant="cichy" onClick={() => usunBryle(b.id)}>Usuń bryłę {i + 1}</Przycisk></Przyciski>
        </fieldset>
      ))}
      <Przyciski><Przycisk znak={Plus} onClick={dodajBryle}>Dodaj bryłę</Przycisk></Przyciski>
    </WierszDanych>
  );
}

function Sily() {
  const { sily } = useNacisk((s) => s.fundament);

  return (
    <WierszDanych znak={ArrowDown} nazwa="Siły" streszczenie={sily.length === 0 ? 'sam ciężar' : `${sily.length}`}>
      {sily.map((s, i) => (
        <fieldset key={s.id}>
          <legend>Siła {i + 1}</legend>
          <PoleLiczbowe etykieta="W dół" nazwa={`Siła ${i + 1}, w dół`} {...SILA} wartosc={s.pionowaKN} onZmiana={(pionowaKN) => zmienSile(s.id, { pionowaKN })} />
          <PoleLiczbowe etykieta="W prawo" nazwa={`Siła ${i + 1}, w prawo`} {...SILA} wartosc={s.poziomaKN.L} onZmiana={(L) => zmienSile(s.id, { poziomaKN: { ...s.poziomaKN, L } })} />
          <PoleLiczbowe etykieta="W poprzek" nazwa={`Siła ${i + 1}, w poprzek`} {...SILA} wartosc={s.poziomaKN.B} onZmiana={(B) => zmienSile(s.id, { poziomaKN: { ...s.poziomaKN, B } })} />
          <PoleLiczbowe etykieta="Wysokość nad spodem" nazwa={`Siła ${i + 1}, wysokość nad spodem`} {...METRY} min={0} wartosc={s.wysokosc} onZmiana={(wysokosc) => zmienSile(s.id, { wysokosc })} />
          <PoleLiczbowe etykieta="Od środka w prawo" nazwa={`Siła ${i + 1}, od środka w prawo`} {...METRY} wartosc={s.gdzie.L} onZmiana={(L) => zmienSile(s.id, { gdzie: { ...s.gdzie, L } })} />
          <PoleLiczbowe etykieta="Od środka w poprzek" nazwa={`Siła ${i + 1}, od środka w poprzek`} {...METRY} wartosc={s.gdzie.B} onZmiana={(B) => zmienSile(s.id, { gdzie: { ...s.gdzie, B } })} />
          <Przyciski><Przycisk znak={Trash2} wariant="cichy" onClick={() => usunSile(s.id)}>Usuń siłę {i + 1}</Przycisk></Przyciski>
        </fieldset>
      ))}
      <Przyciski><Przycisk znak={Plus} onClick={dodajSile}>Dodaj siłę</Przycisk></Przyciski>
    </WierszDanych>
  );
}

function Naciski() {
  const { leweKPa, praweKPa } = useNacisk((s) => s.naciski);

  return (
    <WierszDanych znak={ArrowDown} nazwa="Nacisk na krawędziach" streszczenie={`${dana(leweKPa)} i ${dana(praweKPa)} kPa`} otwarty>
      <PoleLiczbowe etykieta="Z lewej" {...NACISK} wartosc={leweKPa} onZmiana={(v) => ustawNacisk({ naciski: { leweKPa: v, praweKPa } })} />
      <PoleLiczbowe etykieta="Z prawej" {...NACISK} wartosc={praweKPa} onZmiana={(v) => ustawNacisk({ naciski: { leweKPa, praweKPa: v } })} />
      <p>Bez znaku. Na zajęciach ściskanie ma minus.</p>
    </WierszDanych>
  );
}

export function DaneNacisku() {
  const szukane = useNacisk((s) => s.szukane);

  if (szukane === 'sily') return <><Naciski /><Podstawa zPlyta={false} /></>;

  return <><Podstawa zPlyta bezSzerokosci={szukane === 'szerokosc'} /><Bryly /><Sily /></>;
}

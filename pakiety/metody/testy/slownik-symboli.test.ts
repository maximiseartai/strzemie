import { describe, expect, it } from 'vitest';
import { indeksPrzyczyny, OZNACZENIA, PRZYCZYNY, symbole, symbolStopnia, wykresPrzyczyny, type Oznaczenia, type Uczelnia } from '../src/index.ts';

const zapis = (uczelnia: Uczelnia): Oznaczenia => ({ uczelnia, poprzeczna: OZNACZENIA[uczelnia].poprzeczna });

const TARCZE = zapis('poznanTarcze');

describe('słownik symboli', () => {
  it('drugi zapis z Poznania: SGN, EJ, δ₁P w metodzie sił, r₁p w metodzie przemieszczeń i T od temperatury', () => {
    const { stopienKinematyczny, sztywnosc, wBlokadzie, ogrzanie } = symbole(TARCZE);

    expect(symbolStopnia(stopienKinematyczny)).toBe(String.raw`\text{SGN}`);
    expect([sztywnosc, wBlokadzie, ogrzanie.napis]).toEqual(['EJ', 'r', 'Δt₀']);
    expect(PRZYCZYNY.map((p) => indeksPrzyczyny(TARCZE, p))).toEqual(['P', 'T', String.raw`\Delta`]);
    expect(PRZYCZYNY.map((p) => indeksPrzyczyny(TARCZE, p, 'przemieszczenia'))).toEqual(['p', 'T', String.raw`\Delta`]);
    expect(wykresPrzyczyny(TARCZE, 'M', 'sily', 'przemieszczenia')).toBe('M_{p}');
  });

  it('pierwszy zapis z Poznania zostaje taki, jaki był', () => {
    const { stopienKinematyczny, sztywnosc, wBlokadzie } = symbole(zapis('poznan'));

    expect([stopienKinematyczny, sztywnosc, wBlokadzie]).toEqual(['SKN', 'EI', 'R']);
    expect(indeksPrzyczyny(zapis('poznan'), 'temperatura', 'przemieszczenia')).toBe('t');
  });

  it('w żadnym zapisie dwie przyczyny nie mają tego samego indeksu', () => {
    for (const { uczelnia } of (Object.keys(OZNACZENIA) as Uczelnia[]).map(zapis)) {
      for (const metoda of ['sily', 'przemieszczenia'] as const) {
        expect(new Set(PRZYCZYNY.map((p) => indeksPrzyczyny(zapis(uczelnia), p, metoda))).size).toBe(PRZYCZYNY.length);
      }
    }
  });
});

/** Plik z Robota można upuścić na dowolny ekran. Program sam przechodzi wtedy do wczytywania. */
import { useEffect } from 'react';

const zRobota = (nazwa: string): boolean => /\.(?:str|rtd|xlsx)$/i.test(nazwa);

export function useUpuszczonyPlik(): void {
  useEffect(() => {
    const maPlik = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    // Bez tego przeglądarka otworzyłaby upuszczony plik zamiast programu.
    const nad = (e: DragEvent) => { if (maPlik(e)) e.preventDefault(); };
    const upuszczono = (e: DragEvent) => {
      if (!maPlik(e)) return;
      e.preventDefault();
      const plik = [...(e.dataTransfer?.files ?? [])].find((f) => zRobota(f.name));
      if (plik) void import('./robot.ts').then((m) => m.wczytajPlik(plik));
    };
    window.addEventListener('dragover', nad);
    window.addEventListener('drop', upuszczono);
    return () => { window.removeEventListener('dragover', nad); window.removeEventListener('drop', upuszczono); };
  }, []);
}

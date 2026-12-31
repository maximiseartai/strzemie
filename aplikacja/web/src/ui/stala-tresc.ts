import { useState } from 'react';

export function useTaSamaReferencjaDopokiTaSamaTresc<T>(teraz: T): T {
  const [pokazana, pokaz] = useState(teraz);

  if (pokazana === teraz || JSON.stringify(pokazana) === JSON.stringify(teraz)) return pokazana;
  pokaz(teraz);

  return teraz;
}

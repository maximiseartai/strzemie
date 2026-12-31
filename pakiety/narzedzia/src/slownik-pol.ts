interface MozeSlownik<S> {
  readonly propertyNames?: { readonly enum?: readonly string[] };
  readonly additionalProperties?: S | false;
}

export const polaSlownika = <S>({ propertyNames, additionalProperties: wartosc }: MozeSlownik<S>): Record<string, S> => (wartosc ? Object.fromEntries((propertyNames?.enum ?? []).map((k) => [k, wartosc])) : {});

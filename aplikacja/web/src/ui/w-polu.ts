const POLE = 'input:not([type="checkbox"], [type="radio"], [type="range"]), textarea, select, [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"]';

export const wPolu = (cel: EventTarget | null): boolean => cel instanceof Element && cel.closest(POLE) !== null;

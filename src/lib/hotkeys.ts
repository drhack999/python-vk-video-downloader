const CYR_TO_LAT: Record<string, string> = {
  й: 'q',
  ц: 'w',
  у: 'e',
  к: 'r',
  е: 't',
  н: 'y',
  г: 'u',
  ш: 'i',
  щ: 'o',
  з: 'p',
  х: '[',
  ъ: ']',
  ф: 'a',
  ы: 's',
  в: 'd',
  а: 'f',
  п: 'g',
  р: 'h',
  о: 'j',
  л: 'k',
  д: 'l',
  ж: ';',
  э: "'",
  я: 'z',
  ч: 'x',
  с: 'c',
  м: 'v',
  и: 'b',
  т: 'n',
  ь: 'm',
  б: ',',
  ю: '.',
  ё: '`',
  Й: 'Q',
  Ц: 'W',
  У: 'E',
  К: 'R',
  Е: 'T',
  Н: 'Y',
  Г: 'U',
  Ш: 'I',
  Щ: 'O',
  З: 'P',
  Х: '{',
  Ъ: '}',
  Ф: 'A',
  Ы: 'S',
  В: 'D',
  А: 'F',
  П: 'G',
  Р: 'H',
  О: 'J',
  Л: 'K',
  Д: 'L',
  Ж: ':',
  Э: '"',
  Я: 'Z',
  Ч: 'X',
  С: 'C',
  М: 'V',
  И: 'B',
  Т: 'N',
  Ь: 'M',
  Б: '<',
  Ю: '>',
  Ё: '~',
}

/**
 * Normalizes a keyboard hotkey character from Russian ЙЦУКЕН layout to QWERTY.
 * Leaves non-Cyrillic input unchanged. Lowercases by default for shortcut matching.
 */
export function normalizeHotkey(input: string, lower = true): string {
  if (!input) return ''
  let mapped = ''
  for (const ch of input) {
    mapped += CYR_TO_LAT[ch] ?? ch
  }
  return lower ? mapped.toLowerCase() : mapped
}

export function isHotkey(input: string, target: string): boolean {
  return normalizeHotkey(input, true) === target.toLowerCase()
}

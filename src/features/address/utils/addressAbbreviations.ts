import { COLOMBIAN_STREET_TYPES, type ColombianStreetType } from '../data/colombia';

const ADDRESS_TOKEN_SEPARATOR_PATTERN = /^\s*\S+\s/;

export function normalizeStreetSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function hasAddressTokenSeparator(value: string): boolean {
  return ADDRESS_TOKEN_SEPARATOR_PATTERN.test(value);
}

export function getAddressAbbreviationSuggestions(value: string, limit = 8): ColombianStreetType[] {
  const query = normalizeStreetSearch(value.trimStart().split(/\s+/)[0] ?? '');
  if (!query) return [];

  const matches: Array<{ item: ColombianStreetType; rank: number }> = [];
  for (const item of COLOMBIAN_STREET_TYPES) {
    const abbr = normalizeStreetSearch(item.abbr);
    const name = normalizeStreetSearch(item.name);
    const plural = normalizeStreetSearch(item.plural);
    let rank = -1;
    if (abbr.startsWith(query)) rank = 0;
    else if (name.startsWith(query) || plural.startsWith(query)) rank = 1;
    else if (abbr.includes(query) || name.includes(query) || plural.includes(query)) rank = 2;
    if (rank >= 0) matches.push({ item, rank });
  }

  matches.sort((left, right) => left.rank - right.rank || left.item.abbr.localeCompare(right.item.abbr, 'es'));
  return matches.slice(0, limit).map(entry => entry.item);
}

export function replaceFirstTokenWithAbbreviation(value: string, abbr: string): { value: string; cursor: number } {
  const match = value.match(/^(\s*)(\S+)([\s\S]*)$/);
  if (!match) {
    const next = `${abbr} `;
    return { value: next, cursor: next.length };
  }
  const [, leading, , restRaw] = match;
  const rest = restRaw.replace(/^\s+/, '');
  if (!rest) {
    const next = `${leading}${abbr} `;
    return { value: next, cursor: next.length };
  }
  return {
    value: `${leading}${abbr} ${rest}`,
    cursor: leading.length + abbr.length + 1,
  };
}

export function insertAbbreviationAtCursor(value: string, abbr: string, start: number, end: number): { value: string; cursor: number } {
  const safeStart = Math.min(Math.max(start, 0), value.length);
  const safeEnd = Math.min(Math.max(end, safeStart), value.length);
  const before = value.slice(0, safeStart);
  const after = value.slice(safeEnd);
  const leadingSpace = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
  const trailingSpace = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
  const insertion = `${leadingSpace}${abbr}${trailingSpace}`;
  return {
    value: `${before}${insertion}${after}`,
    cursor: safeStart + insertion.length,
  };
}

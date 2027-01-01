/** An account number kept for copying: the user's own, family's, or anyone they often pay. */
export interface SavedAccount {
  id: string;
  /** Whose or which account: "CBE", "Mom". Several numbers can share a label. */
  label: string;
  number: string;
}

export type SavedAccountInput = Omit<SavedAccount, 'id'>;

export interface SavedAccountGroup {
  label: string;
  accounts: SavedAccount[];
}

/** Low enough for any real account or phone number, too high for a PIN. */
const MIN_DIGITS = 6;

/**
 * Digit groups joined by spaces, a dash or a slash. A space after 8 or more digits ends the
 * number, so "11111111 22222222" is two accounts while "0711 000 000" is one.
 */
const NUMBER = /\+?\d+(?:(?:(?<!\d{8}) +| *\/ *(?!\d{8})|[/-])\d+)*/g;

/** Where the number starts on a line without a colon. A lone digit belongs to the label: "CBE 2 1000…". */
const NUMBER_START = /(?:\+\d|\d{2})[\d /-]{3,}\d/;

/** Drops spaces and dashes; null when what's left isn't an account number. */
export function cleanNumber(text: string): string | null {
  const n = text.replace(/[\s-]/g, '');
  return /^\+?\d+(\/\d+)*$/.test(n) && n.replace(/\D/g, '').length >= MIN_DIGITS ? n : null;
}

/** Colons are dropped from the label: formatList() separates with them, and its list has to paste back. */
export function cleanEntry(label: string, number: string): SavedAccountInput | null {
  const l = label.replace(/[:\s]+/g, ' ').trim();
  const n = cleanNumber(number);
  return l && n ? { label: l, number: n } : null;
}

/** Groups by label, ignoring case, in the order the labels were first saved. */
export function groupByLabel(accounts: SavedAccount[]): SavedAccountGroup[] {
  const groups = new Map<string, SavedAccountGroup>();
  for (const a of accounts) {
    const key = a.label.toLowerCase();
    const group = groups.get(key);
    if (group) group.accounts.push(a);
    else groups.set(key, { label: a.label, accounts: [a] });
  }
  return [...groups.values()];
}

/** One label per line: "Mom: 1000123456789, 0911000000". */
export function formatList(accounts: SavedAccount[]): string {
  return groupByLabel(accounts)
    .map((g) => `${g.label}: ${g.accounts.map((a) => a.number).join(', ')}`)
    .join('\n');
}

/** Reads a list like the one formatList() writes. Lines or numbers it can't use are skipped. */
export function parseList(text: string): { entries: SavedAccountInput[]; skipped: string[] } {
  const entries: SavedAccountInput[] = [];
  const skipped: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^[\s\-*•]+/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    // Without a colon the label runs up to the first long number: "CBE 1000123456789".
    const at = colon >= 0 ? colon : line.search(NUMBER_START);
    const label = at > 0 ? line.slice(0, at).replace(/[\s\-–—=]+$/, '') : '';
    const unread: string[] = [];
    let found = 0;
    for (const part of line.slice(at + (colon >= 0 ? 1 : 0)).split(/[,;]/)) {
      const read: SavedAccountInput[] = [];
      const dropped: string[] = [];
      for (const [number] of part.matchAll(NUMBER)) {
        const entry = cleanEntry(label, number);
        if (entry) read.push(entry);
        // A lone digit is a note ("2nd account"); more may be the rest of a split number.
        else if (number.length > 1) dropped.push(number);
      }
      entries.push(...read);
      found += read.length;
      if (!read.length && /\d/.test(part)) unread.push(`${label}: ${part.trim()}`);
      else unread.push(...dropped.map((n) => `${label}: ${n}`));
    }
    skipped.push(...(found ? unread : [line]));
  }
  return { entries, skipped };
}

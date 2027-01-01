import { describe, expect, it } from 'vitest';
import { cleanEntry, cleanNumber, formatList, groupByLabel, parseList } from './saved-account';

const withIds = (text: string) => parseList(text).entries.map((e, i) => ({ ...e, id: `${i}` }));

describe('cleanNumber', () => {
  it('drops spaces and dashes, and keeps a slash or leading plus', () => {
    expect(cleanNumber(' 1000 1234-56789 ')).toBe('1000123456789');
    expect(cleanNumber('013000000000000/1111')).toBe('013000000000000/1111');
    expect(cleanNumber('+251911000000')).toBe('+251911000000');
  });

  it('refuses text and anything as short as a PIN', () => {
    expect(cleanNumber('1234')).toBeNull();
    expect(cleanNumber('12345')).toBeNull();
    expect(cleanNumber('10001234abc')).toBeNull();
  });
});

describe('parseList', () => {
  it('reads bullets, loose colons and several numbers per label', () => {
    const { entries, skipped } = parseList(
      '### Bank account\n\n- CBE : 1000000000001\n- BOA: 11111111, 22222222\n- Dashen :5000000000003\n',
    );
    expect(entries.map((e) => [e.label, e.number])).toEqual([
      ['CBE', '1000000000001'],
      ['BOA', '11111111'],
      ['BOA', '22222222'],
      ['Dashen', '5000000000003'],
    ]);
    expect(skipped).toEqual(['### Bank account']);
  });

  it('keeps leading zeros and slashes', () => {
    expect(parseList('Awash: 013000000000000/1111').entries[0].number).toBe('013000000000000/1111');
  });

  it('works without a colon', () => {
    expect(parseList('M-PESA 0711 000 000').entries).toEqual([
      { label: 'M-PESA', number: '0711000000' },
    ]);
  });

  it('keeps space-separated accounts apart and ignores a trailing note', () => {
    const numbers = (text: string) => parseList(text).entries.map((e) => e.number);
    expect(numbers('BOA: 11111111 22222222')).toEqual(['11111111', '22222222']);
    expect(numbers('BOA: 11111111 / 22222222')).toEqual(['11111111', '22222222']);
    expect(numbers('CBE: 1000000000001 - 2nd account')).toEqual(['1000000000001']);
    expect(numbers('Mom: +251911 000000')).toEqual(['+251911000000']);
    expect(numbers('CBE: 1000 0000 00001')).toEqual(['1000000000001']);
    expect(numbers('Awash: 013000000000000 / 1111')).toEqual(['013000000000000/1111']);
  });

  it('keeps a lone digit in the label without a colon', () => {
    expect(parseList('CBE 2 1000000000001').entries).toEqual([
      { label: 'CBE 2', number: '1000000000001' },
    ]);
  });

  it('leaves a separating dash out of the label', () => {
    expect(parseList('CBE - 1000000000001\nCBE – 1000000000002').entries).toEqual([
      { label: 'CBE', number: '1000000000001' },
      { label: 'CBE', number: '1000000000002' },
    ]);
  });

  it('reports a number it drops from a line it otherwise reads', () => {
    const { entries, skipped } = parseList('Mom: 1000000000001, 12345');
    expect(entries).toHaveLength(1);
    expect(skipped).toEqual(['Mom: 12345']);
  });

  it('reports the rest of a number split after 8 digits', () => {
    expect(parseList('CBE: 10000000 00001').skipped).toEqual(['CBE: 00001']);
    expect(parseList('CBE: 1000000000001 - 2nd account').skipped).toEqual([]);
  });

  it('skips lines with no label or no number', () => {
    expect(parseList('1000000000001\nCBE:\nPIN: 1234')).toEqual({
      entries: [],
      skipped: ['1000000000001', 'CBE:', 'PIN: 1234'],
    });
  });
});

describe('formatList', () => {
  it('writes a list that parses back to the same entries', () => {
    const list = 'CBE: 1000000000001\nMom: 1000000000002, 0911000000';
    const saved = withIds(list);
    expect(formatList(saved)).toBe(list);
    expect(withIds(formatList(saved))).toEqual(saved);
  });

  it('cannot be broken by a colon typed into the form', () => {
    const e = cleanEntry('Mom: home', '1000000000002')!;
    expect(withIds(formatList([{ ...e, id: '0' }]))).toEqual([{ ...e, id: '0' }]);
  });
});

describe('groupByLabel', () => {
  it('ignores case and keeps the order labels were saved in', () => {
    const groups = groupByLabel(withIds('Mom: 111111\nCBE: 222222\nmom: 333333'));
    expect(groups.map((g) => [g.label, g.accounts.length])).toEqual([
      ['Mom', 2],
      ['CBE', 1],
    ]);
  });
});

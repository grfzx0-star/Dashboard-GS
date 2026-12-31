import { describe, it, expect } from 'vitest';
import { escapeCSV, rowsToCSV } from './csv.js';

describe('escapeCSV', () => {
  it('leaves a plain value untouched', () => {
    expect(escapeCSV('hello')).toBe('hello');
  });

  it('turns null into an empty string', () => {
    expect(escapeCSV(null)).toBe('');
  });

  it('turns undefined into an empty string', () => {
    expect(escapeCSV(undefined)).toBe('');
  });

  it('stringifies a number', () => {
    expect(escapeCSV(42)).toBe('42');
  });

  it('quotes a value containing a comma', () => {
    expect(escapeCSV('a,b')).toBe('"a,b"');
  });

  it('doubles and quotes an embedded double quote', () => {
    expect(escapeCSV('he said "hi"')).toBe('"he said ""hi"""');
  });

  it('quotes a value containing a newline', () => {
    expect(escapeCSV('l1\nl2')).toBe('"l1\nl2"');
  });

  it('quotes a value containing a carriage return', () => {
    expect(escapeCSV('l1\r\nl2')).toBe('"l1\r\nl2"');
  });

  it('neutralises a leading =', () => {
    expect(escapeCSV('=SUM(A1)')).toBe("'=SUM(A1)");
  });

  it('neutralises a leading +', () => {
    expect(escapeCSV('+1+1')).toBe("'+1+1");
  });

  it('neutralises a leading -', () => {
    expect(escapeCSV('-2')).toBe("'-2");
  });

  it('neutralises a leading @', () => {
    expect(escapeCSV('@import')).toBe("'@import");
  });

  it('neutralises a formula hidden behind leading whitespace', () => {
    expect(escapeCSV('  =cmd|calc')).toBe("'  =cmd|calc");
  });

  it('does not treat an inner = as an injection', () => {
    expect(escapeCSV('a=b')).toBe('a=b');
  });
});

describe('rowsToCSV', () => {
  it('joins cells with commas and rows with newlines', () => {
    expect(rowsToCSV([['id', 'name'], ['1', 'a']])).toBe('id,name\n1,a');
  });

  it('escapes every cell', () => {
    expect(rowsToCSV([['id', 'note'], ['1', 'a,b']])).toBe('id,note\n1,"a,b"');
  });

  it('returns an empty string for no rows', () => {
    expect(rowsToCSV([])).toBe('');
  });
});

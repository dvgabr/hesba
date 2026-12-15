import { VALIDATION_MESSAGES, translateValidationMessage } from '@/localization/validation';

// The app has no Node type definitions (it is a React Native bundle), so the
// test borrows the runner's `require` with just the one function it needs.
declare function require(id: string): unknown;
const { readFileSync } = require('node:fs') as {
  readFileSync: (path: string, encoding: 'utf8') => string;
};

/** The schema files whose messages a form can show. */
const SCHEMA_FILES = ['src/utils/validation.ts', 'src/features/zakat/forms.ts'];

/** Quoted sentences: the shape every user-facing schema message has. */
const MESSAGE = /'([A-Z][^'\\]{6,90})'/g;

function messagesIn(file: string): string[] {
  const source = readFileSync(`${process.cwd()}/${file}`, 'utf8');
  const found: string[] = [];
  for (const match of source.matchAll(MESSAGE)) {
    const text = match[1];
    if (text === undefined) continue;
    if (text.includes(' ') && !found.includes(text)) found.push(text);
  }
  return found;
}

describe('validation messages', () => {
  it('translates every message the schemas can produce', () => {
    const missing: string[] = [];
    for (const file of SCHEMA_FILES) {
      for (const message of messagesIn(file)) {
        if (!VALIDATION_MESSAGES[message]) missing.push(`${file}: ${message}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('answers in the active language, not in the schema language', () => {
    expect(translateValidationMessage('Enter a valid amount', 'ar')).toBe('أدخل مبلغاً صحيحاً');
    expect(translateValidationMessage('Enter a valid amount', 'en')).toBe('Enter a valid amount');
    expect(translateValidationMessage('Quantity is too large', 'ar')).toBe('الكمية كبيرة زيادة');
  });

  it('falls back to a short localized sentence for anything untranslated', () => {
    // Zod's own defaults, such as a bare `.max(100)` with no message.
    expect(
      translateValidationMessage('Too big: expected string to have <=100 characters', 'ar'),
    ).toBe('راجع هذا الحقل');
    expect(translateValidationMessage('Too big: expected string to have <=100 characters', 'en')).toBe(
      'Check this field',
    );
    expect(translateValidationMessage(undefined, 'ar')).toBeUndefined();
  });
});

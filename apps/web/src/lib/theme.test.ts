import { describe, expect, it } from 'vitest';
import { COLOR_TOKENS, TEXT_BACKGROUND_PAIRS, contrastRatio } from './theme';

describe('colour tokens', () => {
  it.each(TEXT_BACKGROUND_PAIRS)(
    '$name meets WCAG AA 4.5:1 text contrast',
    ({ foreground, background }) => {
      const fgHex = COLOR_TOKENS[foreground];
      const bgHex = COLOR_TOKENS[background];
      const ratio = contrastRatio(fgHex, bgHex);
      expect(
        ratio,
        `${foreground} (${fgHex}) on ${background} (${bgHex}) is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('never uses bright red as a text token', () => {
    const textTokenValues = TEXT_BACKGROUND_PAIRS.map(
      ({ foreground }) => COLOR_TOKENS[foreground],
    );
    expect(textTokenValues).not.toContain(COLOR_TOKENS.accent);
  });
});

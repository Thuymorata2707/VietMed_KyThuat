import { assertRepairDescription } from './repair-description.rules';

describe('repair description rules', () => {
  it.each([undefined, null, '', '   '])(
    'rejects a missing or blank issue description (%s)',
    (description) => {
      expect(() => assertRepairDescription(description)).toThrow(
        'Problem description is required',
      );
    },
  );

  it('accepts a nonblank issue description', () => {
    expect(() => assertRepairDescription('Machine does not power on')).not.toThrow();
  });
});

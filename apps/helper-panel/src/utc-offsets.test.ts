import { expect, it } from 'vitest';
import catalogue from '../../../tools/fixtures/helper-features.json';
import { helperCopy } from './helper-copy';
import { UTC_OFFSETS } from './utc-offsets';

it('offers every real fixed offset, in order, and keeps the values that are already saved', () => {
  for (const saved of ['UTC', 'UTC-05:00', 'UTC+01:00', 'UTC+02:00', 'UTC+05:30', 'UTC+08:00']) expect(UTC_OFFSETS).toContain(saved);
  for (const added of ['UTC-03:00', 'UTC-08:00', 'UTC+03:00', 'UTC+05:45', 'UTC+09:00', 'UTC+10:30']) expect(UTC_OFFSETS).toContain(added);
  const minutes = UTC_OFFSETS.map((offset) => {
    const [, sign, hours, rest] = /^UTC(?:([+-])(\d\d):(\d\d))?$/.exec(offset)!;
    return sign ? (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(rest)) : 0;
  });
  expect(minutes).toEqual([...new Set(minutes)].sort((a, b) => a - b));
  expect([minutes[0], minutes.at(-1)]).toEqual([-12 * 60, 14 * 60]);
});

it('matches the options of the API for birthdays and reminders, with the same text in every language', () => {
  for (const key of ['community.birthdays', 'utility.reminders']) {
    const feature = catalogue.features.find((item) => item.key === key)!;
    const fields = feature.schema.sections.flatMap((section) => section.fields as Array<{ key: string; options?: string[][] }>);
    expect(fields.find((field) => field.key === 'timezone')!.options).toEqual(UTC_OFFSETS.map((offset) => [offset, offset]));
  }
  for (const offset of UTC_OFFSETS) for (const locale of ['pt', 'fr', 'es', 'de', 'tr', 'ar', 'zh', 'ru', 'ko'] as const) expect(helperCopy[offset]?.[locale]).toBe(offset);
});

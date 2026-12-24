import { expect, it, vi } from 'vitest';
import { createLoadGuard } from './load-lifecycle';
import { loadParts } from './server-data';

type Data = { features: string; stats: number; quotas: string };
const parts: Array<keyof Data> = ['features', 'stats', 'quotas'];
const failing = <T>(value: T, failures: number) => {
  let left = failures;
  return vi.fn(async () => {
    if (left-- > 0) throw new Error('temporary_failure');
    return value;
  });
};

it('reads only the failed parts again', async () => {
  const readers = { features: failing('list', 1), stats: failing(9, 0), quotas: failing('Plus', 0) };
  const apply = vi.fn();
  await loadParts<Data>(parts, readers, createLoadGuard(), apply, 1);
  expect(apply.mock.calls).toEqual([
    [{ stats: 9, quotas: 'Plus' }, ['features'], true],
    [{ features: 'list' }, [], false],
  ]);
  expect(readers.features).toHaveBeenCalledTimes(2);
  expect(readers.stats).toHaveBeenCalledTimes(1);
  expect(readers.quotas).toHaveBeenCalledTimes(1);
});

it('says what is still missing after one more attempt', async () => {
  const readers = { features: failing('list', 5), stats: failing(9, 5), quotas: failing('Plus', 1) };
  const apply = vi.fn();
  await loadParts<Data>(parts, readers, createLoadGuard(), apply, 1);
  expect(apply.mock.calls.at(-1)).toEqual([{ quotas: 'Plus' }, ['features', 'stats'], false]);
  expect(readers.features).toHaveBeenCalledTimes(2);
});

it('does not read again when everything arrived', async () => {
  const readers = { features: failing('list', 0), stats: failing(0, 0), quotas: failing('Free', 0) };
  const apply = vi.fn();
  await loadParts<Data>(parts, readers, createLoadGuard(), apply, 1);
  expect(apply.mock.calls).toEqual([[{ features: 'list', stats: 0, quotas: 'Free' }, [], false]]);
});

it('writes nothing after the panel left that server', async () => {
  let readers = { features: failing('list', 1), stats: failing(9, 0), quotas: failing('Plus', 0) };
  const before = createLoadGuard();
  const apply = vi.fn();
  const reading = loadParts<Data>(parts, readers, before, apply, 1);
  before.dispose();
  await reading;
  expect(apply).not.toHaveBeenCalled();

  const waiting = createLoadGuard();
  readers = { ...readers, features: failing('list', 1) };
  await loadParts<Data>(parts, readers, waiting, () => waiting.dispose(), 1);
  expect(readers.features).toHaveBeenCalledTimes(1);
});

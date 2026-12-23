import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const text = file => readFileSync(file, 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('Premium giveaway prizes are the server numbers that Premium is sold for', () => {
  const rules = text('site/giveaway-rules.html');
  const seats = rules.match(/Vozen Premium for (\d+) or (\d+) servers/)?.slice(1);
  assert.deepEqual(seats, ['2', '5']);
  const plans = text('site/premium.html');
  for (const number of seats) assert.match(plans, new RegExp(`\\b${number} servers\\b`));
  assert.match(rules, /Giveaways already announced keep the number of servers shown on their card\./);
  assert.match(rules, /Last updated: 22 December 2026/);
});

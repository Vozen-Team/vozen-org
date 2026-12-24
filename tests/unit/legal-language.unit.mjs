import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'parse5';

const attr = (node, name) => node.attrs?.find((entry) => entry.name === name)?.value;
const descendants = (node) => [node, ...(node.childNodes || []).flatMap(descendants)];
const elements = (node) => node.childNodes.filter((child) => child.tagName);

test('the English legal text keeps its own language and direction on translated pages', () => {
  for (const page of ['terms', 'privacy', 'report', 'giveaway-rules']) {
    const document = parse(readFileSync(new URL(`../../site/${page}.html`, import.meta.url), 'utf8'));
    const main = descendants(document).find((node) => node.tagName === 'main');
    const body = elements(main).at(-1);
    assert.equal(attr(body, 'class'), 'legal__body', page);
    assert.equal(attr(body, 'lang'), 'en', page);
    assert.equal(attr(body, 'dir'), 'ltr', page);
    // The back link, the title and the date label are translated, so they stay outside.
    assert.deepEqual(elements(main).slice(0, -1).map((node) => node.tagName), ['a', 'h1', 'p'], page);
    assert.equal(attr(main, 'lang'), undefined, page);
    assert.ok(!descendants(body).some((node) => attr(node, 'data-i18n')), page);
    assert.ok(descendants(body).filter((node) => node.tagName === 'h2').length > 3, page);
  }
});

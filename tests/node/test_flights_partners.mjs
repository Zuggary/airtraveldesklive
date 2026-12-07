import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validLinks, render} from '../../flights/partners.js';

const ok = {enabled: true, marker: '123456', links: [{label: 'Flights', href: 'https://tp.media/r?marker=123456&p=4114&u=https%3A%2F%2Fwww.aviasales.com'}]};

test('off, empty or bad marker shows nothing', () => {
  assert.deepEqual(validLinks({...ok, enabled: false}), []);
  assert.deepEqual(validLinks({...ok, marker: ''}), []);
  assert.deepEqual(validLinks({...ok, marker: 'abc'}), []);
  assert.deepEqual(validLinks(null), []);
});
test('a valid link passes', () => { assert.equal(validLinks(ok).length, 1); });
test('link without our marker, http, or junk label is dropped', () => {
  const bad = [
    {label: 'X', href: 'https://tp.media/r?p=4114'},
    {label: 'X', href: 'https://tp.media/r?marker=1234567'},
    {label: 'X', href: 'http://tp.media/r?marker=123456'},
    {label: '', href: 'https://tp.media/r?marker=123456'},
    {label: 'X', href: 'javascript:alert(1)//?marker=123456'},
  ];
  assert.deepEqual(validLinks({...ok, links: bad}), []);
});
test('the shipped partners.json passes its own guard when enabled', () => {
  const cfg = JSON.parse(readFileSync(new URL('../../flights/partners.json', import.meta.url), 'utf8'));
  if (cfg.enabled) assert.equal(validLinks(cfg).length, cfg.links.length, 'every configured link must be valid');
});

test('render fills the list with sponsored links and unhides the section', () => {
  const mk = tag => ({tag, kids: [], append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; }});
  const sec = {hidden: true}, ul = mk('ul');
  const doc = {getElementById: id => ({'fl-trip': sec, 'fl-trip-links': ul})[id], createElement: mk};
  assert.equal(render(doc, validLinks(ok)), true);
  assert.equal(sec.hidden, false);
  const a = ul.kids[0].kids[0];
  assert.equal(a.rel, 'sponsored noopener');
  assert.equal(a.textContent, 'Flights');
  assert.equal(render(doc, []), false);
});

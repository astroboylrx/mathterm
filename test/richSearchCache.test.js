const assert = require('assert');
const { Terminal } = require('@xterm/headless');

const settings = { mathSymbolSearch: true };
global.window = { mathterm: {} };
const stubs = {
  state: { state: {}, getActivePane: () => null, isActivePane: () => false },
  settings: { settings }
};
for (const [mod, exports] of Object.entries(stubs)) {
  require.cache[require.resolve('../src/renderer/' + mod)] = { exports };
}

const { collectRichMatches } = require('../src/renderer/search');
const { collectRichSearchMatches } = require('../src/renderer/mathSearch');
const { collectLogicalBufferLines } = require('../src/renderer/bufferText');

function tabFor(source, extra = {}) {
  return { richSearchSource: source, richSearchNormalizeCache: new Map(), ...extra };
}

// A rendered file: repeated steps reuse one result; a new query or a changed
// symbol-search setting computes again, and results match the uncached search.
{
  const lines = ['energy $E = mc^2$', 'alpha \\alpha and α', 'nothing here'].map((text, y) => ({ y, text }));
  const tab = tabFor({ type: 'file', sourceStartY: 0, sourceEndY: 2, lines });
  tab.richSearchQuery = 'α';
  const first = collectRichMatches(tab);
  assert.deepStrictEqual(first, collectRichSearchMatches(lines, 'α', { mathSymbolSearch: true }));
  assert.ok(first.length >= 2);
  assert.strictEqual(collectRichMatches(tab), first);

  tab.richSearchQuery = 'energy';
  const second = collectRichMatches(tab);
  assert.notStrictEqual(second, first);
  assert.deepStrictEqual(second, collectRichSearchMatches(lines, 'energy', { mathSymbolSearch: true }));

  tab.richSearchQuery = 'α';
  settings.mathSymbolSearch = false;
  assert.deepStrictEqual(collectRichMatches(tab), collectRichSearchMatches(lines, 'α', { mathSymbolSearch: false }));
  settings.mathSymbolSearch = true;
}

// Manual Math Mode: the frozen snapshot is read once per source, not per step.
(async () => {
  const term = new Terminal({ cols: 30, rows: 4, scrollback: 100, allowProposedApi: true });
  await new Promise(resolve => term.write('a long line that wraps past thirty columns with \\alpha\r\nbeta\r\n', resolve));
  const buf = term.buffer.active;
  let reads = 0;
  const counted = { ...buf, length: buf.length, getLine: y => { reads++; return buf.getLine(y); } };
  const virtual = { active: true, sourceBuffer: counted, sourceStartY: 0, sourceEndY: buf.length - 1 };
  const tab = tabFor({ type: 'virtual' }, { richVirtual: virtual, richSearchQuery: 'alpha' });
  const expected = collectRichSearchMatches(collectLogicalBufferLines(buf, 0, buf.length - 1), 'alpha', { mathSymbolSearch: true });
  assert.deepStrictEqual(collectRichMatches(tab), expected);
  const afterFirst = reads;
  assert.ok(afterFirst > 0);
  tab.richSearchQuery = 'beta';
  collectRichMatches(tab);
  collectRichMatches(tab);
  assert.strictEqual(reads, afterFirst);

  // A new Math Mode entry brings a new source object, so nothing carries over.
  tab.richSearchSource = { type: 'virtual' };
  collectRichMatches(tab);
  assert.ok(reads > afterFirst);

  // Without a frozen snapshot the source could change, so nothing is cached.
  const live = tabFor({ type: 'virtual' }, {
    richVirtual: { active: true, sourceBuffer: null, sourceStartY: 0, sourceEndY: buf.length - 1 },
    term: { buffer: { active: buf } },
    richSearchQuery: 'beta'
  });
  assert.notStrictEqual(collectRichMatches(live), collectRichMatches(live));
  assert.strictEqual(live.richSearchSource.searchLines, undefined);

  term.dispose();
  console.log('rich search cache tests passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});

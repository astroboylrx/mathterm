const assert = require('assert');
const { Terminal } = require('@xterm/headless');
const {
  keepLatestRows,
  promptScanRange,
  findPrefixPromptRows,
  promptMarkerSemanticText,
  capturePromptMarkerSnapshot,
  promptMarkerSnapshotMatches,
  PROMPT_SNAPSHOT_MAX_CHARS
} = require('../src/renderer/promptTrack');

function line(text, wrapped = false) {
  const cells = [...text].map(ch => ({
    getChars: () => ch,
    getWidth: () => 1
  }));
  cells.push({ getChars: () => '', getWidth: () => 1 });
  return {
    isWrapped: wrapped,
    length: cells.length,
    getCell: x => cells[x] || null,
    translateToString: () => text
  };
}

function buffer(rows) {
  return {
    getLine(y) {
      return rows[y] || null;
    }
  };
}

function marker(lineNumber) {
  return { line: lineNumber, isDisposed: false };
}

function entry(start, end) {
  return { start: marker(start), end: marker(end) };
}

function testSnapshotSurvivesSoftReflow() {
  const original = buffer([
    line('user@host:~$ echo a very '),
    line('long command', true)
  ]);
  // OSC 133;B is emitted before input, so its marker remains on the first
  // physical row even when the completed command later wraps.
  const prompt = entry(0, 0);
  assert.strictEqual(capturePromptMarkerSnapshot(original, prompt), true);
  assert.strictEqual(prompt.snapshotText, 'user@host:~$ echo a very long command');

  const reflowed = buffer([
    line('user@host:~$ '),
    line('echo a very ', true),
    line('long command', true)
  ]);
  prompt.start.line = 0;
  prompt.end.line = 0;
  assert.strictEqual(promptMarkerSnapshotMatches(reflowed, prompt), true);
}

function testSnapshotPreservesMultilinePromptBoundaries() {
  const original = buffer([
    line('user@host ~/project'),
    line('$ printf hello')
  ]);
  const prompt = entry(0, 1);
  assert.strictEqual(
    promptMarkerSemanticText(original, prompt),
    'user@host ~/project\n$ printf hello'
  );
  assert.strictEqual(capturePromptMarkerSnapshot(original, prompt), true);

  const reflowed = buffer([
    line('user@host '),
    line('~/project', true),
    line('$ printf '),
    line('hello', true)
  ]);
  prompt.start.line = 0;
  prompt.end.line = 3;
  assert.strictEqual(promptMarkerSnapshotMatches(reflowed, prompt), true);
}

function testTuiRewriteInvalidatesPromptSnapshot() {
  const original = buffer([line('$ claude')]);
  const prompt = entry(0, 0);
  assert.strictEqual(capturePromptMarkerSnapshot(original, prompt), true);

  const rewritten = buffer([
    line('Claude Code v2.1.246'),
    line('Please derive the escape velocity formula.'),
    line('Thought for 25s')
  ]);
  prompt.end.line = 2;
  assert.strictEqual(promptMarkerSnapshotMatches(rewritten, prompt), false);
}

function testWhitespacePlacementAcrossReflowIsIgnored() {
  const original = buffer([
    line('$ command with '),
    line('arguments', true)
  ]);
  const prompt = entry(0, 1);
  assert.strictEqual(capturePromptMarkerSnapshot(original, prompt), true);

  const reflowed = buffer([
    line('$ command '),
    line('with arguments', true)
  ]);
  prompt.end.line = 1;
  assert.strictEqual(promptMarkerSnapshotMatches(reflowed, prompt), true);
}

function testMissingSnapshotRemainsValid() {
  const prompt = entry(0, 0);
  assert.strictEqual(promptMarkerSnapshotMatches(buffer([line('anything')]), prompt), true);
}

function testOversizedRewriteInvalidatesSmallSnapshot() {
  const original = buffer([line('$ claude')]);
  const prompt = entry(0, 0);
  assert.strictEqual(capturePromptMarkerSnapshot(original, prompt), true);

  const rewritten = buffer([line('x'.repeat(PROMPT_SNAPSHOT_MAX_CHARS + 1))]);
  assert.strictEqual(promptMarkerSnapshotMatches(rewritten, prompt), false);
}

testSnapshotSurvivesSoftReflow();
testSnapshotPreservesMultilinePromptBoundaries();
testTuiRewriteInvalidatesPromptSnapshot();
testWhitespacePlacementAcrossReflowIsIgnored();
testMissingSnapshotRemainsValid();
testOversizedRewriteInvalidatesSmallSnapshot();

// Once the scrollback is full, xterm's storage wraps around and getLine() past
// the end returns old rows instead of nothing. The rebuild range must stop at
// the last real row, or those reads become prompts that do not exist.
async function testPrefixScanStaysInsideFullBuffer() {
  const scrollback = 50;
  const term = new Terminal({ cols: 40, rows: 5, scrollback, allowProposedApi: true });
  let text = '';
  for (let i = 0; i < 120; i++) text += `user@host:~$ cmd ${i}\r\noutput ${i}\r\n`;
  await new Promise(resolve => term.write(text, resolve));
  const buf = term.buffer.active;
  assert.strictEqual(buf.length, scrollback + 5);

  const { startY, endY } = promptScanRange(buf, scrollback);
  assert.strictEqual(startY, 0);
  assert.strictEqual(endY, buf.length - 1);
  const rows = findPrefixPromptRows(buf, 'user@host', startY, endY);
  const expected = [];
  for (let y = 0; y < buf.length; y++) {
    if (buf.getLine(y).translateToString(true).startsWith('user@host')) expected.push(y);
  }
  assert.deepStrictEqual(rows, expected);

  // The old bound, baseY + length - 1, read stale rows past the end.
  const stale = findPrefixPromptRows(buf, 'user@host', 0, buf.baseY + buf.length - 1);
  assert.ok(stale.some(y => y >= buf.length));
  term.dispose();
}

// Same survivors as removing the minimum until `limit` remain, in their
// original insertion order.
function testKeepLatestRows() {
  const removeMinimum = (set, limit) => { while (set.size > limit) set.delete(Math.min(...set)); };
  for (const [size, limit] of [[0, 5], [5, 5], [6, 5], [40, 7], [3000, 500]]) {
    const rows = Array.from({ length: size }, (_, i) => (i * 7919) % (size * 3 + 1));
    const a = new Set(rows);
    const b = new Set(rows);
    keepLatestRows(a, limit);
    removeMinimum(b, limit);
    assert.deepStrictEqual([...a], [...b], `size ${size}, limit ${limit}`);
  }
}

testKeepLatestRows();
testPrefixScanStaysInsideFullBuffer().then(() => {
  console.log('promptTrack tests passed');
}).catch(err => {
  console.error(err);
  process.exit(1);
});

const assert = require('assert');
const path = require('path');

global.window = {
  mathterm: {
    fs: { existsSync: () => true, statSync: () => ({ isDirectory: () => true }) },
    path: path.posix,
    os: { homedir: () => '/home/user', tmpdir: () => '/tmp', env: { USER: 'user' }, userInfo: () => ({ username: 'user' }) }
  }
};
const stubs = {
  state: { state: { _hostname: 'host', workspaces: [] }, getActivePane: () => null, updateStatusBarCwd: () => {} },
  sessionEvents: { markSessionChanged: () => {} }
};
for (const [mod, exports] of Object.entries(stubs)) {
  require.cache[require.resolve('../src/renderer/' + mod)] = { exports };
}

const { tabTrackTitle } = require('../src/renderer/titleTrack');

function feed(chunks) {
  const pane = {};
  for (const chunk of chunks) tabTrackTitle(pane, chunk);
  return pane;
}

const title = '\x1b]0;user@remote:~/proj\x07';

// Whole, or split anywhere inside the OSC, the title is read.
for (let cut = 0; cut <= title.length; cut++) {
  const pane = feed(['output\r\n' + title.slice(0, cut), title.slice(cut) + 'more output']);
  assert.strictEqual(pane.cwd, '/home/user/proj', `split at ${cut}`);
  assert.strictEqual(pane._promptPrefix, 'user@remote', `split at ${cut}`);
  assert.strictEqual(pane.displayHost, 'remote', `split at ${cut}`);
}

// Output without any OSC leaves nothing buffered.
assert.strictEqual(feed(['plain output\r\n', 'more\r\n'])._titleBuf, '');
// A lone ESC that turns out to start something else is dropped with the next chunk.
assert.strictEqual(feed(['text\x1b', '[0m done'])._titleBuf, '');

console.log('title tracking tests passed');

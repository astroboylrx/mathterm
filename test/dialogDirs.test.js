const assert = require('assert');
const path = require('path');
const { createDialogDirs } = require('../src/main/dialogDirs');

const home = path.join(path.sep, 'home', 'user');
const existing = new Set([home, path.join(home, 'notes'), path.join(home, 'exports')]);
const dirs = createDialogDirs({ homedir: () => home, isDir: dir => existing.has(dir) });

// Nothing picked yet: start at home, not Electron's Downloads default.
assert.strictEqual(dirs.defaultPath('open'), home);
assert.strictEqual(dirs.defaultPath('export', 'a.pdf'), path.join(home, 'a.pdf'));

// Each dialog kind remembers its own folder.
dirs.remember('open', path.join(home, 'notes', 'paper.md'));
dirs.remember('export', path.join(home, 'exports', 'old.png'));
assert.strictEqual(dirs.defaultPath('open'), path.join(home, 'notes'));
assert.strictEqual(dirs.defaultPath('export', 'a.pdf'), path.join(home, 'exports', 'a.pdf'));

// A canceled dialog leaves the remembered folder alone.
dirs.remember('open', undefined);
assert.strictEqual(dirs.defaultPath('open'), path.join(home, 'notes'));

// A remembered folder that has since been removed falls back to home.
dirs.remember('open', path.join(home, 'gone', 'x.md'));
assert.strictEqual(dirs.defaultPath('open'), home);

console.log('dialog dirs tests passed');

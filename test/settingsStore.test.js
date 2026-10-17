const assert = require('assert');
const path = require('path');

global.window = {
  mathterm: {
    os: { platform: 'linux', env: { XDG_CONFIG_HOME: '/nonexistent/config' }, homedir: () => '/nonexistent' },
    path,
    fs: {}
  }
};

const { DEFAULTS, mergeIncoming } = require('../src/shared/settingsStore');

// The bundled fonts are the default, and earlier defaults follow them.
assert.strictEqual(DEFAULTS.fontFamily, '"JuliaMono Nerd Font Mono", "Sarasa Term SC Nerd", monospace');
assert.strictEqual(mergeIncoming({}).fontFamily, DEFAULTS.fontFamily);
for (const legacy of ['"JetBrainsMono Nerd Font Mono", monospace', '"JuliaMono Nerd Font Mono", monospace']) {
  assert.strictEqual(mergeIncoming({ fontFamily: legacy }).fontFamily, DEFAULTS.fontFamily, legacy);
}
// A font the user chose is kept, even one naming JetBrains Mono.
assert.strictEqual(mergeIncoming({ fontFamily: '"Fira Code", monospace' }).fontFamily, '"Fira Code", monospace');
assert.strictEqual(
  mergeIncoming({ fontFamily: '"JetBrainsMono Nerd Font Mono", "Noto Sans Mono", monospace' }).fontFamily,
  '"JetBrainsMono Nerd Font Mono", "Noto Sans Mono", monospace'
);
assert.strictEqual(mergeIncoming({ fontFamily: '  ' }).fontFamily, DEFAULTS.fontFamily);

// Line height: default 1.2, numeric strings from the form accepted, clamped to [1, 2].
assert.strictEqual(DEFAULTS.lineHeight, 1.2);
assert.strictEqual(mergeIncoming({}).lineHeight, 1.2);
assert.strictEqual(mergeIncoming({ lineHeight: '1.35' }).lineHeight, 1.35);
assert.strictEqual(mergeIncoming({ lineHeight: 1.333333 }).lineHeight, 1.33);
assert.strictEqual(mergeIncoming({ lineHeight: 0.5 }).lineHeight, 1);
assert.strictEqual(mergeIncoming({ lineHeight: 3 }).lineHeight, 2);
for (const bad of ['', 'abc', null, NaN, undefined]) {
  assert.strictEqual(mergeIncoming({ lineHeight: bad }).lineHeight, 1.2, String(bad));
}

console.log('settings store tests passed');

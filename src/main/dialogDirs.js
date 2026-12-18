// Since Electron 43, file dialogs open in Downloads unless given a defaultPath,
// and the OS no longer restores the last folder the user picked. Remember the
// last folder per dialog kind ourselves, starting from the home directory.
const fs = require('fs');
const os = require('os');
const path = require('path');

function createDialogDirs({ homedir = os.homedir, isDir = defaultIsDir } = {}) {
  const lastDirs = new Map();

  function dirFor(kind) {
    const dir = lastDirs.get(kind);
    if (dir && isDir(dir)) return dir;
    return homedir();
  }

  return {
    // Directory to start the dialog in, or a file in that directory when a
    // suggested file name is given.
    defaultPath(kind, fileName) {
      const dir = dirFor(kind);
      return fileName ? path.join(dir, fileName) : dir;
    },
    remember(kind, filePath) {
      if (filePath) lastDirs.set(kind, path.dirname(filePath));
    }
  };
}

function defaultIsDir(dir) {
  try { return fs.statSync(dir).isDirectory(); } catch { return false; }
}

module.exports = { createDialogDirs };

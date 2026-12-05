#!/usr/bin/env node
/**
 * Runs the Python ML service with the project's virtual environment
 * (ml-service/.venv) on Windows, macOS and Linux.
 *
 *   node scripts/run-ml.js           start the API on port 8000 (auto-reload)
 *   node scripts/run-ml.js --test    run pytest
 *   node scripts/run-ml.js --train   retrain and print accuracy
 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ML_DIR = path.join(__dirname, '..', 'ml-service');
const isWin = process.platform === 'win32';

function findPython() {
  const venvPy = isWin ? path.join(ML_DIR, '.venv', 'Scripts', 'python.exe') : path.join(ML_DIR, '.venv', 'bin', 'python');
  if (fs.existsSync(venvPy)) return { cmd: venvPy, venv: true };
  for (const cmd of isWin ? ['python', 'py'] : ['python3', 'python']) {
    const r = spawnSync(cmd, ['--version'], { stdio: 'ignore' });
    if (r.status === 0) return { cmd, venv: false };
  }
  return null;
}

const py = findPython();
if (!py) {
  console.error('[ml] Python 3 was not found. Install Python 3.10+ and run "npm run setup".');
  console.error('[ml] The website still works without it; only auto-tagging is off.');
  process.exit(process.argv.includes('--test') ? 1 : 0);
}
if (!py.venv) console.warn('[ml] ml-service/.venv not found, using system Python. Run "npm run setup" if imports fail.');

let args;
if (process.argv.includes('--test')) args = ['-m', 'pytest', '-q'];
else if (process.argv.includes('--train')) args = ['train.py'];
else {
  const port = process.env.ML_PORT || '8000';
  args = ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', port, '--reload', '--reload-dir', 'app'];
}

const child = spawn(py.cmd, args, { cwd: ML_DIR, stdio: 'inherit' });
child.on('exit', (code) => {
  if (code && !process.argv.includes('--test') && !process.argv.includes('--train')) {
    console.error('[ml] ML service stopped. If you see "No module named uvicorn", run "npm run setup".');
  }
  process.exit(code ?? 0);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));

#!/usr/bin/env node
/**
 * One-time setup:
 *   1. npm install in the root, server and client
 *   2. creates ml-service/.venv and installs Python packages
 *   3. creates server/.env from .env.example (if missing)
 *
 *   npm run setup            everything
 *   npm run setup -- --no-ml skip the Python part
 */
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

// npm is a .cmd file on Windows and needs a shell. Python must NOT go through a shell:
// paths with spaces or quotes (like "C:\Ritik's Website") would break.
function run(cmd, args, cwd, label, { shell = false } = {}) {
  console.log(`\n> ${label}`);
  // With a shell, Node wants one command string (args here are simple words).
  const r = shell
    ? spawnSync([cmd, ...args].join(' '), { cwd, stdio: 'inherit', shell })
    : spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`\n[setup] Failed: ${label}`);
    process.exit(r.status || 1);
  }
}

run(npm, ['install'], ROOT, 'Installing root tools (concurrently)', { shell: isWin });
run(npm, ['install'], path.join(ROOT, 'server'), 'Installing server packages', { shell: isWin });
run(npm, ['install'], path.join(ROOT, 'client'), 'Installing client packages', { shell: isWin });

// server/.env
const envPath = path.join(ROOT, 'server', '.env');
if (!fs.existsSync(envPath)) {
  let text = fs.readFileSync(path.join(ROOT, 'server', '.env.example'), 'utf8');
  text = text.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`);
  text = text.replace(/^CR_SIGNUP_CODE=.*$/m, `CR_SIGNUP_CODE=CR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`);
  fs.writeFileSync(envPath, text);
  console.log('\n[setup] Created server/.env (MONGO_URI is empty = temporary in-memory database).');
} else {
  console.log('\n[setup] server/.env already exists, leaving it as is.');
}

if (process.argv.includes('--no-ml')) {
  console.log('\n[setup] Skipped the Python ML service (--no-ml).');
} else {
  const ML = path.join(ROOT, 'ml-service');
  const venvPy = isWin ? path.join(ML, '.venv', 'Scripts', 'python.exe') : path.join(ML, '.venv', 'bin', 'python');
  let sysPy = null;
  for (const c of isWin ? ['python', 'py'] : ['python3', 'python']) {
    if (spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0) {
      sysPy = c;
      break;
    }
  }
  if (!fs.existsSync(venvPy) && !sysPy) {
    console.warn('\n[setup] Python 3 not found: skipping the ML service. The site works; auto-tagging stays off.');
  } else {
    if (!fs.existsSync(venvPy)) run(sysPy, ['-m', 'venv', '.venv'], ML, 'Creating Python virtual environment (ml-service/.venv)');
    run(venvPy, ['-m', 'pip', 'install', '--upgrade', 'pip'], ML, 'Upgrading pip');
    run(venvPy, ['-m', 'pip', 'install', '-r', 'requirements-dev.txt'], ML, 'Installing Python packages');
    run(venvPy, ['train.py'], ML, 'Training the topic tagger');
  }
}

console.log('\n[setup] Done! Start everything with:  npm run dev');
console.log('        Then open http://localhost:5173');

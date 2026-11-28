'use strict';
// Builds backend/dist: the Lambda source plus production dependencies (nodemailer). Terraform zips this folder.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
fs.cpSync(path.join(root, 'src'), dist, { recursive: true });
fs.copyFileSync(path.join(root, 'package.json'), path.join(dist, 'package.json'));
if (fs.existsSync(path.join(root, 'package-lock.json'))) {
  fs.copyFileSync(path.join(root, 'package-lock.json'), path.join(dist, 'package-lock.json'));
}
const install = fs.existsSync(path.join(dist, 'package-lock.json')) ? 'npm ci' : 'npm install';
execSync(`${install} --omit=dev --no-audit --no-fund`, { cwd: dist, stdio: 'inherit' });
console.log('Built', dist);

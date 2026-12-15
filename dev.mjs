import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const services = [
  { name: 'backend', args: ['--cwd', 'backend', 'dev'] },
  { name: 'frontend', args: ['--cwd', 'frontend', 'dev'] },
];

const children = services.map(({ name, args }) => {
  const child = spawn('yarn', args, { cwd: root, stdio: ['inherit', 'pipe', 'pipe'] });
  const prefix = `[${name}] `;
  child.stdout?.on('data', (chunk) => process.stdout.write(chunk.toString().replace(/^/gm, prefix)));
  child.stderr?.on('data', (chunk) => process.stderr.write(chunk.toString().replace(/^/gm, prefix)));
  child.on('exit', (code) => {
    if (code && code !== 0) shutdown(code);
  });
  return child;
});

let exiting = false;
function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 150);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function run(action: 'seed' | 'delete'): void {
  const backend = path.resolve(process.cwd(), 'backend');
  const venv =
    process.platform === 'win32'
      ? path.join(backend, '.venv', 'Scripts', 'python.exe')
      : path.join(backend, '.venv', 'bin', 'python');
  const python = process.env.E2E_PYTHON || (fs.existsSync(venv) ? venv : 'python');
  execFileSync(python, ['scripts/e2e_admin.py', action], {
    cwd: backend,
    stdio: 'inherit',
  });
}

export default function globalSetup(): void {
  run('seed');
}

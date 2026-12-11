import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export default function globalTeardown(): void {
  const backend = path.resolve(process.cwd(), 'backend');
  const venv =
    process.platform === 'win32'
      ? path.join(backend, '.venv', 'Scripts', 'python.exe')
      : path.join(backend, '.venv', 'bin', 'python');
  const python = process.env.E2E_PYTHON || (fs.existsSync(venv) ? venv : 'python');
  execFileSync(python, ['scripts/e2e_admin.py', 'delete'], {
    cwd: backend,
    stdio: 'inherit',
  });
  execFileSync(python, ['scripts/e2e_cleanup.py'], {
    cwd: backend,
    stdio: 'inherit',
  });
}

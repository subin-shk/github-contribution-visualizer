// Runs Vitest from the real-cased project path. On Windows, a working directory such as
// "d:\project" (lowercase drive) makes Vitest load two copies of itself and fail with
// "Vitest failed to find the runner". Arguments are passed through: npm test -- --watch
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
const bin = realpathSync.native(fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)));
const args = process.argv.slice(2);
const result = spawnSync(process.execPath, [bin, ...(args.length ? args : ['run'])], { cwd: root, stdio: 'inherit' });
process.exit(result.status ?? 1);

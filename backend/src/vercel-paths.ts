import * as fs from 'fs';
import * as path from 'path';
import * as modulePkg from 'node:module';

/**
 * In Vercel Services monorepos (`root: "backend/"`), `@vercel/backends` places
 * compiled `dist/` files at `/var/task/src/*` while NFT-traced dependencies
 * live under `/var/task/backend/node_modules`. Register that directory on
 * Node's module search path before any third-party imports execute.
 */
const candidatePaths = [
  path.resolve(process.cwd(), 'backend', 'node_modules'),
  path.resolve(__dirname, '..', '..', 'backend', 'node_modules'),
  '/var/task/backend/node_modules',
];

const extraPaths = Array.from(
  new Set(candidatePaths.filter((p) => fs.existsSync(p))),
);

if (extraPaths.length > 0) {
  const existing = process.env.NODE_PATH
    ? process.env.NODE_PATH.split(path.delimiter).filter(Boolean)
    : [];
  const next = Array.from(new Set([...extraPaths, ...existing]));
  process.env.NODE_PATH = next.join(path.delimiter);

  const mod = modulePkg as unknown as {
    _initPaths?: () => void;
    Module?: { _initPaths?: () => void };
  };
  (mod._initPaths ?? mod.Module?._initPaths)?.();
}

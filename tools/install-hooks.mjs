// Runs on `npm install`: points git at the committed hooks in .githooks. Does nothing outside a git
// checkout (a tarball, a container build), where there is nothing to protect.
import { execFileSync } from 'node:child_process';

try {
  execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
} catch {
  process.exit(0);
}
execFileSync('git', ['config', 'core.hooksPath', '.githooks']);

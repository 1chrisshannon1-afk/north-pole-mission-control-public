// Refuses a commit message whose first line is not a conventional commit (`feat(sim-core): ...`).
// Called by .githooks/commit-msg with the path of the message file.
import { readFileSync } from 'node:fs';

const types = 'feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert';
const conventional = new RegExp(`^(${types})(\\([a-z0-9][a-z0-9/-]*\\))?!?: \\S.*$`);
const generated = /^(Merge |Revert ")/;

const file = process.argv[2];
if (!file) {
  console.error('check-commit-msg: pass the path of the commit message file.');
  process.exit(2);
}

const subject = readFileSync(file, 'utf8')
  .split('\n')
  .find((line) => line.trim() !== '' && !line.startsWith('#'));

if (subject === undefined || (!conventional.test(subject) && !generated.test(subject))) {
  console.error(`Commit refused: "${subject ?? ''}" is not a conventional commit.`);
  console.error(
    `Write it as <type>(<scope>): <summary>, with type one of: ${types.replaceAll('|', ', ')}.`,
  );
  console.error('Example: feat(sim-core): add the forecast');
  process.exit(1);
}

// The engine is pure (docs/architecture.md, ground rule 3): no clock, no unseeded randomness, no
// network, no DOM. This config bans the ways to reach each of them inside `sim-core`.

const clock = ['Date', 'performance', 'setTimeout', 'setInterval', 'requestAnimationFrame'];
const network = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator'];
const dom = ['window', 'document', 'self', 'localStorage', 'sessionStorage', 'indexedDB'];
// Other doors to the host: its process, its locale, its scheduler and its shared memory.
const host = ['process', 'Intl', 'setImmediate', 'queueMicrotask', 'Atomics'];
const globalsBanned = [...clock, ...network, ...dom, ...host, 'crypto'];

const why = (name) =>
  `\`${name}\` is not allowed in sim-core: the engine is pure, with no clock, randomness, network or DOM (docs/architecture.md, ground rule 3).`;

const importMessage =
  'sim-core imports nothing that reaches the network, the DOM or the runtime (docs/architecture.md, ground rule 3).';

/** @type {import('eslint').Linter.Config[]} */
export const simCorePurity = [
  {
    files: ['src/sim-core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...globalsBanned.map((name) => ({ name, message: why(name) })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: why('Math.random') },
        ...['globalThis', 'window', 'self'].flatMap((object) =>
          globalsBanned.map((property) => ({ object, property, message: why(property) })),
        ),
      ],
      'no-restricted-syntax': ['error', { selector: 'ImportExpression', message: importMessage }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', 'react', 'react/*', 'react-dom', 'react-dom/*', 'hono', 'hono/*'],
              message: importMessage,
            },
            {
              group: ['firebase', 'firebase/*', '@google-cloud/*', 'http', 'https', 'fs', 'net'],
              message: importMessage,
            },
          ],
        },
      ],
    },
  },
];

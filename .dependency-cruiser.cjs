// The module table of docs/architecture.md as rules. Two things are enforced: a module imports only
// the modules the table allows, and only through their `index.ts` (ground rule 4).

const everyModuleAbove = [
  'contracts',
  'content',
  'sim-core',
  'showrunner',
  'head-elf',
  'room',
  'feedback',
  'audio',
  'fx',
  'ui-kit',
];

/** Module name -> the modules it may import. Keep in step with the table in docs/architecture.md. */
const mayImport = {
  contracts: [],
  content: ['contracts'],
  'sim-core': ['contracts'],
  showrunner: ['contracts', 'sim-core'],
  'head-elf': ['contracts', 'sim-core'],
  room: ['contracts'],
  feedback: ['contracts'],
  audio: ['contracts'],
  fx: ['contracts'],
  'ui-kit': [],
  'screens/stage': everyModuleAbove,
  'screens/phone': ['contracts', 'room', 'feedback', 'ui-kit'],
  'screens/remote': ['contracts', 'room', 'ui-kit'],
  service: ['contracts'],
};

const dir = (module) => (module === 'service' ? 'service' : `src/${module}`);

const forbidden = Object.entries(mayImport).flatMap(([module, allowed]) => [
  {
    name: `${module}-imports-only-what-the-table-allows`,
    comment: `${module} may import only: ${allowed.join(', ') || 'nothing'} (docs/architecture.md, Modules).`,
    severity: 'error',
    from: { path: `^${dir(module)}/` },
    to: {
      path: '^(src|service)/',
      pathNot: [dir(module), ...allowed.map(dir)].map((d) => `^${d}/`),
    },
  },
  {
    name: `${module}-is-reached-only-through-its-index`,
    comment: `Import ${module} through its index.ts, never one of its internal files (ground rule 4).`,
    severity: 'error',
    from: { pathNot: `^${dir(module)}/` },
    to: { path: `^${dir(module)}/`, pathNot: `^${dir(module)}/index\\.ts$` },
  },
]);

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden,
  options: {
    doNotFollow: { path: 'node_modules' },
    // Read `import type` too: a type is still a dependency, and the table binds it (ground rule 4).
    tsPreCompilationDeps: true,
  },
};

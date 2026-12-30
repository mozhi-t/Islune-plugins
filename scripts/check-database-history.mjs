// Check every historical declaration reachable from the base, independently
// of any proposed changes to the package's local baseline.
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { parseDatabaseSchema } from '../packages/plugin-protocol/src/database.ts';

const [base, output] = process.argv.slice(2);
if (base !== 'HEAD' && !/^[a-f0-9]{40}$/.test(base))
  throw new Error('Expected HEAD or a git commit SHA.');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
if (git('rev-parse', '--is-shallow-repository').trim() === 'true')
  throw new Error('Fetch the full plugin history before checking database upgrades.');
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));
const tracked = new Set(git('ls-tree', '-r', '--name-only', base, 'plugins/official').split('\n'));
const current = new Set();
const history = new Map();
for (const item of await readdir('plugins/official', { withFileTypes: true })) {
  if (!item.isDirectory()) continue;
  const dir = 'plugins/official/' + item.name;
  const path = dir + '/database/schema.json';
  const manifest = await read(dir + '/manifest.json');
  const input = await read(path).catch((error) => {
    if (error.code !== 'ENOENT' || tracked.has(path)) throw error;
    return null;
  });
  if (!input) continue;
  current.add(path);
  const next = parseDatabaseSchema(input);
  const sources = [];
  if (tracked.has(path)) {
    const prior = JSON.parse(git('show', base + ':' + dir + '/manifest.json'));
    if (prior.id !== manifest.id || prior.dbNamespace !== manifest.dbNamespace)
      throw new Error(item.name + ' changed plugin identity or namespace.');
    const commits = git('log', '--format=%H', '--diff-filter=AM', base, '--', path)
      .trim()
      .split('\n');
    const seen = new Set();
    for (const revision of new Set([base, ...commits.filter(Boolean)])) {
      const source = JSON.parse(git('show', revision + ':' + path));
      const key = JSON.stringify(source);
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        parseDatabaseSchema(input, source);
      } catch (cause) {
        throw new Error(
          item.name + ' cannot upgrade from ' + revision + ' v' + source.schemaVersion,
          { cause },
        );
      }
      if (source.schemaVersion < next.schemaVersion) sources.push(source);
    }
    if (sources.length) {
      const baseline = await read(dir + '/database/schema.previous.json');
      if (!seen.has(JSON.stringify(baseline)) || baseline.schemaVersion >= next.schemaVersion)
        throw new Error(item.name + ' has no matching previous database in Git history.');
    }
  }
  history.set(manifest.id, sources);
  if (output !== '--json')
    console.log(
      manifest.id,
      sources.map((s) => s.schemaVersion),
      '->',
      next.schemaVersion,
    );
}
for (const file of tracked) {
  if (/^plugins\/official\/[^/]+\/database\/schema\.json$/.test(file) && !current.has(file))
    throw new Error('Removed published database ' + file);
}
if (output === '--json') process.stdout.write(JSON.stringify(Object.fromEntries(history)));

import { verify } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { officialPluginPublicKey } from './official-plugin-key.mjs';
import {
  batchTag,
  catalogFile,
  pluginFile,
  requireCondition,
  samePackageTarget,
  sha256,
  validateBatch,
  validateCatalog,
} from './release.mjs';

const repository = process.env.GITHUB_REPOSITORY;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const github = (...args) =>
  execFileSync('gh', [...args, '--repo', repository], { encoding: 'utf8' });
const readGitJson = (ref, file) => JSON.parse(git('show', ref + ':' + file));
const releaseFile = /^releases\/(\d{4}-\d{2}-\d{2})\/manifest\.json$/;
const titlePattern = /^repo\(releases\): (plugins-\d{4}-\d{2}-\d{2})$/;
const hashPattern = /^[a-f0-9]{40}$/;

function datedFiles(base, head) {
  return git('diff', '--name-only', base, head)
    .split('\n')
    .filter((path) => releaseFile.test(path));
}

function catalogAt(ref) {
  return git('ls-tree', '--name-only', ref, catalogFile)
    ? readGitJson(ref, catalogFile)
    : undefined;
}

function validateCatalogEdit(base, head) {
  const current = catalogAt(head);
  const previous = catalogAt(base);
  if (!current && !previous) return;
  const entries = validateCatalog(current, previous?.releaseTag ?? null);
  if (previous) {
    const old = validateCatalog(previous, previous.releaseTag);
    requireCondition(
      old.size === entries.size &&
        [...entries].every(([id, item]) => samePackageTarget(old.get(id), item)),
      'Change official plugin versions in a dated release commit.',
    );
  }
}

function validateRelease(pr, base, merged = pr.head.sha) {
  const title = titlePattern.exec(pr.title);
  const head = pr.head.sha;
  const changes = datedFiles(base, merged);
  if (!title && !changes.length) {
    validateCatalogEdit(base, merged);
    return undefined;
  }
  requireCondition(title, 'Use repo(releases): plugins-YYYY-MM-DD as the release PR title.');
  requireCondition(
    pr.base.ref === 'main' &&
      pr.head.repo?.full_name === repository &&
      pr.head.ref.startsWith('release/'),
    'Release PRs must target main from a release/ branch in this repository.',
  );
  const tag = title[1];
  const date = tag.slice('plugins-'.length);
  batchTag(date);
  const file = 'releases/' + date + '/manifest.json';
  requireCondition(
    changes.length === 1 && changes[0] === file,
    'Add only one new dated release manifest.',
  );
  requireCondition(
    !git('ls-tree', '--name-only', base, file),
    'That release date is already on main.',
  );
  requireCondition(
    git('rev-parse', '--verify', 'refs/tags/' + tag + '^{commit}') === head,
    'Push the date tag pointing to the release PR head.',
  );
  const finalChanges = git(
    'diff-tree',
    '--no-commit-id',
    '--name-status',
    '-r',
    head + '^',
    head,
  ).split('\n');
  requireCondition(
    finalChanges.length === 2 &&
      finalChanges.includes('M\t' + catalogFile) &&
      finalChanges.includes('A\t' + file),
    'The release commit must only update the official catalog and add the dated manifest.',
  );
  const catalog = readGitJson(merged, catalogFile);
  const batch = readGitJson(merged, file);
  const previous = catalogAt(base) ?? { ...catalog, releaseTag: null };
  validateBatch(batch, catalog, date, previous);
  return {
    date,
    tag,
    changed: batch.plugins.length,
    total: catalog.plugins.length,
  };
}

function publishedTags() {
  const pages = JSON.parse(
    execFileSync(
      'gh',
      ['api', '--paginate', '--slurp', 'repos/' + repository + '/releases?per_page=100'],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    ),
  );
  return pages
    .flat()
    .filter(
      (release) =>
        !release.draft &&
        !release.prerelease &&
        /^plugins-\d{4}-\d{2}-\d{2}$/.test(release.tag_name),
    )
    .map((release) => release.tag_name)
    .sort();
}

async function plan() {
  const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
  if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
    const pr = event.pull_request;
    requireCondition(
      hashPattern.test(pr.base.sha) && hashPattern.test(pr.head.sha),
      'Invalid PR commit.',
    );
    validateRelease(pr, git('merge-base', pr.base.sha, pr.head.sha));
    return;
  }
  const { before, after } = event;
  requireCondition(
    event.ref === 'refs/heads/main' &&
      after === process.env.GITHUB_SHA &&
      hashPattern.test(before) &&
      hashPattern.test(after),
    'Expected a push to main.',
  );
  if (!datedFiles(before, after).length) return;
  let pr;
  for (let attempt = 0; attempt < 5; attempt++) {
    const pulls = JSON.parse(
      execFileSync(
        'gh',
        ['api', 'repos/' + repository + '/commits/' + after + '/pulls?per_page=100'],
        { encoding: 'utf8' },
      ),
    );
    pr = pulls.find(
      (item) => item.base.ref === 'main' && item.merged_at && item.merge_commit_sha === after,
    );
    if (pr) break;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  requireCondition(
    pr && hashPattern.test(pr.head.sha),
    'The dated release must come from a merged release PR.',
  );
  const release = validateRelease(pr, before, after);
  requireCondition(
    git('rev-parse', pr.head.sha + '^{tree}') === git('rev-parse', after + '^{tree}'),
    'The merged source must match the tagged source.',
  );
  const previous = publishedTags().at(-1) ?? '';
  requireCondition(
    previous < release.tag,
    'The release date must be later than the last published batch.',
  );
  requireCondition(
    previous || release.changed === release.total,
    'Publish an initial full batch before reusing any packages.',
  );
  const reusable = release.changed < release.total ? previous : '';
  await appendFile(
    process.env.GITHUB_OUTPUT,
    'tag=' + release.tag + '\ndate=' + release.date + '\nprevious=' + reusable + '\n',
  );
}

async function draft(tag, directory, notes) {
  requireCondition(
    tag.startsWith('plugins-') && tag === batchTag(tag.slice('plugins-'.length)),
    'Invalid date tag.',
  );
  requireCondition(
    (publishedTags().at(-1) ?? '') < tag,
    'The latest published batch date has already reached this tag.',
  );
  const manifestBytes = await readFile(join(directory, 'manifest.json'));
  const signature = (await readFile(join(directory, 'manifest.json.sig'), 'utf8')).trim();
  requireCondition(
    verify(null, manifestBytes, officialPluginPublicKey, Buffer.from(signature, 'base64')),
    'The staged manifest signature is invalid.',
  );
  const metadata = JSON.parse(manifestBytes);
  const catalogBytes = await readFile(join(directory, catalogFile));
  const entries = validateCatalog(JSON.parse(catalogBytes), tag);
  requireCondition(
    catalogBytes.equals(await readFile(catalogFile)) &&
      metadata.schemaVersion === 2 &&
      metadata.beta === false &&
      metadata.version === tag &&
      Array.isArray(metadata.plugins) &&
      metadata.plugins.length === entries.size &&
      metadata.plugins.every(
        (item) =>
          JSON.stringify(entries.get(item.id)?.platforms) === JSON.stringify(item.platforms) &&
          [
            'id',
            'name',
            'nameEn',
            'version',
            'description',
            'minimumHostVersion',
            'systemVersion',
          ].every((field) => entries.get(item.id)?.[field] === item[field]),
      ) &&
      metadata.officialCatalogSha256 === sha256(catalogBytes),
    'The release manifest and catalog disagree.',
  );
  const expected = [
    'manifest.json',
    'manifest.json.sig',
    catalogFile,
    ...[...entries.values()].map(({ id, version }) => pluginFile(id, version)),
  ];
  const files = await readdir(directory);
  requireCondition(
    files.length === expected.length && files.every((file) => expected.includes(file)),
    'The draft must contain exactly the catalog, signed manifest, and all listed archives.',
  );
  for (const { id, version } of entries.values()) {
    const name = pluginFile(id, version);
    const bytes = await readFile(join(directory, name));
    const item = metadata.plugins.find((plugin) => plugin.id === id);
    requireCondition(
      item?.asset === name &&
        item.version === version &&
        item.size === bytes.length &&
        item.sha256 === sha256(bytes),
      'The staged plugin failed size or SHA-256 verification: ' + name,
    );
  }
  const paths = expected.map((name) => join(directory, name));
  const view = spawnSync(
    'gh',
    ['release', 'view', tag, '--json', 'isDraft', '--repo', repository],
    { encoding: 'utf8' },
  );
  const options = ['--title', tag, '--notes-file', notes];
  if (view.status === 0) {
    requireCondition(JSON.parse(view.stdout).isDraft, 'The release has already been published.');
    github('release', 'edit', tag, ...options);
    github('release', 'upload', tag, '--clobber', ...paths);
  } else {
    requireCondition(
      view.stderr?.toLowerCase().includes('release not found'),
      'Could not query the existing release.',
    );
    github('release', 'create', tag, '--verify-tag', '--draft', ...options, ...paths);
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === 'plan') await plan();
else if (command === 'draft') await draft(...args);
else throw new Error('Use plan or draft.');

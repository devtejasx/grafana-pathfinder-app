/** `--snippets-catalog` on the commands that write a package (#2255). */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { runAddBlock } from '../commands/add-block';
import { runAddChoice } from '../commands/add-choice';
import { runAddHint } from '../commands/add-hint';
import { runAddStep } from '../commands/add-step';
import { runCreate } from '../commands/create';
import { runEditBlock, type EditBlockInput } from '../commands/edit-block';
import { COMMAND_MANIFEST } from '../commands/manifest';
import { runMoveBlock } from '../commands/move-block';
import { runRemoveBlock } from '../commands/remove-block';
import { runRenameBlock } from '../commands/rename-block';
import { runRenameId } from '../commands/rename-id';
import { runSetManifest, type SetManifestInput } from '../commands/set-manifest';
import { runStampIds } from '../commands/stamp-ids';
import type { CommandOutcome } from '../utils/output';

let root: string;
let dir: string;
let catalog: string;

const blocks = [
  {
    type: 'conditional',
    id: 'branch',
    conditions: ['is-admin'],
    whenTrue: [{ type: 'snippet-ref', id: 'ref', snippetId: 'shared-intro' }],
    whenFalse: [],
  },
  { type: 'markdown', id: 'text', content: 'Hello' },
  { type: 'multistep', id: 'steps', content: 'Do it', steps: [{ action: 'highlight', reftarget: 'button' }] },
  { type: 'quiz', id: 'quiz', question: 'Which?', choices: [{ id: 'a', text: 'A', correct: true }] },
  { type: 'challenge', id: 'challenge', mode: 'standard', title: 'Try', brief: 'Try it', successCriteria: 'is-admin' },
  { type: 'markdown', content: 'No id yet' },
];

const contentPath = () => path.join(dir, 'content.json');
const readFiles = () => ['content.json', 'manifest.json'].map((file) => fs.readFileSync(path.join(dir, file), 'utf8'));
const writeCatalog = (...ids: string[]) =>
  fs.writeFileSync(
    catalog,
    JSON.stringify(Object.fromEntries(ids.map((id) => [id, { id, title: id, description: id }])))
  );

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-snippet-catalog-'));
  dir = path.join(root, 'pkg');
  catalog = path.join(root, 'index.json');
  expect(await runCreate({ dir, id: 'my-guide', title: 'My guide', type: 'guide' })).toMatchObject({ status: 'ok' });
  const content = JSON.parse(fs.readFileSync(contentPath(), 'utf8'));
  fs.writeFileSync(contentPath(), JSON.stringify({ ...content, blocks }, null, 2));
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const writes: Record<string, (snippetsCatalog?: string) => Promise<CommandOutcome>> = {
  'add-block': (snippetsCatalog) =>
    runAddBlock({ dir, type: 'markdown', fields: { content: 'More' }, snippetsCatalog }),
  'add-step': (snippetsCatalog) =>
    runAddStep({ dir, parent: 'steps', action: 'highlight', reftarget: 'a', snippetsCatalog }),
  'add-choice': (snippetsCatalog) => runAddChoice({ dir, parent: 'quiz', id: 'b', text: 'B', snippetsCatalog }),
  'add-hint': (snippetsCatalog) => runAddHint({ dir, parent: 'challenge', text: 'Look', snippetsCatalog }),
  'edit-block': (snippetsCatalog) =>
    runEditBlock({ dir, id: 'text', content: 'Changed', snippetsCatalog } as unknown as EditBlockInput),
  'move-block': (snippetsCatalog) => runMoveBlock({ dir, id: 'steps', position: 1, snippetsCatalog }),
  'remove-block': (snippetsCatalog) =>
    runRemoveBlock({ dir, id: 'text', cascade: false, orphanChildren: false, snippetsCatalog }),
  'rename-block': (snippetsCatalog) => runRenameBlock({ dir, id: 'text', newId: 'intro', snippetsCatalog }),
  'rename-id': (snippetsCatalog) => runRenameId({ dir, newId: 'other-guide', snippetsCatalog }),
  'set-manifest': (snippetsCatalog) =>
    runSetManifest({ dir, description: 'A guide', snippetsCatalog } as SetManifestInput),
  'stamp-ids': (snippetsCatalog) => runStampIds({ dir, check: false, snippetsCatalog }),
};

describe.each(Object.entries(writes))('%s', (_name, write) => {
  it('stops at an unknown nested snippet and writes nothing', async () => {
    writeCatalog('something-else');
    const before = readFiles();

    const outcome = await write(catalog);

    expect(outcome).toMatchObject({ status: 'error' });
    expect(JSON.stringify(outcome)).toContain('blocks[0].whenTrue[0].snippetId');
    expect(JSON.stringify(outcome)).toContain('shared-intro');
    expect(readFiles()).toEqual(before);
  });

  it('writes when the catalog has the snippet', async () => {
    writeCatalog('shared-intro');
    const before = readFiles();
    expect(await write(catalog)).toMatchObject({ status: 'ok' });
    expect(readFiles()).not.toEqual(before);
  });

  it('does not check snippets without a catalog', async () => {
    expect(await write()).toMatchObject({ status: 'ok' });
  });

  it('reports a catalog it cannot use and writes nothing', async () => {
    const before = readFiles();
    expect(await write(path.join(root, 'missing.json'))).toMatchObject({
      status: 'error',
      code: 'NOT_FOUND',
      message: expect.stringContaining('Cannot use snippets catalog'),
    });

    fs.writeFileSync(catalog, JSON.stringify({ broken: true }));
    expect(await write(catalog)).toMatchObject({ status: 'error', code: 'SCHEMA_VALIDATION' });
    expect(readFiles()).toEqual(before);
  });
});

it('create reports a catalog it cannot use and creates nothing', async () => {
  const target = path.join(root, 'new');
  const outcome = await runCreate({
    dir: target,
    id: 'new',
    title: 'New',
    type: 'guide',
    snippetsCatalog: path.join(root, 'missing.json'),
  });
  expect(outcome).toMatchObject({ status: 'error', code: 'NOT_FOUND' });
  expect(fs.existsSync(target)).toBe(false);
});

it('gives the exact path of the unknown snippet in the issue', async () => {
  writeCatalog();
  expect(await writes['set-manifest']!(catalog)).toMatchObject({
    data: { issues: [{ path: ['content.json', 'blocks', '0', 'whenTrue', '0', 'snippetId'] }] },
  });
});

it('accepts the flag on the command line', () => {
  writeCatalog();
  const result = spawnSync(
    process.execPath,
    [
      ...['-r', 'ts-node/register/transpile-only', path.resolve(__dirname, '../index.ts')],
      ...['add-block', 'markdown', dir, '--content', 'More', '--snippets-catalog', catalog],
    ],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf-8' }
  );
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).toContain('blocks[0].whenTrue[0].snippetId');
});

it('covers every command that offers the option, apart from validate', () => {
  const offering = COMMAND_MANIFEST.filter(({ spec, group }) => {
    const schema = spec?.schema ?? [...(group?.variants.values() ?? [])][0]?.schema;
    return schema !== undefined && 'snippetsCatalog' in ((schema as { shape?: object }).shape ?? {});
  }).map(({ name }) => name);
  expect(offering.filter((name) => name !== 'validate').sort()).toEqual([...Object.keys(writes), 'create'].sort());
});

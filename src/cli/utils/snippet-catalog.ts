/**
 * The `--snippets-catalog` option: the generated snippets `index.json` that
 * `snippet-ref` IDs are checked against. Without it nothing checks them.
 */

import { z } from 'zod';

import { SnippetCatalogSchema } from '../../types/json-snippet.schema';
import { readJsonFile } from '../../validation/package-io';
import { resolveCliPath } from './file-loader';
import { PackageIOError } from './package-io/errors';

/** `role: 'io'` keeps it off the MCP surface, where a caller must not name files on the server. */
export const snippetsCatalogParam = z
  .string()
  .optional()
  .describe('Validate snippet-ref IDs against this generated snippets catalog')
  .meta({ role: 'io' });

/** The IDs in the catalog, or `undefined` when no catalog was given. Throws `PackageIOError` when it can't be used. */
export function loadSnippetCatalogIds(catalogPath: string | undefined): ReadonlySet<string> | undefined {
  if (catalogPath === undefined) {
    return undefined;
  }
  const absolutePath = resolveCliPath(catalogPath);
  const read = readJsonFile(absolutePath, SnippetCatalogSchema);

  if (!read.ok) {
    const detail =
      read.code === 'schema_validation'
        ? read.issues?.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
        : read.message;

    throw new PackageIOError({
      code: read.code === 'not_found' ? 'NOT_FOUND' : 'SCHEMA_VALIDATION',
      message: `Cannot use snippets catalog "${absolutePath}": ${detail ?? 'unknown error'}`,
    });
  }

  return new Set(Object.keys(read.data));
}

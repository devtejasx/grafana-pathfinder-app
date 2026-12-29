/**
 * Backend guide scheme ratchet
 *
 * `backend-guide:` is part of stored tab URLs and progress keys, so one place
 * that spells it differently loses the reader's progress. This guard walks the
 * runtime files under src/ and flags every string, template or regular
 * expression literal that writes the scheme by hand. Comments may name it, and
 * tests keep the literal so that they check the real value.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

import { SRC_DIR, collectSourceFiles, isTestFile, toPosixPath } from './import-graph';

const HELPER = 'constants/backend-guide.ts';

/** `url-validator.ts` decides which schemes are allowed, so it doesn't depend on a shared helper. */
const ALLOWED_FILES: readonly string[] = [HELPER, 'security/url-validator.ts'];

/** The scheme literals in one module, as `<relPath> — <literal source text>`. */
function literalsIn(relPath: string, text: string): string[] {
  const source = ts.createSourceFile(relPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    const isText =
      ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);
    if (
      (isText && node.text.includes('backend-guide:')) ||
      (ts.isRegularExpressionLiteral(node) && node.text.includes('backend-guide'))
    ) {
      found.push(`${relPath} — ${node.getText(source)}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function filesWithLiterals(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const file of collectSourceFiles()) {
    const relPath = toPosixPath(path.relative(SRC_DIR, file));
    const literals = isTestFile(file) ? [] : literalsIn(relPath, fs.readFileSync(file, 'utf-8'));
    if (literals.length > 0) {
      found.set(relPath, literals);
    }
  }
  return found;
}

describe('backend guide scheme ratchet', () => {
  it(`writes the scheme only in src/${HELPER}`, () => {
    const found = filesWithLiterals();
    const violations = [...found].filter(([file]) => !ALLOWED_FILES.includes(file)).flatMap(([, literals]) => literals);

    // On failure: use BACKEND_GUIDE_SCHEME, isBackendGuideUrl, toBackendGuideUrl or backendGuideId instead.
    expect(violations).toEqual([]);
    expect(ALLOWED_FILES.filter((file) => !found.has(file))).toEqual([]);
  });

  it('recognizes string, template and regular expression literals, and ignores comments', () => {
    const sample = [
      "const a = url.startsWith('backend-guide:');",
      'const b = `backend-guide:${id}`;',
      "const c = key.replace(/^(bundled|backend-guide):/, '');",
      '// a comment naming backend-guide: is not code',
      "import { x } from './backend-guide';",
      "const tier = 'backend-guide';",
    ].join('\n');

    expect(literalsIn('sample.ts', sample)).toEqual([
      "sample.ts — 'backend-guide:'",
      'sample.ts — `backend-guide:${',
      'sample.ts — /^(bundled|backend-guide):/',
    ]);
  });
});

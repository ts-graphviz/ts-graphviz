/**
 * Test files load the modules they test with static imports, at the top of
 * the file, not inside a test (`await import(…)`, `vi.resetModules()`,
 * `vi.doMock()`).
 *
 * Mutation testing (stryker.config.mjs) runs with `coverageAnalysis:
 * 'perTest'` and `ignoreStatic`: a mutant in code that runs while a module
 * loads (a constant, a table, a default) is static and is left out, since
 * no test can be said to cover it. When a test loads a module for the
 * first time, that load runs inside the test, so Stryker counts the module's
 * static mutants (and those of everything it pulls in) as covered by that
 * one test and runs them against it alone. Few of them can fail there, so
 * they survive and lower the score of packages the test is not about.
 *
 * A file that needs a fresh module or a mock set up before the import is
 * listed below with the reason.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

/**
 * Files that load modules inside their tests: each with the reason. A file
 * listed here must still do so (or the entry goes).
 */
const allowed: Record<string, string> = {};

function testFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name) &&
        !entry.parentPath.includes('node_modules'),
    )
    .map((entry) => join(entry.parentPath, entry.name));
}

/** What in `source` loads a module while the tests run. */
function loadsInTests(fileName: string, source: string): string[] {
  // Parsed rather than matched, so comments, strings, the text of template
  // literals and import types (`import('./a.js').T`) are not loads, while a
  // call inside `${…}` is.
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    false,
    fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const reasons = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword) {
        reasons.add('import()');
      } else if (
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === 'vi' &&
        LOADING_VI_CALLS.has(callee.name.text)
      ) {
        reasons.add(`vi.${callee.name.text}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return [...reasons];
}

const LOADING_VI_CALLS = new Set([
  'resetModules',
  'doMock',
  'doUnmock',
  'importActual',
  'importMock',
]);

const files = ['packages', 'test', 'media'].flatMap((dir) =>
  testFiles(join(root, dir))
    .filter((file) => !file.endsWith('static-imports.test.ts'))
    .map((file) => ({
      path: relative(root, file).split('\\').join('/'),
      reasons: loadsInTests(file, readFileSync(file, 'utf8')),
    })),
);

describe('modules under test', () => {
  it('finds the test files', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('are imported statically by every test file', () => {
    const loading = files
      .filter((f) => f.reasons.length > 0 && !allowed[f.path])
      .map((f) => `${f.path} (${f.reasons.join(', ')})`);
    expect(loading).toStrictEqual([]);
  });

  it('lists as exceptions only files that load modules in their tests', () => {
    const stale = Object.keys(allowed).filter(
      (path) => !files.some((f) => f.path === path && f.reasons.length > 0),
    );
    expect(stale).toStrictEqual([]);
  });
});

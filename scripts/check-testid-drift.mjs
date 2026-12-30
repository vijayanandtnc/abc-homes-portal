import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const htmlPath = path.join(root, 'index.html');
const portalPath = path.join(root, 'tests/e2e/support/portal.js');

const html = fs.readFileSync(htmlPath, 'utf8');
const portal = fs.readFileSync(portalPath, 'utf8');

const expectedIds = [...new Set([...portal.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]))];
const htmlIds = new Set([...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]));

const missingInHtml = expectedIds.filter((id) => !htmlIds.has(id));

if (missingInHtml.length > 0) {
  console.error('TestID drift detected! Missing in index.html:', missingInHtml);
  process.exit(1);
}

console.log(`TestID drift check passed (${expectedIds.length} selectors verified).`);

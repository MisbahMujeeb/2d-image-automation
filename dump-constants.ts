/**
 * Read-only: exports PRINTABLE_AREA_IMAGES_BY_PRODUCT to .cache/by-product.json
 * so build-reference.py can regenerate the reference examples. Does not modify dp-backend.
 */
import * as fs from 'fs';
import * as path from 'path';

const constantsFile = path.join(
  __dirname,
  '..',
  'dp-backend',
  'src',
  'ai-image-generation',
  'constants',
  'printable-area-images.constants.ts',
);
// eslint-disable-next-line @typescript-eslint/no-var-requires
const mod = require(constantsFile);
const out = path.join(__dirname, '.cache', 'by-product.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(mod.PRINTABLE_AREA_IMAGES_BY_PRODUCT));
console.log(`Wrote ${Object.keys(mod.PRINTABLE_AREA_IMAGES_BY_PRODUCT).length} products → ${out}`);

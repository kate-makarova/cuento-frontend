// Creates src/locale_config.ts (per-installation, gitignored) from the default when it is missing.
// Runs before `npm start` and `npm run build`.
import { existsSync, copyFileSync } from 'fs';

const target = 'src/locale_config.ts';
const fallback = 'src/locale_config_default.ts';
if (!existsSync(target) && existsSync(fallback)) {
  copyFileSync(fallback, target);
  console.log(`[locale] ${target} copied from ${fallback}`);
}

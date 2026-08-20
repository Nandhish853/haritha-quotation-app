import { Brand } from '../types';

/**
 * Normalizes user-entered model numbers:
 * - Trims whitespace
 * - Strips accidental inner spaces/tabs/hyphens if appropriate
 * - Transforms to uppercase
 * Example: ' pnv 9b6g20i ' -> 'PNV9B6G20I'
 */
export function normalizeModelNumber(input: string): string {
  if (!input) return '';
  return input
    .trim()
    .replace(/[\s\t]+/g, '')
    .toUpperCase();
}

/**
 * Checks if the model number suggests Bosch or Siemens brand based on standard BSH naming
 */
export function inferBrandFromModel(model: string): Brand | null {
  const norm = normalizeModelNumber(model);
  if (!norm) return null;

  // Siemens prefixes: EP..., HB..., SN..., LC..., WG..., WM..., LF..., iQ...
  // Bosch prefixes: PNV..., DWK..., BEL..., SMS..., WPG..., SMI..., PIE..., WAT..., WT...
  if (/^(EP|SN|HB|LC|WG|WM|LF|LD|EX|ED|ER|ET|BI|CT|CI|KI|KU|GS|GI|WT47|WS|WN|EU)/i.test(norm)) {
    // Note: Some overlaps exist, but this serves as a good initial hint
    return 'SIEMENS';
  }
  if (/^(PNV|DWK|BEL|SMS|SMV|SMI|WPG|WAT|WAJ|WAK|WAB|PIE|PPI|PXY|PKN|PRA|HBA|HBG|HBF|BFL|CFL|DFS|DHU|DIB|KDN|KGN|KIL|KAN)/i.test(norm)) {
    return 'BOSCH';
  }
  return null;
}

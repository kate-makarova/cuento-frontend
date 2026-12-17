const UNITS = [
  $localize`:@@fileSize.unitB:B`,
  $localize`:@@fileSize.unitKB:KB`,
  $localize`:@@fileSize.unitMB:MB`,
  $localize`:@@fileSize.unitGB:GB`,
  $localize`:@@fileSize.unitTB:TB`,
];

// formatBytes shows a size in the largest unit that keeps it at 1 or more, with localized unit names.
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${UNITS[unit]}`;
}

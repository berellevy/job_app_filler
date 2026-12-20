export function dateCompare(
  date1: string[] | null | undefined,
  date2: string[] | null | undefined,
): boolean {
  if (!date1 || !date2 || date1.length !== date2.length) {
    return false;
  }
  for (let i = 0; i < date1.length; i++) {
    if (date1[i] !== date2[i]) {
      return false;
    }
  }
  return true;
}

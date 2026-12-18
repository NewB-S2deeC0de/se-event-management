/** Compare validated UTC timestamps without truncating fractional seconds. */
export function compareUtc(left: string, right: string): number {
  const parts = (value: string) => {
    const [whole, fraction = ""] = value.slice(0, -1).split(".");
    return { whole: whole.length === 16 ? whole + ":00" : whole, fraction };
  };
  const a = parts(left),
    b = parts(right);
  if (a.whole !== b.whole) return a.whole < b.whole ? -1 : 1;
  const length = Math.max(a.fraction.length, b.fraction.length);
  const x = a.fraction.padEnd(length, "0"),
    y = b.fraction.padEnd(length, "0");
  return x === y ? 0 : x < y ? -1 : 1;
}

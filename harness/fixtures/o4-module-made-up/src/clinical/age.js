// The made-up module's clinical logic: a pure function. It imports nothing.

/**
 * A person's age in whole years on a given day. `bornOn` is a date as `YYYY-MM-DD`; `on` is a
 * Date, read in the local time zone. Before the birthday in a year, that year is not yet counted.
 */
export function ageInYears(bornOn, on) {
  const [year, month, day] = bornOn.split('-').map(Number);
  const before = on.getMonth() + 1 < month || (on.getMonth() + 1 === month && on.getDate() < day);
  return on.getFullYear() - year - (before ? 1 : 0);
}

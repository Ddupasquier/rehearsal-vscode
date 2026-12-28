/** Counts with their unit in the right number: "0 tables", "1 table", "1,204 rows". */

/** The unit alone, for a count that is formatted or emphasized separately. */
export const countUnit = (
  count: number | null | undefined,
  singular: string,
  plural = `${singular}s`,
): string => (count === 1 ? singular : plural);

/** A grouped count and its unit. An unknown count keeps the plural: "— rows". */
export const countLabel = (
  count: number | null | undefined,
  singular: string,
  plural = `${singular}s`,
): string =>
  `${count === null || count === undefined ? "—" : count.toLocaleString("en-US")} ${countUnit(count, singular, plural)}`;

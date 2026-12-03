/**
 * Search → sort → paginate, in one pure function, for every data table in the app.
 *
 * Returning the clamped page (rather than trusting the caller's) is what stops a filter
 * from stranding the user on page 7 of a list that now has two pages. `compare` is injected
 * so each table decides how its rows sort.
 */
export function selectTableRows<T>(
  rows: T[],
  query: string,
  search: (row: T) => string,
  compare: (a: T, b: T) => number,
  descending: boolean,
  page: number,
  size: number,
) {
  const q = query.trim().toLowerCase();
  const filtered = rows
    .filter((row) => search(row).toLowerCase().includes(q))
    .sort((a, b) => compare(a, b) * (descending ? -1 : 1));
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(Math.max(page, 1), pages);
  return {
    rows: filtered.slice((current - 1) * size, current * size),
    total: filtered.length,
    pages,
    page: current,
  };
}

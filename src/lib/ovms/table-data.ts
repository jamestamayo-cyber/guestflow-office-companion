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
  const searchTerm = query.trim().toLowerCase();
  const filtered = rows
    .filter((row) => search(row).toLowerCase().includes(searchTerm))
    .sort((left, right) => compare(left, right) * (descending ? -1 : 1));
  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  const currentPage = Math.min(Math.max(page, 1), pageCount);
  return {
    rows: filtered.slice((currentPage - 1) * size, currentPage * size),
    total: filtered.length,
    pages: pageCount,
    page: currentPage,
  };
}

/** Rows per page on every paginated list. */
export const PAGE_SIZE = 15;

/** Reads ?page= safely: anything odd becomes page 1. */
export function pageFrom(value: string | string[] | undefined): number {
  const page = Number(typeof value === "string" ? value : 1);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Reads a single ?key= value from searchParams. */
export function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

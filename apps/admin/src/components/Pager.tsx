import { useState } from "react";
import { Button } from "@hairapp/ui";

/** Rows per page, the same on every dashboard list. */
export const PAGE_SIZE = 20;

/** Client-side paging. The page is clamped, so a list that shrinks (filter, refresh, delete) never shows an empty page. */
export function usePaged<T>(items: T[], size = PAGE_SIZE) {
  const [page, setPage] = useState(0);
  const [wanted, setWanted] = useState<((x: T) => boolean) | null>(null);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const found = wanted ? items.findIndex(wanted) : -1;
  if (found >= 0) { setPage(Math.floor(found / size)); setWanted(null); }
  const current = Math.min(page, pages - 1);
  /** Jump to the page holding an item, now or as soon as a reload brings it in. */
  const reveal = (match: (x: T) => boolean) => setWanted(() => match);
  return { rows: items.slice(current * size, (current + 1) * size), page: current, pages, total: items.length, size, setPage, reveal };
}

export function Pager({ page, pages, total, size, noun, setPage }: { page: number; pages: number; total: number; size: number; noun: string; setPage: (p: number) => void }) {
  if (total <= size) return null;
  return (
    <nav className="pager" aria-label="Pagination">
      <Button variant="secondary" auto disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
      <span className="muted" aria-live="polite">Page {page + 1} of {pages} · {total} {noun}</span>
      <Button variant="secondary" auto disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
    </nav>
  );
}

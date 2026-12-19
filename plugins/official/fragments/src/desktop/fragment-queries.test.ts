import { expect, it } from "vitest";
import { loadFeed, loadTags } from "./fragment-queries";

it("counts shared ancestors once and filters whole segments", async () => {
  const rows = [
    { id: "x", created_at: "3", tags: ["a/b", "a/c"] },
    { id: "y", created_at: "2", tags: ["abc"] },
    { id: "z", created_at: "1", tags: ["a"] },
  ];
  const select = async (
    _id: string,
    _table: string,
    query: Record<string, unknown>,
  ) =>
    rows.filter(
      (row) => !Array.isArray(query.ids) || query.ids.includes(row.id),
    );
  const tree = await loadTags(select);
  expect(tree.find((t) => t.path === "a")?.count).toBe(2);
  const page = await loadFeed(select, {
    tag: "a",
    trash: false,
    sort: "newest",
    limit: 1,
    cursor: null,
  });
  expect(page.items).toEqual([rows[0]]);
  expect(page.nextCursor).toEqual({ id: "x", createdAt: "3" });
});

import type { Row } from "../../../../../packages/official-plugin-tools/src/desktop/services/core";
import { fragmentPlugin, type FragmentTag } from "./fragment-model";

type Select = (
  plugin: string,
  table: string,
  options: Record<string, unknown>,
) => Promise<Row[]>;
type Cursor = { createdAt: string; id: string };
export interface FeedPage {
  items: Row[];
  nextCursor: Cursor | null;
}

function paths(row: Row): string[] {
  return Array.isArray(row.tags)
    ? row.tags.filter((v): v is string => typeof v === "string" && !!v)
    : [];
}

export async function loadTags(select: Select): Promise<FragmentTag[]> {
  const tags = new Map<string, FragmentTag>();
  let after: { id: string } | undefined;
  for (;;) {
    const rows = await select(fragmentPlugin, "items", {
      fields: ["id", "tags"],
      orderBy: "id",
      after,
      limit: 500,
    });
    for (const row of rows) {
      const seen = new Set<string>();
      for (const value of paths(row)) {
        let parentId: string | null = null;
        for (const name of value.split("/")) {
          const path: string = parentId ? parentId + "/" + name : name;
          if (!seen.has(path)) {
            const node = tags.get(path) ?? {
              id: path,
              path,
              parentId,
              name,
              count: 0,
            };
            node.count++;
            tags.set(path, node);
            seen.add(path);
          }
          parentId = path;
        }
      }
    }
    if (rows.length < 500) break;
    after = { id: rows[rows.length - 1].id };
  }
  return [...tags.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export async function loadFeed(
  select: Select,
  options: {
    tag: string | null;
    trash: boolean;
    sort: unknown;
    limit: number;
    cursor: Cursor | null;
  },
): Promise<FeedPage> {
  const { tag, trash, sort, limit, cursor } = options;
  const order = {
    orderBy: "created_at",
    descending: trash || sort !== "oldest",
    deletedOnly: trash,
  };
  let after = cursor ? { id: cursor.id, value: cursor.createdAt } : undefined;
  const matches: Row[] = [];
  while (matches.length <= limit) {
    const size = tag ? 500 : limit + 1;
    const rows = await select(fragmentPlugin, "items", {
      ...order,
      after,
      limit: size,
      ...(tag ? { fields: ["id", "tags", "created_at"] } : {}),
    });
    for (const row of rows) {
      if (
        !tag ||
        paths(row).some((path) => path === tag || path.startsWith(tag + "/"))
      ) {
        matches.push(row);
      }
    }
    if (rows.length < size || !tag) break;
    const last = rows[rows.length - 1];
    after = { id: last.id, value: String(last.created_at) };
  }
  const page = matches.slice(0, limit);
  const last = page[page.length - 1];
  const items =
    tag && page.length
      ? await select(fragmentPlugin, "items", {
          ...order,
          ids: page.map((row) => row.id),
          limit,
        })
      : page;
  return {
    items,
    nextCursor:
      matches.length > limit && last
        ? { id: last.id, createdAt: String(last.created_at) }
        : null,
  };
}

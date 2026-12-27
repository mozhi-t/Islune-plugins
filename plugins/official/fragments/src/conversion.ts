import type { DatabaseStep, Json, PluginContext } from '@islune/plugin-sdk';

export type Conversion = {
  id: string;
  target: 'note' | 'task' | 'whiteboard';
  targetId?: string;
  provider?: string;
};

type Fragment = {
  version: number;
  title: string;
  content: string;
  tags: Json;
  converted_to: Record<string, Json>;
};

const targets = {
  note: 'documents',
  task: 'tasks',
  whiteboard: 'boards',
} as const;

function newId() {
  return 'fragment-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

function boardText(content: string) {
  const text = content || '新想法';
  return {
    id: newId(),
    type: 'text',
    x: 120,
    y: 120,
    width: 400,
    height: text.split(/\r?\n/).length * 30,
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
    text,
    fontSize: 20,
    fontFamily: 1,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    originalText: text,
    autoResize: true,
    lineHeight: 1.25,
  };
}

export function convertFragment(
  { database, resources }: Pick<PluginContext, 'database' | 'resources'>,
  { id, target, targetId, provider: requested }: Conversion,
): Json {
  if (typeof id !== 'string' || !id || !Object.prototype.hasOwnProperty.call(targets, target))
    throw new Error('请指定碎片笔记和转换目标');
  if (
    targetId !== undefined &&
    (target !== 'whiteboard' || typeof targetId !== 'string' || !targetId)
  )
    throw new Error('只能向指定的白板追加内容');
  const [item] = database.select<Fragment>({
    table: 'items',
    where: { id },
    limit: 1,
    fields: ['version', 'title', 'content', 'tags', 'converted_to'],
  });
  if (!item) throw new Error('碎片笔记不存在或已删除');
  const existing = item.converted_to?.[target];
  if (existing) return { reference: existing, alreadyConverted: true };

  const resource = targets[target];
  const candidates = resources
    .discover({ type: resource, actions: [targetId ? 'append' : 'create'] })
    .filter((item) => !requested || item.pluginId === requested);
  if (!candidates.length) throw new Error('没有可写入的资源提供者，请检查插件和权限');
  if (candidates.length > 1) throw new Error('有多个可用的资源提供者，请指定目标插件');
  const provider = candidates[0].pluginId;
  const resourceId = targetId ?? newId();
  const reference = { pluginId: provider, resourceType: resource, resourceId };
  const destination = { provider, resource, linkFrom: { resource: 'items', id } };
  const lines = item.content.split(/\r?\n/);
  const title = item.title.trim() || Array.from(lines[0]).slice(0, 80).join('') || '未命名想法';
  let write: DatabaseStep;
  if (targetId) {
    write = {
      operation: 'appendResource',
      ...destination,
      id: targetId,
      field: 'elements',
      value: boardText(item.content),
    };
  } else {
    const values: Record<string, Json> = { id: resourceId, title };
    if (target === 'note') {
      values.tags = item.tags;
      values.plain_text = item.content;
      values.content = {
        type: 'doc',
        content: lines.map((text): Json =>
          text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' },
        ),
      };
    } else if (target === 'task') {
      values.tags = item.tags;
      values.description = item.content;
    } else {
      values.elements = [boardText(item.content)];
    }
    write = { operation: 'createResource', ...destination, values };
  }
  database.transaction([
    { operation: 'check', table: 'items', id, expectedVersion: item.version },
    write,
    {
      operation: 'update',
      table: 'items',
      id,
      expectedVersion: item.version,
      values: { status: 'converted', converted_to: { ...item.converted_to, [target]: reference } },
    },
  ]);
  return { reference, alreadyConverted: false };
}

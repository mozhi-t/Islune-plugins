import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseBody, releaseTitle } from './release.mjs';

test('release title starts with the date and the body starts with the first plugin', () => {
  assert.equal(releaseTitle('2026-12-30'), '2026-12-30 · Islune 官方插件更新');
  assert.equal(releaseBody([{name:'笔记',version:'1.0.0',changes:{added:['首个独立发布版本'],fixed:[],other:[]}}]),
    '## 笔记 v1.0.0\n\n### 新增\n- 首个独立发布版本\n\n### 修复\n- 无\n\n### 其他\n- 无\n');
});

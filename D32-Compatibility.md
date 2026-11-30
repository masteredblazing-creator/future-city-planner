# Prototype D3.2 存档与验收报告

## 迁移方式

正式首关、正式自由规划和 D3 继续使用原来的存档键与 v3 格式。D3.2 自由规划通过 `future-city:d32:river-district-studio` 写入 v4。首关副本使用独立场景 ID 和独立迁移键。页面开局读取 D3.2 自身的存档，正式存档无需迁移即可继续使用。

| 输入 | 结果 |
| --- | --- |
| 首关或自由规划 v1／v2 | 沿用旧版历史解码规则，保留位置、朝向、预算，使用旧规格恢复实例。按 v4 输出至新文件。 |
| 首关或自由规划 v3 | 原坐标、入口、占地、人口和预算保持。旧学校、商业和公园记为 `classic`。 |
| 有效 v4 | 同时恢复 `classic` 与 `expanded` 单体，重建完整占用索引和道路图。 |
| 冲突、越界或错误场景 | 拒绝恢复并返回原因。发生建筑或道路冲突时，报错包含编号或坐标。独立试验页面在错误档存在时只使用内存进度。 |

迁移工具接收独立 JSON 副本，校验并重新解码 v4 后，以独占创建方式写入新文件。两种场景分别验证。

```powershell
node scripts/migrate-d32.mjs free copy-of-free-save.json migrated-free-v4.json
node scripts/migrate-d32.mjs challenge copy-of-level-save.json migrated-level-v4.json
```

开发前归档 `backups/Future-City-pre-D32-20261130-001434.zip` 含 149 个项目文件，逐项 SHA-256 校验一致。项目档案未包含浏览器正式存档，正式存档仍在使用者的原浏览器。

## 验收记录

- 单元和集成测试 35 项通过。包含占地、旋转和入口、越界、道路／桥梁／建筑碰撞、拆除退款、撤销重做、土地利用及六组旧版本与场景组合的回归。
- D3.2 浏览器建造测试使用独立 40×40 地图和本地存档。覆盖红色冲突、黄色未接路、绿色可建、学校 16 格预览、商业 4 格、公园 9 格、多层住宅 4 格、选中边角、联排 2×1 旋成 1×2、架桥、铺路、拆除及撤销重做。
- Chromium 刷新后恢复第 1 天、736 点、216／384 人，三把原进度键的哨兵值保持。正式 Chromium 回归从 20×20 首关开局跑至通关，再验证 40×40 自由规划、桥梁和分析。D2 与 D3 独立页面另有回归。
- TypeScript、生产构建与图集透明度检查通过。Vite 单页体积仍超过默认告警阈值。
- 截图位于 `test-results/d32`，包括多格预览、旋转、住宅与公园、商业街、滨水、土地统计及 100 格对照。

## 修改文件

| 范围 | 文件 |
| --- | --- |
| 建筑、占地、施工与模拟 | `src/content/buildings.ts`、`src/domain/buildings/geometry.ts`、`src/domain/city.ts`、`src/domain/construction.ts`、`src/domain/mobility.ts`、`src/domain/land-use.ts` |
| 存档与会话 | `src/persistence/save.ts`、`src/application/session.ts`、`scripts/migrate-d32.mjs` |
| 美术与渲染 | `src/visual-d32/sites.webp`、`scripts/render-d32-sites.py`、`scripts/render-city-models.py`、`src/rendering/isometric/assets.ts`、`src/rendering/isometric/production.ts`、`src/rendering/phaser/PlanningScene.ts`、`src/visual-d2/district.ts` |
| 工作台及构建 | `src/ui/LandUsePanel.tsx`、`src/ui/Workbench.tsx`、`src/styles.css`、`src/spatial-d32.tsx`、`spatial-d32.html`、`scripts/vite-d32.config.mjs`、`scripts/standalone.mjs`、`package.json` |
| 测试与说明 | `tests/unit/spatial-footprint.test.ts`、`tests/integration/spatial-save.test.ts`、`tests/e2e/spatial-d32.mjs`、`README.md`、`D32-Compatibility.md` |

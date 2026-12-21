# 童趣小镇

面向约 6 岁儿童的 3D 小镇学习游戏，含英文、汉字、日语三科。线上版：https://tongqu-xiaozhen.pages.dev

## 源码结构

- `index.html` 首页
- `english.html` 英文版
- `hanzi.html` 汉字版
- `japanese.html` 日语版
- `server/worker.js` 多人联网后端（Cloudflare Worker）
- `tongqu377-fix.js` / `tongqu377-market.js` / `tongqu377-npc.js` 3.7.7 修复、大型超市与菜市场、NPC 彩色装扮
- `tongqu378-map-move.js` 3.7.8 轻量分页地图（点地点瞬间到达）与点地面连续走
- `char-*-model.js` / `meshy-boy-model.js` 人物模型（混元小男孩为 3.7.7 自然步态版）
- `assets-parts/` 大模型资产包 5 个分卷（见 `ASSETS.md`）

## 资产说明

3D 模型等大资产（GLB、人物模型 JS、建筑/室内/物品资产，共 1471 个文件）已打包为
`tongqu-xiaozhen-assets-3.7.6.zip`（95MB），分 5 卷存放在本仓库 `assets-parts/` 目录
（part-00 至 part-04）。克隆仓库后按 [ASSETS.md](ASSETS.md) 合并分卷、校验 SHA256，
再解压到仓库根目录（与 `index.html` 同级），即可完整运行/部署。

## 部署

站点部署在 Cloudflare Pages 项目 `tongqu-xiaozhen`；联网后端为 Cloudflare Worker `party-games`。

版本：3.7.8（大型超市和菜市场、地图轻量分页点地点瞬间到达、点地面连续走到那、NPC 彩色不同职业装扮、混元小男孩走路更自然）

大资产 `assets/` 与 3.7.6 逐文件比对无变更，沿用仓库已有 5 个分卷，不重复上传。

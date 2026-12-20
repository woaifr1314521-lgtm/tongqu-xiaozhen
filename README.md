# 童趣小镇

面向约 6 岁儿童的 3D 小镇学习游戏，含英文、汉字、日语三科。线上版：https://tongqu-xiaozhen.pages.dev

## 源码结构

- `index.html` 首页
- `english.html` 英文版
- `hanzi.html` 汉字版
- `japanese.html` 日语版
- `server/worker.js` 多人联网后端（Cloudflare Worker）

## 资产说明

3D 模型等大资产（GLB、人物模型 JS、建筑/室内/物品资产）体积过大，未包含在本仓库，部署时随站点包一同发布到 Cloudflare Pages。仅克隆本仓库无法完整运行游戏，需配合资产包。

## 部署

站点部署在 Cloudflare Pages 项目 `tongqu-xiaozhen`；联网后端为 Cloudflare Worker `party-games`。

版本：3.7.6

# 童趣小镇 3.7.8 升级审计报告（dev/3.7.8-upgrade-audit）

日期：2026-12-21。不制作/不修改任何3D人物、模型和动作；main 未修改，原版文件未删除未覆盖，可回退。

## 资源完整性（已实测）
- assets-parts 五卷 SHA256 全部与 ASSETS.md 一致；合并整包 SHA256 `e57c1d667366bfcf4464149937ecb430b8df014ad807b80749d7312176403784` 一致。
- zip 完整性 testzip 通过；共 1482 条目，解压出 assets/ 1471 个文件（1462 GLB、8 MP3、1 JSON，解压后约303MB）+ meshy-model.js。
- GLB 头检查：1462 个全部为合法 glTF，无坏文件；819 个使用 KHR_draco_mesh_compression。
- 目录分布：buildings 225、items 814、interiors 224、environment 171、flora/flora35 各12、music 8、extra 4、residential 1。

## 引用与缺失
- 场景数据中 129 个建筑 id 全部有对应 buildings/*.glb，无缺失。
- 静态引用缺失 2 处目录：`assets/draco/gltf/`（Draco 解码器路径，包内不存在）、`assets/vivid37/`（placeAsset 引用，包内不存在；该函数仅定义未被调用，暂不影响运行）。
  - 注意：819 个 Draco 模型若走 DRACOLoader 且解码器缺失会加载失败；本次运行中建筑 GLB 正常请求（见下），说明主加载路径未因此中断，但升级时应补齐解码器或确认走自研解析。
- 最大资产：residential 别墅区 3.35MB、flora35 樱花树 1.44MB/大树 1.31MB，平板需分区域加载。
- tongqu377-fix/market/npc、tongqu378-map-move 四个 JS 语法检查全部通过。

## 实际运行测试（本地服务器+无头Chrome，软件渲染）
- index.html：正常，标题“童趣小镇 3.7.8”，英文189场景/汉字189关/日语200关三卡齐全，无控制台错误。
- english.html：能进入，10 个 canvas，UI 齐全（闯关/场景大全189关/奖品/小伙伴/地图/语速/朗读），请求 24 个 GLB+1 MP3，无 404、无页面 JS 错误。
  - 真实问题：domcontentloaded 超时（>60s，软件渲染环境慢，平板真机需复测）；页面提示“3D 小朋友加载有点慢”；Three.js 版本警告（three.js 弃用、outputEncoding/encoding 已移除）；截图超时。
  - 未测：汉字/日语入口全程、真机平板帧率、移动操作手感。

## 下一步（不做人物）
补 Draco 解码器、首屏分区域加载减负、平板横屏大按钮/摇杆复测、三科入口逐个跑通，再谈场景升级。

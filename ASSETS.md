# 童趣小镇大模型资产包（3.7.6）

资产包 `tongqu-xiaozhen-assets-3.7.6.zip`（95MB，含 `assets/` 1471 个文件 + `meshy-model.js`，
建筑/室内/物品/环境/植被/音乐等全部 3D 资产）已分 5 卷存放在本仓库 `assets-parts/` 目录：

- `tongqu-xiaozhen-assets-3.7.6.zip.part-00`（20MiB）
- `tongqu-xiaozhen-assets-3.7.6.zip.part-01`（20MiB）
- `tongqu-xiaozhen-assets-3.7.6.zip.part-02`（20MiB）
- `tongqu-xiaozhen-assets-3.7.6.zip.part-03`（20MiB）
- `tongqu-xiaozhen-assets-3.7.6.zip.part-04`（约 14.5MiB）

## 合并

克隆本仓库后，在仓库根目录执行：

```bash
cat assets-parts/tongqu-xiaozhen-assets-3.7.6.zip.part-* > tongqu-xiaozhen-assets-3.7.6.zip
```

Windows（在 `assets-parts` 目录内执行）：

```bat
copy /b tongqu-xiaozhen-assets-3.7.6.zip.part-00+tongqu-xiaozhen-assets-3.7.6.zip.part-01+tongqu-xiaozhen-assets-3.7.6.zip.part-02+tongqu-xiaozhen-assets-3.7.6.zip.part-03+tongqu-xiaozhen-assets-3.7.6.zip.part-04 ..\tongqu-xiaozhen-assets-3.7.6.zip
```

## 校验与使用

SHA256（整包）：`e57c1d667366bfcf4464149937ecb430b8df014ad807b80749d7312176403784`

各分卷 SHA256：

- part-00：`3e988a5fa7ead5dc71003c33d30e364cc372130e02002bc141b7c01fe47c546b`
- part-01：`47bc66d6024a01b738fdeab1a74b70ff1a7d4e124f529e567e56297a3f610733`
- part-02：`7c083a166fd0d05479ab761046d78e0f811074ca285cd8dfed15ab87cb569af9`
- part-03：`8bd3c6b8a0f6ea037202a20e19738e698adefd08465bb66668e82b34b9c9f320`
- part-04：`3318564c0be64ef03c4cf5c1e27a469da4b2bbb565bfad16c3e530e28628aa6f`

合并后把整包解压到仓库根目录（与 `index.html` 同级），即可完整运行/部署。

注：3.7.8 的 `assets/` 与本资产包逐文件比对无变更，沿用以上 5 个分卷；人物模型 `char-*-model.js`、`meshy-boy-model.js` 直接存放在仓库根目录。

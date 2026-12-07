# 官方插件打包与发布

## 打包

发布前提升本批插件版本，把要打包的插件和主程序兼容范围写入一份单独的 JSON 文件。文件可保存在任意本地位置，打包命令读取传入的文件路径。可以填写 `added`、`fixed`、`other` 数组，供应用内的插件更新界面显示。

```json
{
  "plugins": {
    "notes": {
      "hostVersionRange": ">=0.1.0, <1.0.0"
    }
  }
}
```

设置 `ISLUNE_PLUGIN_SIGNING_KEY_FILE` 指向宿主认可的 Ed25519 私钥文件，传入实际的批次日期和 JSON 文件路径。

```powershell
pnpm release prepare YYYY-MM-DD path/to/package-input.json
```

打包产物保存在 `dist/release-YYYY-MM-DD/`，包括插件包、`manifest.json` 和 `manifest.json.sig`。也可以从 `main` 手动运行 GitHub Actions 的签名打包工作流，输入日期和同一份 JSON，再下载构建产物。

## 发布与归档

维护者根据上一版以来的 Git 提交和 PR 撰写发布说明，手动创建 GitHub Release。使用签名清单中的 `releaseTag` 作为标签，上传清单列出的插件包、清单及签名，也可以按需上传截图等页面附件。

`releases/` 是发布页面的归档。每次发布可以创建一个目录，存放标题、正文、截图和实际上传的附件副本。文件命名按每次发布的需要决定。

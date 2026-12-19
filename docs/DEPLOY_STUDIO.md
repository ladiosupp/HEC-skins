# `studio.hec.fan` 手动更新与部署说明

`https://studio.hec.fan` 托管于 Cloudflare Pages 项目 `hec-skin-studio`（Direct Upload 模式）。日常社区提交皮肤 PR（仅改 `skins/<id>/`）不会影响工作台；仅当 `HyperExController` 主程序更新了 UI 壳（`index.html` / `skin.js` / 内置皮肤）或工作台脚本（`mock-driver.js` / `studio-bar.js`）时，才需要按本文手动更新一次。

---

## 1. 从 `HyperExController` 重新提取 `studio/`

```powershell
# 1) 重新提取 UI 壳并剥离全部 12 个业务 JS
node d:/vscode/HyperExController/tools/skin-studio/build-skin-studio.mjs

# 2) 同步覆盖到 HEC-skins/studio/
Remove-Item -Recurse -Force d:/vscode/HEC-skins/studio
Copy-Item -Recurse -Force d:/vscode/HyperExController/tools/skin-studio/dist d:/vscode/HEC-skins/studio

# 3) 提交并推送到 ladiosupp/HEC-skins main（不触发 skins 发版工作流）
git -C d:/vscode/HEC-skins add studio/
git -C d:/vscode/HEC-skins commit -m "chore(studio): sync studio bundle from HyperExController"
git -C d:/vscode/HEC-skins push origin main
```

---

## 2. 发布到 `https://studio.hec.fan`（两种方式任选其一）

### 方式 A：交给 AI 助手一键更新（推荐）
直接告诉助手「**更新 studio.hec.fan**」或「**同步最新 HEC UI 到 studio.hec.fan**」，助手会自动触发工作区 skill `hec-studio-deploy`，通过 Cloudflare MCP 完成：
1. 重新提取并审计 `studio/`（确认 0 业务 JS 泄漏）
2. 推送 `HEC-skins` `main`
3. 申请短期 `upload-token` → 上传静态资源 → 创建 `hec-skin-studio` 生产 Deployment
4. 实测 `https://studio.hec.fan/` 与 `studio-bar.js` 返回 `HTTP 200`

### 方式 B：Cloudflare 网页端直接拖放上传
1. 打开 Cloudflare Dashboard → **Workers & Pages** → 点击 **`hec-skin-studio`**。
2. 点击 **Create new deployment** → 直接将本地 `d:/vscode/HEC-skins/studio/` 整个文件夹拖入上传区域。
3. 点击 **Save and Deploy**，约数秒后 `https://studio.hec.fan` 即生效。

---

## 3. 线上验证

```powershell
curl.exe -sSI https://studio.hec.fan/ | Select-Object -First 8
curl.exe -sSI https://studio.hec.fan/studio-bar.js | Select-Object -First 8
```

确认均返回 `HTTP/1.1 200 OK` 即可。

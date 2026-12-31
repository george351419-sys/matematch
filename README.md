# 合笺 · MateMatch

两个人的八字与紫微婚配报告网页。支持公历、农历、闰月、出生时间、时区和夏令时处理；在本地排双盘，再用 DeepSeek 整理双人关系手札。

- 测试站点：https://george351419-sys.github.io/matematch/
- 前端：GitHub Pages，从 `gh-pages` 分支发布静态构建；`main` 保存源码。
- AI 后端：`https://soulmatefor-html-tawny.vercel.app/api/match-v4`，复用 soulmate 已有 Vercel 生产密钥与 `deepseek-flash` 配置。

## 功能

- 双人出生资料独立校验；支持同性组合，不假设谁必须承担特定关系角色。
- 七个报告维度：缘分与吸引、性格与相处、情绪与沟通、生活与金钱、长期婚姻适配、关系发展节奏、彼此助力。
- 双方四柱、藏干、命宫及夫妻宫主星，可展开紫微十二宫与四化。
- 明确区分本地基础报告、示例和 DeepSeek 解读；AI 失败、超时或取消时保留基础报告。
- 下载 Markdown 报告、浏览器打印 / PDF、资料清除、响应式手机布局。
- 显示传统命理参考总分、七维表格、双方感受、三条建议与总结；不是婚姻成功率或人格测量。每项融合八字与紫微，并展示分项依据；手机端评分与双方感受表改为纵向卡片。
- 可添加到手机或电脑桌面作为 PWA：图标“合”字印、独立窗口、离线可排盘。

## 添加到桌面（PWA）

站点已补齐 Web App Manifest、Service Worker 与全套图标，支持在手机主屏幕或电脑桌面独立运行。

- 入口文件：`public/manifest.webmanifest`、`public/sw.js`（构建时由 `scripts/build-pwa.mjs` 注入版本号与预缓存清单）、`src/pwa.tsx` + `src/pwa.css`（安装引导、新版本提示、离线状态条）。
- 图标：`public/icons/` 下的 192/512、maskable 192/512、`apple-touch-icon.png`(180)、`favicon-32.png`。图形沿用“合”字印（深酒红底、细印章圈、衬线“合”），与站内 `mark.svg` 的两枚交叠卵形同源。改图后执行 `npm run icons`（`scripts/generate-icons.py`，需 Pillow 与 Noto Serif CJK）重新出图。
- 缓存策略：预缓存应用外壳（HTML、打包后的 JS/CSS、图标、manifest），字体走 stale-while-revalidate；**所有 POST（AI 解读）与跨域接口请求都直连，不写入任何缓存**，出生资料不会留在磁盘。
- 更新方式：每次构建的内容哈希生成新缓存版本，旧缓存于 activate 时清理；页面检测到 waiting 的 Worker 时弹出“合笺有新版本”，点“重新载入”后调用 `SKIP_WAITING` 并刷新。
- 安装引导：Chromium 系走 `beforeinstallprompt` 的系统安装；iOS Safari 走“分享 → 添加到主屏幕”图文指引；右下角胶囊按钮可随时唤起，`display-mode: standalone` 下自动隐藏。
- 验收：`npm run build && npx vite preview --port 4173`，另开终端跑 `node scripts/check-pwa.mjs`（无头 Chromium 经 CDP 检查 manifest、SW 注册、缓存清单、离线首屏、控制台错误并截图）。更换图标或 manifest 后需重新发布，旧版桌面图标才会刷新。

## 开发

Node.js 24。

```sh
npm ci
npm run dev
npm test
npm run build
npm run deploy
```

`npm run deploy` 会构建并正常提交静态内容到 `gh-pages`，不强制覆盖分支历史。GitHub Pages 设置为该分支的根目录。需要已登录的 GitHub CLI。可选的 Actions 模板保存在 `docs/github-pages-workflow.example.yml`；当前凭据没有 workflow 权限，因此未启用自动工作流。

开发入口是 `/matematch/`。`src/service.json` 只保存公开 API 地址，可用 `VITE_MATCH_API_URL` 覆盖，不能在 VITE 环境变量里填写密钥。

## 排盘口径与来源

与 soulmate 相同：`lunar-javascript 1.7.3` 八字历法，`iztro 2.5.8` 紫微核心。紫微适配源自 [ziwei-doushu](https://github.com/george351419-sys/ziwei-doushu)，版本 `79b21babb30a65cdac3ce267f39276ce63debf4b`，适配代码及 MIT 许可见 `src/lib/ziwei/`。时间归一化和传统主星词库参考用户的 soulmate 项目。

- 所选时区的当地标准时间，依据时区历史记录回拨夏令时；拒绝重复或不存在的钟点。
- 晚子时当天：八字 sect=2、紫微 dayDivide=current，23 点索引为 12。
- 紫微 fixLeap=true；不做经度或均时差校正，不把出生地点字符串自动换成时区。
- 八字核对日干十神、正配偶星位置、原局六冲六害、日支六合六冲、显干食伤至财的五行路径。没有把路径认定为格局，不判旺衰、喜用神、合化或完整流年。大运使用 lunar-javascript 起运 sect=1，按起运日期每十年递推；不会在交运年元旦提前切换。参考日取亚洲上海日历日期，边界当日视为新运，日期为近似参考；起运 sect=1 与日柱晚子时 sect=2 是两个独立参数。
- 不将夫妻宫的传统伴侣期待等同于现实中另一人的性格。两套命理体系并不是预测准确率的独立验证。

## 服务端与部署

GitHub Pages 无法保管 API 密钥。当前生产婚配接口被添加到 soulmate 的原 Vercel 项目，使用原项目不可导出的 `DEEPSEEK_API_KEY`，原 `/api/interpret` 和 `/api/portrait` 保留。

本仓库保存 v4 接口完整源代码：`api/match.mjs`、`backend/service.mjs`、`backend/scoring.mjs`。在 soulmate 后端中分别部署为 `api/match-v4.mjs`、`backend/match-service-v4.mjs`、`backend/match-scoring-v4.mjs`，对应 import 已调整。旧 `/api/match` 保留给缓存中的旧版网页，旧解读与画像接口不变。更新时同步上述三个文件并部署后端。**GitHub Pages 的更新只部署前端，不会自动更新服务端。**

也可独立部署本仓库至 Vercel，私密设置：

```text
DEEPSEEK_API_KEY=<仅在服务端填写>
DEEPSEEK_MODEL=deepseek-flash
ALLOWED_ORIGINS=https://george351419-sys.github.io
```

随后把新后端的完整 `/api/match` 地址写入 `src/service.json` 并发布 Pages。Vercel 自带页面要调用该 API，需把其准确 Origin 加入 `ALLOWED_ORIGINS`。

接口有来源检查、12 KB 请求上限、严格结构校验、45 秒上游超时、每实例每 IP 每分钟 3 次和每实例每分钟 30 次的限制。多实例不共享计数；CORS 不是认证，也不是全局费用上限。面向大量用户前可在已有 Vercel 防火墙与 DeepSeek 账号配置预算限制。

## 隐私

称呼、原始日期、出生地点只在当前页面内存中使用；不创建生辰数据库，不使用 localStorage。启用 AI 并同意后，只发送双方四柱、排盘性别、命宫/夫妻宫主星、大运和计算摘要。应用不主动记录请求正文，Vercel 与模型服务可能保留访问元数据。用户导出的报告由用户自行保存。

## 验证

`npm test` 覆盖与 soulmate 对齐的男女样例、公农历等价、闰月、夏令时、晚子时、非法日期、同性组合、去身份化请求、双人差异、模型响应校验与接口错误。生产 AI 连通性另以样例数据调用验证，不在测试中存放密钥。


## 参考评分规则 v2（接口 v3）

七维权重依次15%、15%、15%、15%、15%、10%、15%，合计100%。每项八字60%＋紫微40%，缺一个体系时用可用体系；两者都缺才剔除该维度并归一权重。AI只生成文字，不计算分数。站内编辑标尺未经实证验证，不是婚姻成功率、人格测量或财富增幅。

八字保留原样例规则。紫微按命宫→对方夫妻、命宫互比、命宫→对方福德、财帛互比、夫妻互比、迁移→对方福德、官禄→对方财帛分别对应七维，双向平均。主星划为规划（紫微天府武曲天相）、行动（太阳七杀破军廉贞）、交流（天机巨门贪狼）、照顾（太阴天同天梁）；每方向68＋共同类别数×6。这是公开的编辑取象约定，不是完整紫微合盘；未计四化或紫微大运流年。空宫注明借对宫、不扣分，星曜缺失不填零分。

彼此助力分别核对甲方对乙方、乙方对甲方的显干生扶及官禄/财帛协作；未定喜用神，不把生扶等同有益运势，不宣称旺财改运。正文要求把资源、行动、情绪支持落到真实协作。

原样例八字六分为85、73、68、75、80、74，旧版总分75.6取整76。新标尺在2026-10-12参考日的七维合成为79.4、71、69.2、72.2、75.2、72.8、72.8，总分73.3取整73。新旧评分不能直接比较，不固定输出76。

同性组合不套用八字传统异性配偶角色，但紫微部分可用。发展节奏以八字大运作日期背景，紫微本命宫位只讨论变化与安定需求。样例男方约2026-12-13换运，女方约2031-01-14换运，不据此推荐最佳婚年。

## 六维精简报告更新

性格相处与情绪沟通合并为“性格与沟通”，两项等权平均，权重合并为30%。最终六维权重15%、30%、15%、15%、10%、15%。采用编辑标尺v3 / API v4。默认只展示核心结论与行动建议，body、basis和每项评分规则置于关闭的“这段解读依据”；总分计算收进“评分依据”。旧七维接口保留兼容旧页面。

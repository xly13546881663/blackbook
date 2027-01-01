# 小黑书 BlackBook

像刷小红书一样，在手机上发现 GitHub 上的大众猎奇与免费平替开源项目。
纯静态 Mobile-First PWA，黑白红极简杂志风，**不依赖任何付费 API、不需要登录**。

在线地址：https://xly13546881663.github.io/blackbook/

## 功能

- **首页双列瀑布流**：黑白红文字封面卡片（试过 GitHub 社交预览配图，因与杂志风违和已取消）；
  换一批、分类（免费平替 / 赛博玩具 / 打工人外挂 / 黑科技AI / 电商与数据）、
  排序（智能推荐 / 新收录 / 最近推送 / 星标总数 / 区间涨星）；底部 首页 / 刷新 / 收藏 / 搜索。
- **搜索**：首页顶部有搜索框入口；先搜本地已收录，再实时搜 GitHub 公开 API 并去重收录；
  有热门词和本地搜索历史（可清空），搜不到/限流时保留本地结果并明确提示。
- **真实数据**：内置 40 个人工解读的精选仓库（星标等元数据来自 GitHub 公开 API），
  点「刷新」再从公开 API 拉新仓库并按 id 去重；每张卡片一句话说清「它能替我做什么」、
  上手门槛和一条真实局限。自动初筛的卡片会明确标注「未经人工核实」。
- **星标快照**：本机按日记录每个仓库的星标；只有存有两个不同日期的快照时，
  才显示由两者相减得到的「快照净增」，绝不估算造假。
- **收藏与小实验**：收藏页总结你的兴趣方向，每次只推荐 **1 个** 10 分钟可执行小实验
  （材料 / 可复制输入 / 步骤 / 预期结果 / 我的实测结果，预期与实测严格分开，
  填了实测才能由本人确认完成）。
- **本地保存**：收藏、快照、实验记录只存浏览器 localStorage，可导出/导入 JSON 备份。
- **安全边界**：小黑书只展示公开信息，**不会自动下载或运行任何外部仓库的代码**。
- 适配 375px / 393px 宽度与底部安全区；点开详情返回后保留滚动位置；
  支持 iPhone / 安卓「添加到主屏幕」后全屏使用，离线也能刷已收录卡片。

## 本机预览（默认方式）

```bash
cd blackbook
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

手机预览：电脑与手机连同一 Wi-Fi，把 `localhost` 换成电脑的局域网 IP。
注意：局域网 http 下浏览器可能不允许注册 Service Worker / 安装 PWA，
正式「装进手机」请用下面的 HTTPS 托管方式。

> GitHub 公开 API 免登录配额有限（约 60 次/小时/IP，搜索更少）。
> 刷新被限流时应用会提示并继续用本地卡片，不会报错白屏；应用默认 6 小时内不重复拉取。

## 验收后一键托管到 GitHub Pages（永久装进手机）

仓库已配好 `.github/workflows/pages.yml` 和脱敏 `.gitignore`（密钥、备份文件永不入库）。

1. 在 GitHub 新建一个空仓库（如 `blackbook`），不要勾选生成 README。
2. 把本目录推上去：
   ```bash
   cd blackbook
   git init && git add . && git commit -m "小黑书 BlackBook v1"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/blackbook.git
   git push -u origin main
   ```
3. 打开仓库 **Settings → Pages → Build and deployment → Source**，选 **GitHub Actions**。
4. 等 Actions 里的部署跑完，访问 `https://<你的用户名>.github.io/blackbook/`。
5. 手机上打开该网址 → 浏览器菜单「添加到主屏幕 / 安装应用」，桌面会出现黑底白字
   「小黑书」图标（右上角红书签），点开即全屏。

以后每次改完 `git push`，Actions 会自动重新部署。

## 数据迁移提醒

收藏等数据存在「域名 + 浏览器」维度下：从本机预览切到 GitHub Pages 域名时，
先在旧地址收藏页「导出备份」，再到新地址「导入备份」。

## 目录

```
index.html            页面骨架
styles.css            黑白红杂志风样式（375/393px、安全区）
app.js                瀑布流/排序/快照/收藏/实验/搜索/备份逻辑
manifest.webmanifest  PWA 清单（相对路径，适配 Pages 子路径）
sw.js                 Service Worker（外壳缓存、API 网络优先）
icons/                黑底白字「小黑书」+ 红书签图标（SVG + PNG 的 base64，部署时自动还原 PNG）
data/curated.json     40 个精选仓库的中文解读（人工）
data/seed.js          由公开 API 拉取的真实元数据 + 中文解读合并生成
tools/build-seed.py   重新拉取种子数据：python3 tools/build-seed.py
.github/workflows/    GitHub Pages 自动部署
```

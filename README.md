# image2fullscreen

Chrome / Edge 插件：在页面图片右下角追加 shadcnUI 风格的“全屏”悬浮按钮，点击即可打开全屏预览。满足以下首版需求：

- 多语言：内置 `en` 与 `zh_CN`（Chrome 国际化 `_locales`）
- 域名过滤：在 `public/config.js` 指定 `excludedDomains`
- 尺寸过滤：同配置文件中的 `minImageWidth / minImageHeight / minImageArea`
- shadcnUI 风格交互：按钮与全屏浮层复用相似的色板、边框与动效
- 全屏预览支持滚动，超出可视高度的长图也能完整查看
- 浮层右下角悬浮按钮可一键下载图片或在新标签打开原图，悬停提示操作名称
- 选项页内置中 / 英语切换，便于不同语言环境快速配置

## 目录结构

```
public/
├── manifest.json            # MV3 清单
├── config.js                # 域名 / 尺寸 / UI 设置
├── contentScript.js         # 核心逻辑：筛选图片、渲染按钮、全屏预览
├── styles.css               # shadcnUI 风格样式
└── _locales/
    ├── en/messages.json
    └── zh_CN/messages.json
```

## 自定义配置

两种方式：

1. **浏览器选项页**：加载扩展后点击“详细信息”→“扩展选项”，选择 `中文 / EN` 并可视化配置以下项目：
   - 忽略域名、忽略选择器（多行文本）
   - 最小宽/高/面积
   - 按钮偏移、符号
   设置后保存并刷新目标页面即可生效。
2. **直接修改源码**：编辑 `public/config.js` 以覆盖默认值或为选项页提供新的初始配置：

- `excludedDomains`: 阻止在这些域名展示按钮（后缀匹配支持子域）
- `minImageWidth / minImageHeight / minImageArea`: 控制最小尺寸
- `ignoredSelectors`: 通过 CSS 选择器忽略头像、emoji 等
- `buttonOffset / buttonLabel`: 调整按钮与图片的距离及文案/符号

修改后无需构建：浏览器扩展页面点击“重新加载”即可生效。

## 本地调试 / 安装

1. `git clone` 本仓库，确保 `.gitignore` 已排除 `.DS_Store`
2. 进入 `chrome://extensions`（或 Edge `edge://extensions`）
3. 开启“开发者模式”
4. 选择“加载已解压的扩展程序”，指向 `public/` 目录
5. 打开任意页面：当图片符合域名与尺寸条件时，会出现按钮，可点击全屏

## 后续思路

- 增加选项页，允许在浏览器内动态配置域名 / 尺寸
- 支持快捷键触发全屏、记录最近使用的图片
- 引入自动化测试（Playwright）保障内容脚本在多站点稳定运行

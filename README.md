# 液态玻璃主题 · DSH Glass Theme

一套为 [DeepSeek Harness](https://github.com/deepseek-ai/dsh) 原生实现的液态玻璃主题，视觉语言参考 [LiquidGlass-Vue](https://github.com/TuDouPn/LiquidGlass-Vue)。

它没有引入 Vue、WebGL 或任何运行时依赖：通过 DSH Theme API 覆盖颜色 token，再叠一层纯 CSS 磨砂与高光，保留 DSH 原有的布局、交互和组件结构。

![浅色玻璃主题 · 新会话页](preview-light.png)

## 特性

- **浅色与深色**：两套玻璃配色，直接跟随 DSH 的 `浅色` / `深色` / `跟随系统` 设置。
- **磨砂表面**：侧栏、内容卡片、输入框、菜单、对话框和代码块拥有半透明底色、细边、柔和高光与背景模糊。
- **缓慢流动的色场**：聊天页与新会话页共享一层蓝 / 青 / 紫 / 薄荷色场，沿对角线缓缓漂移；窗口顶部带在侧栏色与内容色之间自然过渡。
- **扫光细节**：打开模型选择等菜单时，玻璃边缘有一道扫光掠过。
- **Bloom 兼容**：检测到 Bloom 动效时保留波纹、镜头与光晕，只重新调和玻璃表面。
- **无障碍回退**：适配 `prefers-reduced-motion`、`prefers-reduced-transparency`、`prefers-contrast`、系统强制颜色，以及不支持 `backdrop-filter` 的环境。
- **干净卸载**：停用插件即移除覆盖层与样式，界面恢复原生主题。

## 安装

要求 DSH `^0.3.0-rc.3`。

```sh
dsh plugin --profile <profile> add github:Digital96/dsh-glass-theme
```

安装后重启 DSH，在 DSH 的外观设置里选择 `浅色` / `深色` / `跟随系统`，即可看到玻璃主题。

桌面端可以在 **插件** 页面确认 `dsh-glass-theme` 已启用；发布到 dsh-market 后，也可以从 **主题 (Themes)** 标签页一键安装和切换。

卸载：

```sh
dsh plugin --profile <profile> remove dsh-glass-theme
```

### 确认安装结果

```sh
dsh --profile <profile> --dump-config
```

在输出的配置层中能查到 `dsh-glass-theme` 即表示安装成功。

## 设置对照

| DSH 外观偏好 | 玻璃主题表现 |
| --- | --- |
| 浅色 | 冷白、雾蓝与少量青绿的浅色玻璃 |
| 深色 | 低亮度蓝黑底与克制的青色高光 |
| 跟随系统 | 随系统明暗自动切换上述两套配色 |

切换会话模型、保存其他设置或刷新页面都不会移除玻璃层。

## 设计说明

### 为什么覆盖 token，而不是注册自己的主题 ID

DSH 的 `ui-theme` 设置只持久化 `light`、`dark`、`system` 三种偏好；第三方主题 ID 只存在于当前页面内存中。任何一次设置写入（切换会话模型会保存默认模型、调整字号等）都会让 `ThemeRuntime` 重新采用持久偏好，把第三方 ID 冲掉。

因此插件不注册 `liquid-glass` 这样的主题 ID，而是调用 `theme.overrideTokens()`，把颜色 token 作为一层覆盖叠在当前主题上。这样得到的性质是：

- 切换模型、保存设置、刷新页面都不会丢失玻璃层；
- DSH 外观设置里的明暗偏好直接控制玻璃的明暗变体；
- 停用插件会移除覆盖层和样式，界面回到原生主题。

如果另一个第三方主题成为活动主题，本插件会暂时让出；等内置的 `light` / `dark` 重新激活时，玻璃层自动叠加回来。

<details>
<summary>覆盖的 14 个颜色变量</summary>

| 变量 | 用途 |
| --- | --- |
| `--dsw-alias-bg-base` | 页面底色 |
| `--dsw-alias-bg-layer-1` | 一级表面 |
| `--dsw-alias-bg-layer-2` | 二级表面 |
| `--dsw-alias-bg-overlay` | 浮层底色 |
| `--dsw-alias-border-l1` | 强描边 |
| `--dsw-alias-border-l2` | 弱描边 |
| `--dsw-alias-brand-primary` | 品牌色 |
| `--dsw-alias-label-primary` | 主文字 |
| `--dsw-alias-label-secondary` | 次文字 |
| `--dsw-alias-state-error-primary` | 错误态 |
| `--dsw-alias-state-idle-primary` | 空闲态 |
| `--dsw-alias-state-success-primary` | 成功态 |
| `--dsw-alias-state-warn-primary` | 警告态 |
| `--dsw-specific-sidebar-fill` | 侧栏底色 |

每个变量都以 `{ light, dark }` 成对声明；文字色对玻璃底色的对比度在测试中校验，均不低于 WCAG AA 的 4.5:1。

</details>

### 玻璃层如何工作

- 页面背景：一层缓慢漂移的色场，由 `prefers-reduced-motion` 控制启停。
- 组件表面：为 `aside`、侧栏、顶栏、输入框卡片添加半透明填充、内描边和 `backdrop-filter: blur(...) saturate(...)`。
- 弹出层：`[role=dialog]`、`[role=menu]`、`[role=listbox]` 的模糊改由 `::before` 层绘制，宿主自身不挂滤镜——否则它会成为内部 `position: fixed` 子菜单的包含块，外壳按视口写好的坐标被重复计算，子菜单整体偏移（例如「移动到工作区」飞出菜单）。
- 指针高光：鼠标位置通过 CSS 变量传入，在玻璃边缘形成跟随指针的柔光，低动态偏好下自动关闭。
- 回退：无 `backdrop-filter` 时退回半透明纯色表面；降低透明度、强制颜色模式下进一步减薄装饰。

### 清理

插件通过 Cordis 的 effect 注册清理函数，停用时会一并移除样式节点、事件监听和附加图层，不残留全局状态。

## 项目结构

```
lib/client.js       主题 token 覆盖与玻璃 CSS（客户端部分）
lib/index.js        宿主侧入口（当前为空，保留给未来扩展）
locale/en.json      英文元数据
locale/zh-CN.json   中文元数据
cordis.patch.yml    插件注入层
test/client.test.js 主题生命周期与对比度测试
icon.svg / icon.png 原创图标
preview-light.png   浅色主题（新会话页）截图
preview-menu.png    玻璃会话菜单与其「在应用中打开」子菜单截图
```

## 开发与验证

```sh
npm test       # 主题生命周期、让位/恢复、清理、对比度
npm run check  # 语法检查
```

测试在 `vm` 中加载 `lib/client.js`，用桩对象模拟 DSH 的 `window`、`document` 和 theme context，覆盖以下场景：

- 浅色 / 深色两套 token 都正确挂载；
- 系统偏好切换（`system` → `dark` → `light`）后覆盖仍在；
- 第三方主题成为活动主题时让出，回到内置主题后恢复；
- 停用后样式与监听全部清理；
- 文字 token 在玻璃底色上的对比度达标。

## 兼容性

- DSH `^0.3.0-rc.3`
- 支持 `prefers-reduced-motion`、`prefers-reduced-transparency`、`prefers-contrast: more`、forced colours，以及无 `backdrop-filter` 的浏览器内核。

## 许可

MIT。参考项目 [LiquidGlass-Vue](https://github.com/TuDouPn/LiquidGlass-Vue) 同为 MIT 许可；本实现不复用其 Vue 组件或 WebGL 渲染器，只借鉴视觉语言。

---

## English

A liquid glass theme for [DeepSeek Harness](https://github.com/deepseek-ai/dsh), implemented natively on the DSH Theme API — no Vue, no WebGL, no runtime dependencies. It overrides the active theme's colour tokens and layers translucent surfaces plus CSS backdrop blur on top, keeping the existing layout and interactions intact.

- Light and dark glass variants that follow DSH's 浅色 / 深色 / 跟随系统 setting (Light / Dark / System).
- Frosted sidebar, cards, composer, menus, dialogs and code blocks; a slowly drifting blue / cyan / violet / mint field behind the chat and new-session pages; a sheen sweep when menus open.
- Bloom-aware: ripples, lens and glow are preserved, only the glass surfaces are re-tuned.
- Steps back for `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, forced colours and environments without `backdrop-filter`.
- Installs like an ordinary DSH bundle plugin and disappears cleanly when uninstalled.

```sh
dsh plugin --profile <profile> add github:Digital96/dsh-glass-theme
```

Requires DSH `^0.3.0-rc.3`. Remove with `dsh plugin --profile <profile> remove dsh-glass-theme`.

# DSH Glass Theme

A liquid glass theme for [DeepSeek Harness](https://github.com/deepseek-ai/dsh), implemented natively on the DSH Theme API — no Vue, no WebGL, no runtime dependencies. It overrides the active theme's colour tokens and layers translucent surfaces plus CSS backdrop blur on top, keeping the existing layout and interactions intact.

- Light and dark glass variants that follow DSH's 浅色 / 深色 / 跟随系统 setting.
- Frosted sidebar, cards, composer, menus, dialogs and code blocks; a slowly drifting blue / cyan / violet / mint field behind the chat and new-session pages; a sheen sweep when menus open.
- Bloom-aware: ripples, lens and glow are preserved, only the glass surfaces are re-tuned.
- Steps back for `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, forced colours and environments without `backdrop-filter`.
- Installs like an ordinary DSH bundle plugin and disappears cleanly when uninstalled.

## 安装 / Install

Requires DSH `^0.3.0-rc.3`.

```sh
dsh plugin --profile <profile> add github:Digital96/dsh-glass-theme
```

After the plugin is listed in dsh-market it can also be installed from the **主题 (Themes)** tab. Remove it with:

```sh
dsh plugin --profile <profile> remove dsh-glass-theme
```

## 截图 / Screenshot

![Light glass theme](preview-light.png)

## 主题

一套参考 [LiquidGlass-Vue](https://github.com/TuDouPn/LiquidGlass-Vue) 视觉语言、为 DeepSeek Harness 原生实现的玻璃主题。没有引入 Vue、WebGL 或运行时依赖；使用 DSH Theme API 的 token 覆盖层、半透明色层和 CSS 背景磨砂，保留现有布局与交互。

- 浅色玻璃：冷白、雾蓝与少量青绿。
- 深色玻璃：低亮度蓝黑与克制青色高光。
- 为侧栏、内容卡片、输入框、菜单、对话框和代码块提供细边、高光、磨砂与柔和深度；顶栏与内容区取同一底色，顶部窗口带在侧栏色和内容色之间自然过渡。
- 聊天内容页与新会话页共享一层蓝/青/紫/薄荷色场，颜色沿对角线缓慢漂移；顶栏、消息卡、输入框和菜单叠在同一个流场之上，模型选择等菜单打开时还有一道扫光，接近 LiquidGlass-Vue 的流动感（纯 CSS，不含 WebGL）。
- 检测并兼容 Bloom：保留波纹、镜头和光晕，仅重新调和玻璃表面。
- 支持降低透明度、增强对比度、系统强制颜色和无 `backdrop-filter` 环境的回退。

## 为什么不是自定义主题 ID

DSH 的 `ui-theme` 设置只持久化 `light`、`dark`、`system` 三种偏好；第三方主题 ID 只存在于当前页面内存。任何设置写入（切换会话模型会保存默认模型、调整字号等）都会让 `ThemeRuntime` 重新采用持久偏好，从而把第三方 ID 冲掉。

因此插件不注册并选中 `liquid-glass` ID，而是调用 `theme.overrideTokens()` 把 14 个颜色 token 作为一层覆盖叠在当前主题上。也正因如此：

- 切换会话模型、保存其他设置或重新加载页面都不会移除玻璃层。
- DSH 外观设置中的 `浅色` / `深色` / `跟随系统` 直接控制玻璃的明暗变体。
- 停用插件会移除覆盖层和样式，界面恢复原生主题。

如果另一个第三方自定义主题成为活动主题，本插件会暂时让出，待内置 `light` / `dark` 重新成为活动主题时再叠加玻璃层。

## 验证

```sh
npm test
npm run check
```

主题在 `lib/client.js` 中集中维护，图标为原创 `icon.svg`。

## 许可

MIT。参考项目采用 MIT 许可；本实现不复用其 Vue 组件或 WebGL 渲染器。`prefers-reduced-motion` 下会关闭漂移、扫光和指针高光。

# Keil MAP Analyzer — 扩展分析面板设计

日期: 2026-05-27

## 目标

在现有 Keil MAP 内存分析器中新增三个分析面板，从 .map 文件的未解析区域中提取更多有用信息：死代码分析、库文件分析、模块依赖分析。

## 用户选择

- **UI 布局**: Tab 标签页切换
- **Tab 动画**: 淡入淡出 (Fade, 0.25s ease)
- **死代码粒度**: 对象级汇总 + 可展开明细
- **依赖可视化**: 排行榜 + 可点击详情

## 技术路线

延续现有单文件 (app.js) 架构，新增解析和渲染逻辑。CSS 动画，零依赖。

## 设计一：Tab 导航系统

**位置**: 文件上传区域下方、内容区域上方。

**Tab 列表**:
- 「内存概览」— 现有全部内容（摘要卡片、区域卡片、柱状图、对象明细表）
- 「死代码分析」— 新增面板
- 「库文件分析」— 新增面板
- 「模块依赖」— 新增面板

**行为**:
- 默认选中「内存概览」
- 切换动画: opacity 0→1, 0.25s ease, 两个面板 absolute 叠放
- 当前 Tab 高亮 `#116d5c`, 其余灰色
- 上传新文件重置到「内存概览」

## 设计二：死代码分析面板

**数据源**: `Removing Unused input sections from the image` 区域

**解析**: 匹配 `Removing <object>(<section>), (<size> bytes)` 格式, 按 .o 文件分组聚合。

**展示**:
- 顶部摘要: 总移除字节数、涉及 .o 文件数、整体死代码率
- 排序控件: 按移除字节数 / 死代码率
- 对象列表: .o 文件名、移除字节数、死代码率进度条
  - 死代码率 = 被移除字节数 / (被移除 + Image Component Sizes 中该对象的 ROM)
  - 进度条: >60% 红色, 30-60% 橙色, <30% 绿色
- 展开详情: 点击展开显示该对象被移除的每个段名和大小

## 设计三：库文件分析面板

**数据源**: `Library Member Name` 和 `Library Name` 区域

**展示**:
- 顶部摘要: 用户代码 vs 库代码
- Canvas 饼图: 用户代码(绿 `#116d5c`), C 运行库(橙 `#ce6f33`), 浮点库(蓝绿 `#26a69a`)
- 库成员明细表: 可排序, 列出库 .o 的 Code/RO/RW/ZI
- 对比卡片: Object Totals vs Library Totals

## 设计四：模块依赖面板

**数据源**: `Section Cross References` 区域

**解析**: 匹配 `<source>.o(...) refers to <target>.o(...) for <symbol>` 格式, 提取 source→target 对及次数。

**展示 (上下两部分)**:

**上部 — 排行榜**:
- 排序切换: 「按被依赖数排序」/「按依赖数排序」
- 每行: .o 文件名、被 N 个模块引用 / 依赖 N 个模块
- 点击某行, 下方详情区域更新

**下部 — 详情区域**:
- 「引用它的模块」: 带颜色深浅的标签, 深浅表示引用次数
- 「它引用的模块」: 同上
- 点击标签可跳转到对应模块的详情

## state 对象扩展

```js
state = {
  // ... 现有字段 ...
  removedUnused: {
    total: 0,
    sections: [],          // [{ object, section, size }]
    byObject: {}           // { "dspsci.o": { total, sections: [...] } }
  },
  library: {
    members: [],           // [{ name, code, incData, ro, rw, zi, debug }]
    byLibrary: {},         // { "c_w.l": { code, ro, rw, zi, ... } }
    objectTotals: {},      // Object Totals 行
    libraryTotals: {}      // Library Totals 行
  },
  dependencies: {
    edges: [],             // [{ source, target, count, symbols: [] }]
    byModule: {}           // { "main.o": { dependsOn: Set, dependedBy: Map(count) } }
  }
}
```

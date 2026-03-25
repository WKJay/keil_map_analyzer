# KEIL MAP 内存分析器

一个离线前端工具，用于分析 Keil 生成的 `.map` 文件内存占用。

## 功能

- 解析总体内存：`Total RO`、`Total RW`、`Total ROM`
- 解析执行区（Execution Region）占用和最大值
- 解析对象级内存表（Image component sizes / Object Name）
- 按维度查看 Top N：`ROM`、`RAM`、`Code`、`RO`、`RW`、`ZI`
- 支持对象名搜索、CSV 导出

## 位置

- 页面入口：`tools/keil-map-analyzer/index.html`

## 使用方式

1. 直接在浏览器打开 `index.html`
2. 点击“选择 .map 文件”导入 Keil map
3. 观察总览卡片、执行区占比、Top 排行图和明细表
4. 需要时可导出当前筛选结果为 CSV

## 说明

- 当前版本专注内存占用分析，不做符号调用关系图分析。

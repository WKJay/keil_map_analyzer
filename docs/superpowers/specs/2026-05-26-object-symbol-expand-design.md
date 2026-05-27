# Object 子条目展开功能设计

## 概述

在对象占用表格中，为每个 `.o` 行添加可展开/收起的下拉功能。展开后显示该 `.o` 文件中所有函数/段（symbol）的资源占用详情。

## 数据层

### 新增解析：Execution Region 段符号数据

解析 MAP 文件中三个 Execution Region（ER_IROM1, RW_IRAM2, RW_IRAM1）内的每行符号数据。

每行格式（以空格分隔）：
```
0x08050afc   0x08050afc   0x00000058   Code   RO   735    i.main              main.o
```

字段：Exec Addr, Load Addr, Size, Type, Attr, Idx, [E标记], Section Name, Object

特殊情况：
- Load Addr 可能是 `COMPRESSED` 而非十六进制地址
- E 标记为 `*`（入口点），可能不存在
- PAD 行只有地址和 Size，无后续字段

### 数据模型

```js
state.symbols = {
  "main.o": [
    {
      execAddr: "0x08050afc",
      loadAddr: "0x08050afc",   // 或 "COMPRESSED"
      size: 88,                  // 十进制字节数
      type: "Code",              // Code / Data / PAD
      attr: "RO",                // RO / RW（PAD 行无此项）
      idx: 735,                  // 数字索引（PAD 行无此项）
      entry: false,              // 是否有 * 标记
      section: "i.main"          // Section Name
    }
  ]
}
```

## UI 层

### 表格改动

- Object 列前新增展开按钮列，使用精细 SVG 三角形图标（▶/▼）
- 有符号数据的 `.o` 行显示可点击箭头；无数据的不显示箭头
- 点击箭头后：
  - 图标从 ▶ 切换为 ▼（带 90° 旋转动画）
  - 在该行下方插入子行（`<tr>`），浅灰色背景区分
  - 子行显示全部列：Section Name, Exec Addr, Load Addr, Size, Type, Attr, Idx, E
  - 子行按 Size 降序排列
- 再次点击收起，移除子行

### 展开按钮 SVG

使用内联 SVG 绘制三角形箭头，14x14 尺寸，配合 CSS transition 实现 90° 旋转动画。

## 实现范围

仅修改 `app.js` 和 `styles.css`，不修改 `index.html`（表头动态添加）。

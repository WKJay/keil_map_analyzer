# Keil MAP Analyzer 扩展分析面板 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 Keil MAP 内存分析器中新增死代码分析、库文件分析、模块依赖分析三个 Tab 面板。

**Architecture:** 延续单文件 vanilla JS 架构，在 app.js 中扩展 parseMap 解析新区域，新增 render 函数。HTML 新增 Tab 导航和面板容器，CSS 新增 Tab 和面板样式。

**Tech Stack:** Vanilla HTML/CSS/JS, Canvas API (饼图)

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `index.html` | Modify | 新增 Tab 导航栏、4 个 Tab Panel 容器、库分析饼图 Canvas |
| `styles.css` | Modify | 新增 Tab 样式、面板切换动画、3 个新面板专属样式 |
| `app.js` | Modify | 扩展 state/el/parseMap，新增 3 个面板的 render 函数 |

---

### Task 1: Tab 导航 — HTML 结构

**Files:**
- Modify: `index.html`

- [ ] **Step 1: 在 uploader section 之后、现有内容之前插入 Tab 导航栏和面板容器**

在 `index.html` 中，将现有的两个 `<section class="card">`（总体内存、对象占用 Top）包裹进一个带 id 的 div，并添加 Tab 栏。

将现有内容（第 28-86 行的两个 section）替换为以下结构：

```html
    <!-- Tab navigation -->
    <nav class="tab-nav" id="tabNav">
      <button class="tab-btn active" data-tab="overview">内存概览</button>
      <button class="tab-btn" data-tab="deadcode">死代码分析</button>
      <button class="tab-btn" data-tab="library">库文件分析</button>
      <button class="tab-btn" data-tab="dependency">模块依赖</button>
    </nav>

    <!-- Tab panels -->
    <div class="tab-panels" id="tabPanels">
      <!-- Panel: 内存概览 -->
      <div class="tab-panel active" id="panel-overview">
        <section class="card">
          <h2>总体内存</h2>
          <div class="metric-grid" id="summaryCards"></div>
          <div class="region-grid" id="regionCards"></div>
        </section>

        <section class="card">
          <div class="section-head">
            <h2>对象占用 Top</h2>
            <div class="filters">
              <label>
                维度
                <select id="metricSelect">
                  <option value="rom">ROM (Code+RO+RW)</option>
                  <option value="ram">RAM (RW+ZI)</option>
                  <option value="codeIncData">Code (inc.data)</option>
                  <option value="code">Code</option>
                  <option value="incData">inc.data</option>
                  <option value="ro">RO Data</option>
                  <option value="rw">RW Data</option>
                  <option value="zi">ZI Data</option>
                </select>
              </label>
              <label>
                Top N
                <input id="topNInput" type="number" min="5" max="100" value="20" />
              </label>
              <label class="search-group">
                搜索
                <input id="searchInput" type="text" placeholder="输入对象名或符号名" />
                <span id="searchHint" class="search-hint"></span>
              </label>
              <button id="exportCsvBtn" class="btn ghost" type="button">导出 CSV</button>
            </div>
          </div>
          <div class="chart-wrap">
            <canvas id="barChart" width="1200"></canvas>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th class="th-expand"></th>
                  <th>Object</th>
                  <th>Code</th>
                  <th>Code (inc.data)</th>
                  <th>inc.data</th>
                  <th>RO</th>
                  <th>RW</th>
                  <th>ZI</th>
                  <th>ROM</th>
                  <th>RAM</th>
                  <th>Debug</th>
                </tr>
              </thead>
              <tbody id="objectTableBody"></tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- Panel: 死代码分析 -->
      <div class="tab-panel" id="panel-deadcode">
        <section class="card" id="deadcodePanel">
          <p class="muted">请先加载 .map 文件。</p>
        </section>
      </div>

      <!-- Panel: 库文件分析 -->
      <div class="tab-panel" id="panel-library">
        <section class="card" id="libraryPanel">
          <p class="muted">请先加载 .map 文件。</p>
        </section>
      </div>

      <!-- Panel: 模块依赖 -->
      <div class="tab-panel" id="panel-dependency">
        <section class="card" id="dependencyPanel">
          <p class="muted">请先加载 .map 文件。</p>
        </section>
      </div>
    </div>
```

- [ ] **Step 2: 在 styles.css 末尾添加 Tab 导航和面板切换样式**

在 `styles.css` 末尾追加：

```css
/* ── Tab Navigation ── */

.tab-nav {
  display: flex;
  gap: 4px;
  margin-bottom: 14px;
  border-bottom: 2px solid var(--line);
  padding-bottom: 0;
}

.tab-btn {
  padding: 10px 20px;
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 8px 8px 0 0;
  transition: background 0.15s ease, color 0.15s ease;
  font-family: var(--font-body);
  position: relative;
  top: 2px;
}

.tab-btn:hover {
  background: rgba(17, 109, 92, 0.08);
  color: var(--accent);
}

.tab-btn.active {
  background: var(--card);
  color: var(--accent);
  border: 1px solid var(--line);
  border-bottom: 2px solid var(--bg-0);
}

/* ── Tab Panels with fade ── */

.tab-panels {
  position: relative;
  min-height: 200px;
}

.tab-panel {
  position: absolute;
  width: 100%;
  top: 0;
  left: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.tab-panel.active {
  position: relative;
  opacity: 1;
  pointer-events: auto;
}
```

- [ ] **Step 3: Commit**

```bash
git add index.html styles.css
git commit -m "feat: add tab navigation HTML structure and CSS"
```

---

### Task 2: Tab 切换逻辑

**Files:**
- Modify: `app.js`

- [ ] **Step 1: 在 app.js 的 el 对象中添加 Tab 相关 DOM 引用**

在 `app.js` 第 22 行 (`barChart: document.getElementById("barChart"),`) 之后添加：

```js
  tabNav: document.getElementById("tabNav"),
  tabPanels: document.getElementById("tabPanels"),
```

- [ ] **Step 2: 添加 switchTab 函数和 Tab 点击事件绑定**

在 `app.js` 第 23 行之后（el 对象闭合 `};` 之后）添加：

```js
function switchTab(tabId) {
  el.tabNav.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });
  el.tabPanels.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === "panel-" + tabId);
  });
}

el.tabNav.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  switchTab(btn.dataset.tab);
});
```

- [ ] **Step 3: 在 loadMapText 中添加 Tab 重置**

在 `app.js` 的 `loadMapText` 函数中，`renderAll();` 之前（约第 533 行）添加：

```js
    switchTab("overview");
```

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: add tab switching logic with fade animation"
```

---

### Task 3: 解析死代码数据

**Files:**
- Modify: `app.js`

- [ ] **Step 1: 扩展 state 对象，添加 removedUnused 字段**

在 `app.js` 的 state 对象中（第 8 行 `};` 之前）添加：

```js
  removedUnused: null,
```

- [ ] **Step 2: 在 parseMap 中添加死代码解析逻辑**

在 `parseMap` 函数中，`return` 语句之前（约第 202 行 `return { summary, regions, objects, symbols };` 之前）添加：

```js
  // --- Parse 4: Removing Unused input sections ---
  const removedSections = [];
  for (const line of lines) {
    const mRem = line.match(/Removing\s+(\S+)\s+\(([^)]+)\),\s+\((\d+)\s+bytes\)/i);
    if (mRem) {
      removedSections.push({
        object: mRem[1],
        section: mRem[2],
        size: Number(mRem[3]),
      });
    }
  }

  const byObject = {};
  let removedTotal = 0;
  for (const s of removedSections) {
    removedTotal += s.size;
    if (!byObject[s.object]) {
      byObject[s.object] = { total: 0, sections: [] };
    }
    byObject[s.object].total += s.size;
    byObject[s.object].sections.push({ section: s.section, size: s.size });
  }

  const removedUnused = {
    total: removedTotal,
    byObject,
    objectNames: Object.keys(byObject).sort((a, b) => byObject[b].total - byObject[a].total),
  };
```

然后修改 return 语句：

```js
  return { summary, regions, objects, symbols, removedUnused };
```

- [ ] **Step 3: 在 loadMapText 中保存 removedUnused**

在 `loadMapText` 中（约第 523 行），`state.symbols = parsed.symbols;` 之后添加：

```js
    state.removedUnused = parsed.removedUnused;
```

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: parse removing unused sections data from map file"
```

---

### Task 4: 渲染死代码分析面板

**Files:**
- Modify: `app.js`, `styles.css`

- [ ] **Step 1: 在 styles.css 末尾添加死代码面板样式**

```css
/* ── Dead Code Panel ── */

.dc-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.dc-filters {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  align-items: center;
  flex-wrap: wrap;
}

.dc-filters .dc-sort-btn {
  padding: 6px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
  font-family: var(--font-body);
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}

.dc-filters .dc-sort-btn.active {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
}

.dc-list {
  max-height: 60vh;
  overflow-y: auto;
}

.dc-item {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  margin-bottom: 6px;
}

.dc-item-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.dc-item-header:hover {
  background: #f7faf2;
}

.dc-item-name {
  font-weight: 600;
  min-width: 120px;
  font-size: 13px;
}

.dc-item-size {
  font-weight: 700;
  min-width: 100px;
  font-size: 13px;
}

.dc-item-bar {
  flex: 1;
  height: 8px;
  background: #e9ecdf;
  border-radius: 999px;
  overflow: hidden;
}

.dc-item-bar > span {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.dc-item-rate {
  font-weight: 700;
  min-width: 80px;
  text-align: right;
  font-size: 13px;
}

.dc-item-arrow {
  color: var(--muted);
  transition: transform 0.2s ease;
  font-size: 12px;
}

.dc-item-arrow.expanded {
  transform: rotate(90deg);
}

.dc-detail {
  padding: 4px 14px 10px 46px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.8;
}

.dc-detail-row {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px dotted #e0e0e0;
  padding: 2px 0;
}

.dc-detail-more {
  color: #aaa;
  font-size: 11px;
}
```

- [ ] **Step 2: 在 app.js 中添加 renderDeadCode 函数**

在 `renderTable` 函数之后添加：

```js
let dcSortBy = "size";

function renderDeadCode() {
  const panel = document.getElementById("deadcodePanel");
  const ru = state.removedUnused;

  if (!ru || !ru.objectNames.length) {
    panel.innerHTML = "<p class='muted'>未检测到被移除的未使用段。</p>";
    return;
  }

  // Build a lookup from objects array for ROM calculation
  const objRomMap = {};
  for (const o of state.objects) {
    objRomMap[o.name] = o.rom;
  }

  // Compute overall dead code rate
  const totalRom = state.summary?.totalROM || 0;
  const overallRate = totalRom > 0 ? ((ru.total / (ru.total + totalRom)) * 100).toFixed(1) : "-";

  // Summary cards
  let html = `<div class="dc-summary">
    <div class="metric"><div class="k">总移除字节</div><div class="v">${fmtBytes(ru.total)}</div></div>
    <div class="metric"><div class="k">涉及对象数</div><div class="v">${ru.objectNames.length}</div></div>
    <div class="metric"><div class="k">整体死代码率</div><div class="v">${overallRate}%</div></div>
  </div>`;

  // Sort controls
  html += `<div class="dc-filters">
    <span class="muted" style="font-size:13px">排序：</span>
    <button class="dc-sort-btn${dcSortBy === "size" ? " active" : ""}" onclick="sortDeadCode('size')">按移除字节数</button>
    <button class="dc-sort-btn${dcSortBy === "rate" ? " active" : ""}" onclick="sortDeadCode('rate')">按死代码率</button>
  </div>`;

  // Sort object names
  const sortedNames = [...ru.objectNames];
  if (dcSortBy === "rate") {
    sortedNames.sort((a, b) => {
      const romA = objRomMap[a] || 0;
      const romB = objRomMap[b] || 0;
      const rateA = ru.byObject[a].total / (ru.byObject[a].total + romA);
      const rateB = ru.byObject[b].total / (ru.byObject[b].total + romB);
      return rateB - rateA;
    });
  }
  // "size" sort is already default order from parseMap

  // Max removed for bar scaling
  const maxRemoved = ru.byObject[sortedNames[0]]?.total || 1;

  // Object list
  html += '<div class="dc-list">';
  for (const name of sortedNames) {
    const info = ru.byObject[name];
    const rom = objRomMap[name] || 0;
    const rate = info.total / (info.total + rom);
    const ratePct = (rate * 100).toFixed(1);
    const barW = Math.max(2, (info.total / maxRemoved) * 100);

    let barColor;
    if (rate > 0.6) barColor = "#e53935";
    else if (rate > 0.3) barColor = "#ff7043";
    else barColor = "#2a8b78";

    html += `<div class="dc-item">
      <div class="dc-item-header" onclick="toggleDeadCodeDetail(this)">
        <span class="dc-item-arrow">▶</span>
        <span class="dc-item-name">${escapeHtml(name)}</span>
        <span class="dc-item-size" style="color:${barColor}">${fmtBytes(info.total)}</span>
        <div class="dc-item-bar"><span style="width:${barW.toFixed(1)}%;background:${barColor}"></span></div>
        <span class="dc-item-rate" style="color:${barColor}">${ratePct}%</span>
      </div>
      <div class="dc-detail" style="display:none">`;

    const showMax = 8;
    const sections = info.sections.slice().sort((a, b) => b.size - a.size);
    for (let i = 0; i < Math.min(showMax, sections.length); i++) {
      html += `<div class="dc-detail-row"><span>${escapeHtml(sections[i].section)}</span><span>${sections[i].size} bytes</span></div>`;
    }
    if (sections.length > showMax) {
      html += `<div class="dc-detail-more">...共 ${sections.length} 项</div>`;
    }

    html += `</div></div>`;
  }
  html += '</div>';

  panel.innerHTML = html;
}

function toggleDeadCodeDetail(header) {
  const detail = header.nextElementSibling;
  const arrow = header.querySelector(".dc-item-arrow");
  const isExpanded = detail.style.display !== "none";
  detail.style.display = isExpanded ? "none" : "block";
  arrow.classList.toggle("expanded", !isExpanded);
}

function sortDeadCode(by) {
  dcSortBy = by;
  renderDeadCode();
}
```

- [ ] **Step 3: 将 renderDeadCode 加入 renderAll 和 loadMapText**

修改 `renderAll` 函数为：

```js
function renderAll() {
  renderSummary();
  renderBarChart();
  renderTable();
  renderDeadCode();
  renderLibrary();
  renderDependency();
}
```

- [ ] **Step 4: Commit**

```bash
git add app.js styles.css
git commit -m "feat: render dead code analysis panel with expandable details"
```

---

### Task 5: 解析库文件数据

**Files:**
- Modify: `app.js`

- [ ] **Step 1: 扩展 state 对象，添加 library 字段**

在 `app.js` 的 state 对象中，`removedUnused: null,` 之后添加：

```js
  library: null,
```

- [ ] **Step 2: 在 parseMap 中添加库文件解析逻辑**

在 `parseMap` 函数中，`return` 语句之前（即新增的 `removedUnused` 代码块之后、return 之前）添加：

```js
  // --- Parse 5: Library Member & Library Name sections ---
  const libMembers = [];
  let inLibMember = false;
  let inLibName = false;
  let libTotalsLine = null;
  let objectTotalsLine = null;

  for (const line of lines) {
    // Detect Library Member Name header
    if (/Library Member Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inLibMember = true;
      inLibName = false;
      continue;
    }

    // Detect Library Name header
    if (/Library Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inLibMember = false;
      inLibName = true;
      continue;
    }

    // Detect dashes separator — skip
    if (/^\s*-{10,}\s*$/.test(line)) continue;

    // Parse Library Totals line (appears twice — in member section and name section)
    const mLibTotals = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+Library Totals\s*$/i);
    if (mLibTotals) {
      libTotalsLine = {
        codeIncData: Number(mLibTotals[1]),
        incData: Number(mLibTotals[2]),
        ro: Number(mLibTotals[3]),
        rw: Number(mLibTotals[4]),
        zi: Number(mLibTotals[5]),
        debug: Number(mLibTotals[6]),
      };
      continue;
    }

    // Parse Object Totals line
    const mObjTotals = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+Object Totals\s*$/i);
    if (mObjTotals) {
      objectTotalsLine = {
        codeIncData: Number(mObjTotals[1]),
        incData: Number(mObjTotals[2]),
        ro: Number(mObjTotals[3]),
        rw: Number(mObjTotals[4]),
        zi: Number(mObjTotals[5]),
        debug: Number(mObjTotals[6]),
      };
      continue;
    }

    // Parse individual library member rows
    if (inLibMember) {
      const mLib = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/);
      if (mLib) {
        const name = mLib[7].trim();
        if (name && !name.startsWith("(")) {
          libMembers.push({
            name,
            codeIncData: Number(mLib[1]),
            incData: Number(mLib[2]),
            ro: Number(mLib[3]),
            rw: Number(mLib[4]),
            zi: Number(mLib[5]),
            debug: Number(mLib[6]),
            code: Math.max(0, Number(mLib[1]) - Number(mLib[2])),
            rom: Number(mLib[1]) + Number(mLib[3]) + Number(mLib[4]),
            ram: Number(mLib[4]) + Number(mLib[5]),
          });
        }
      }
      // Stop when hitting a separator line followed by non-member data
      if (/^\s*$/.test(line)) {
        // blank line may end the section — but we continue; the header detection will flip the flag
      }
    }

    // End libMember when we hit the Library Name header (handled above) or Grand Totals
    if (/Grand Totals/i.test(line)) {
      inLibMember = false;
      inLibName = false;
    }
  }

  // Build byLibrary map from Library Name section (parse in second pass for simplicity)
  const byLibrary = {};
  let inLibNameSection = false;
  for (const line of lines) {
    if (/Library Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inLibNameSection = true;
      continue;
    }
    if (inLibNameSection) {
      if (/^\s*-{10,}\s*$/.test(line)) continue;
      const mLibName = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/);
      if (mLibName) {
        const name = mLibName[7].trim();
        if (name && name !== "Library Totals") {
          byLibrary[name] = {
            codeIncData: Number(mLibName[1]),
            incData: Number(mLibName[2]),
            ro: Number(mLibName[3]),
            rw: Number(mLibName[4]),
            zi: Number(mLibName[5]),
            debug: Number(mLibName[6]),
          };
        }
      }
      if (/Grand Totals/i.test(line) || /^\s*$/.test(line)) {
        if (!/^\s*$/.test(line)) inLibNameSection = false;
      }
    }
  }

  const library = {
    members: libMembers,
    byLibrary,
    objectTotals: objectTotalsLine,
    libraryTotals: libTotalsLine,
  };
```

然后修改 return 语句：

```js
  return { summary, regions, objects, symbols, removedUnused, library };
```

- [ ] **Step 3: 在 loadMapText 中保存 library**

在 `state.removedUnused = parsed.removedUnused;` 之后添加：

```js
    state.library = parsed.library;
```

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: parse library member and library name data from map file"
```

---

### Task 6: 渲染库文件分析面板

**Files:**
- Modify: `index.html`, `app.js`, `styles.css`

- [ ] **Step 1: 在 index.html 的 panel-library 中添加饼图 Canvas**

将 `panel-library` 的内容替换为：

```html
      <!-- Panel: 库文件分析 -->
      <div class="tab-panel" id="panel-library">
        <section class="card" id="libraryPanel">
          <p class="muted">请先加载 .map 文件。</p>
        </section>
      </div>
```

（保持原样即可，renderLibrary 会动态填充内容，Canvas 也通过 JS 动态创建。）

- [ ] **Step 2: 在 styles.css 末尾添加库文件面板样式**

```css
/* ── Library Panel ── */

.lib-top {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.lib-pie-wrap {
  width: 220px;
  height: 220px;
  flex-shrink: 0;
}

.lib-pie-wrap canvas {
  width: 100%;
  height: 100%;
}

.lib-legend {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-width: 200px;
}

.lib-legend-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}

.lib-legend-dot {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  flex-shrink: 0;
}

.lib-legend-label {
  flex: 1;
  font-weight: 600;
}

.lib-legend-value {
  color: var(--muted);
}

.lib-compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 16px;
}

.lib-compare-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 14px;
  background: rgba(255, 255, 255, 0.7);
}

.lib-compare-card h3 {
  margin: 0 0 8px;
  font-size: 14px;
  color: var(--muted);
}

.lib-compare-row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  padding: 2px 0;
}

.lib-table-wrap {
  max-height: 40vh;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
}

.lib-table-wrap table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.lib-table-wrap th,
.lib-table-wrap td {
  padding: 6px 10px;
  text-align: right;
  border-bottom: 1px solid #edf0e6;
}

.lib-table-wrap th:first-child,
.lib-table-wrap td:first-child {
  text-align: left;
}

.lib-table-wrap th {
  position: sticky;
  top: 0;
  background: #f0f3eb;
  font-weight: 600;
  color: var(--muted);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.3px;
}
```

- [ ] **Step 3: 在 app.js 中添加 renderLibrary 函数**

在 `renderDeadCode` 函数之后添加：

```js
function renderLibrary() {
  const panel = document.getElementById("libraryPanel");
  const lib = state.library;

  if (!lib || !lib.members.length) {
    panel.innerHTML = "<p class='muted'>未检测到库文件信息。</p>";
    return;
  }

  const objTotals = lib.objectTotals || {};
  const libTotals = lib.libraryTotals || {};

  // Compute user vs library ROM
  const userRom = (objTotals.codeIncData || 0) + (objTotals.ro || 0) + (objTotals.rw || 0);
  const cLibRom = lib.byLibrary["c_w.l"]
    ? lib.byLibrary["c_w.l"].codeIncData + lib.byLibrary["c_w.l"].ro + lib.byLibrary["c_w.l"].rw
    : 0;
  const fLibRom = lib.byLibrary["fz_wm.l"]
    ? lib.byLibrary["fz_wm.l"].codeIncData + lib.byLibrary["fz_wm.l"].ro + lib.byLibrary["fz_wm.l"].rw
    : 0;
  const totalRom = userRom + cLibRom + fLibRom;

  // Pie chart
  let html = '<div class="lib-top">';

  // Create canvas dynamically
  html += `<div class="lib-pie-wrap"><canvas id="libPieChart" width="440" height="440"></canvas></div>`;

  // Legend
  html += `<div class="lib-legend">
    <div class="lib-legend-item">
      <div class="lib-legend-dot" style="background:#116d5c"></div>
      <span class="lib-legend-label">用户代码</span>
      <span class="lib-legend-value">${fmtBytes(userRom)} (${totalRom > 0 ? ((userRom / totalRom) * 100).toFixed(1) : 0}%)</span>
    </div>
    <div class="lib-legend-item">
      <div class="lib-legend-dot" style="background:#ce6f33"></div>
      <span class="lib-legend-label">C 运行库 (c_w.l)</span>
      <span class="lib-legend-value">${fmtBytes(cLibRom)} (${totalRom > 0 ? ((cLibRom / totalRom) * 100).toFixed(1) : 0}%)</span>
    </div>
    <div class="lib-legend-item">
      <div class="lib-legend-dot" style="background:#26a69a"></div>
      <span class="lib-legend-label">浮点库 (fz_wm.l)</span>
      <span class="lib-legend-value">${fmtBytes(fLibRom)} (${totalRom > 0 ? ((fLibRom / totalRom) * 100).toFixed(1) : 0}%)</span>
    </div>
  </div>`;
  html += '</div>';

  // Comparison cards
  html += `<div class="lib-compare">
    <div class="lib-compare-card">
      <h3>用户代码 (Object Totals)</h3>
      <div class="lib-compare-row"><span>Code (inc.data)</span><span>${(objTotals.codeIncData || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>RO Data</span><span>${(objTotals.ro || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>RW Data</span><span>${(objTotals.rw || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>ZI Data</span><span>${(objTotals.zi || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>Debug</span><span>${(objTotals.debug || 0).toLocaleString()}</span></div>
    </div>
    <div class="lib-compare-card">
      <h3>库代码 (Library Totals)</h3>
      <div class="lib-compare-row"><span>Code (inc.data)</span><span>${(libTotals.codeIncData || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>RO Data</span><span>${(libTotals.ro || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>RW Data</span><span>${(libTotals.rw || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>ZI Data</span><span>${(libTotals.zi || 0).toLocaleString()}</span></div>
      <div class="lib-compare-row"><span>Debug</span><span>${(libTotals.debug || 0).toLocaleString()}</span></div>
    </div>
  </div>`;

  // Library member table
  const sortedMembers = [...lib.members].sort((a, b) => b.rom - a.rom);
  html += `<div class="lib-table-wrap"><table>
    <thead><tr>
      <th>Library Member</th><th>Code</th><th>RO</th><th>RW</th><th>ZI</th><th>ROM</th><th>RAM</th>
    </tr></thead>
    <tbody>${sortedMembers.map((m) => `<tr>
      <td>${escapeHtml(m.name)}</td>
      <td>${m.code}</td>
      <td>${m.ro}</td>
      <td>${m.rw}</td>
      <td>${m.zi}</td>
      <td>${m.rom}</td>
      <td>${m.ram}</td>
    </tr>`).join("")}</tbody>
  </table></div>`;

  panel.innerHTML = html;

  // Draw pie chart
  drawLibPie(userRom, cLibRom, fLibRom);
}

function drawLibPie(userRom, cLibRom, fLibRom) {
  const canvas = document.getElementById("libPieChart");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(cx, cy) - 20;

  const total = userRom + cLibRom + fLibRom;
  if (total === 0) return;

  const slices = [
    { value: userRom, color: "#116d5c" },
    { value: cLibRom, color: "#ce6f33" },
    { value: fLibRom, color: "#26a69a" },
  ];

  ctx.clearRect(0, 0, w, h);
  let startAngle = -Math.PI / 2;

  for (const s of slices) {
    const sliceAngle = (s.value / total) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, startAngle, startAngle + sliceAngle);
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    startAngle += sliceAngle;
  }

  // Center hole (donut)
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, 2 * Math.PI);
  ctx.fillStyle = "#fdfcf9";
  ctx.fill();

  // Center text
  ctx.fillStyle = "#1f241f";
  ctx.font = "bold 24px Verdana";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fmtBytes(total), cx, cy - 10);
  ctx.font = "14px Verdana";
  ctx.fillStyle = "#5d655d";
  ctx.fillText("总 ROM", cx, cy + 16);
}
```

- [ ] **Step 4: Commit**

```bash
git add app.js styles.css
git commit -m "feat: render library analysis panel with pie chart and comparison cards"
```

---

### Task 7: 解析模块依赖数据

**Files:**
- Modify: `app.js`

- [ ] **Step 1: 扩展 state 对象，添加 dependencies 字段**

在 `app.js` 的 state 对象中，`library: null,` 之后添加：

```js
  dependencies: null,
```

- [ ] **Step 2: 在 parseMap 中添加模块依赖解析逻辑**

在 `parseMap` 函数中，`return` 语句之前（library 代码块之后、return 之前）添加：

```js
  // --- Parse 6: Section Cross References ---
  const edges = {};
  let inCrossRef = false;

  for (const line of lines) {
    if (/^Section Cross References\s*$/i.test(line)) {
      inCrossRef = true;
      continue;
    }
    if (inCrossRef && /^={5,}/.test(line)) {
      inCrossRef = false;
      continue;
    }
    if (!inCrossRef) continue;

    // Match: source.o(...) refers to target.o(...) for symbol
    const mRef = line.match(/\s+(\S+\.o)\s*\([^)]*\)\s+refers to\s+(\S+\.o)\s*\([^)]*\)\s+for\s+(\S+)/i);
    if (mRef) {
      const source = mRef[1];
      const target = mRef[2];
      const symbol = mRef[3];

      // Skip self-references
      if (source === target) continue;

      const key = source + "→" + target;
      if (!edges[key]) {
        edges[key] = { source, target, count: 0, symbols: [] };
      }
      edges[key].count++;
      if (edges[key].symbols.length < 5) {
        edges[key].symbols.push(symbol);
      }
    }
  }

  // Build byModule map
  const byModule = {};
  const edgeList = Object.values(edges);
  for (const e of edgeList) {
    // source depends on target
    if (!byModule[e.source]) {
      byModule[e.source] = { dependsOn: {}, dependedBy: {} };
    }
    if (!byModule[e.target]) {
      byModule[e.target] = { dependsOn: {}, dependedBy: {} };
    }
    byModule[e.source].dependsOn[e.target] = (byModule[e.source].dependsOn[e.target] || 0) + e.count;
    byModule[e.target].dependedBy[e.source] = (byModule[e.target].dependedBy[e.source] || 0) + e.count;
  }

  // Sort module names
  const moduleNames = Object.keys(byModule).sort();

  const dependencies = {
    edges: edgeList,
    byModule,
    moduleNames,
  };
```

然后修改 return 语句：

```js
  return { summary, regions, objects, symbols, removedUnused, library, dependencies };
```

- [ ] **Step 3: 在 loadMapText 中保存 dependencies**

在 `state.library = parsed.library;` 之后添加：

```js
    state.dependencies = parsed.dependencies;
```

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: parse section cross references for module dependency analysis"
```

---

### Task 8: 渲染模块依赖面板

**Files:**
- Modify: `app.js`, `styles.css`

- [ ] **Step 1: 在 styles.css 末尾添加依赖面板样式**

```css
/* ── Dependency Panel ── */

.dep-filters {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  align-items: center;
  flex-wrap: wrap;
}

.dep-filters .dep-sort-btn {
  padding: 6px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
  font-family: var(--font-body);
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}

.dep-filters .dep-sort-btn.active {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
}

.dep-layout {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}

.dep-list-section {
  flex: 1;
  min-width: 300px;
}

.dep-detail-section {
  flex: 1;
  min-width: 300px;
}

.dep-list {
  max-height: 50vh;
  overflow-y: auto;
}

.dep-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  margin-bottom: 4px;
  cursor: pointer;
  background: #fff;
  transition: background 0.15s ease;
}

.dep-item:hover {
  background: #f7faf2;
}

.dep-item.selected {
  background: #e8f5ed;
  border-color: var(--accent);
}

.dep-item-name {
  font-weight: 600;
  font-size: 13px;
  flex: 1;
}

.dep-item-badge {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 6px;
  font-weight: 600;
}

.dep-detail-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 14px;
  background: #fff;
  position: sticky;
  top: 0;
}

.dep-detail-title {
  font-size: 15px;
  font-weight: 700;
  margin: 0 0 12px;
  color: var(--accent);
}

.dep-detail-group {
  margin-bottom: 12px;
}

.dep-detail-group h4 {
  font-size: 12px;
  color: var(--muted);
  margin: 0 0 6px;
  text-transform: uppercase;
  letter-spacing: 0.3px;
}

.dep-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.dep-tag {
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: opacity 0.15s ease;
}

.dep-tag:hover {
  opacity: 0.85;
}

.dep-empty {
  text-align: center;
  padding: 40px 0;
  color: var(--muted);
  font-size: 14px;
}
```

- [ ] **Step 2: 在 app.js 中添加 renderDependency 函数**

在 `renderLibrary` 函数之后添加：

```js
let depSortBy = "dependedBy";
let depSelectedModule = null;

function renderDependency() {
  const panel = document.getElementById("dependencyPanel");
  const dep = state.dependencies;

  if (!dep || !dep.moduleNames.length) {
    panel.innerHTML = "<p class='muted'>未检测到模块交叉引用信息。</p>";
    return;
  }

  // Sort controls
  let html = `<div class="dep-filters">
    <span class="muted" style="font-size:13px">排序：</span>
    <button class="dep-sort-btn${depSortBy === "dependedBy" ? " active" : ""}" onclick="sortDep('dependedBy')">按被依赖数排序</button>
    <button class="dep-sort-btn${depSortBy === "dependsOn" ? " active" : ""}" onclick="sortDep('dependsOn')">按依赖数排序</button>
  </div>`;

  // Sort modules
  const sorted = [...dep.moduleNames].sort((a, b) => {
    const mA = dep.byModule[a];
    const mB = dep.byModule[b];
    if (depSortBy === "dependedBy") {
      return Object.keys(mB.dependedBy).length - Object.keys(mA.dependedBy).length;
    }
    return Object.keys(mB.dependsOn).length - Object.keys(mA.dependsOn).length;
  });

  // Two-column layout
  html += '<div class="dep-layout">';

  // Left: leaderboard
  html += '<div class="dep-list-section"><div class="dep-list">';
  for (const name of sorted) {
    const m = dep.byModule[name];
    const dependedByCount = Object.keys(m.dependedBy).length;
    const dependsOnCount = Object.keys(m.dependsOn).length;
    const isSelected = depSelectedModule === name;

    const badge = depSortBy === "dependedBy"
      ? `<span class="dep-item-badge" style="background:#e8f5ed;color:var(--accent)">被 ${dependedByCount} 个模块引用</span>`
      : `<span class="dep-item-badge" style="background:#fff3e6;color:var(--accent-2)">依赖 ${dependsOnCount} 个模块</span>`;

    html += `<div class="dep-item${isSelected ? " selected" : ""}" onclick="selectDepModule('${escapeHtml(name)}')">
      <span class="dep-item-name">${escapeHtml(name)}</span>
      ${badge}
    </div>`;
  }
  html += '</div></div>';

  // Right: detail
  html += '<div class="dep-detail-section">';
  html += renderDepDetail(depSelectedModule);
  html += '</div>';

  html += '</div>';

  panel.innerHTML = html;
}

function renderDepDetail(moduleName) {
  const dep = state.dependencies;
  if (!moduleName || !dep?.byModule[moduleName]) {
    return '<div class="dep-empty">点击左侧模块查看依赖详情</div>';
  }

  const m = dep.byModule[moduleName];

  let html = `<div class="dep-detail-card">
    <div class="dep-detail-title">${escapeHtml(moduleName)}</div>`;

  // "Depended by" section
  const dependedBy = Object.entries(m.dependedBy).sort((a, b) => b[1] - a[1]);
  if (dependedBy.length) {
    html += '<div class="dep-detail-group"><h4>引用此模块的模块</h4><div class="dep-tags">';
    const maxCount = dependedBy[0]?.[1] || 1;
    for (const [name, count] of dependedBy) {
      const opacity = 0.3 + (count / maxCount) * 0.7;
      html += `<span class="dep-tag" style="background:rgba(17,109,92,${opacity.toFixed(2)});color:#fff" onclick="selectDepModule('${escapeHtml(name)}')">${escapeHtml(name)} (${count})</span>`;
    }
    html += '</div></div>';
  }

  // "Depends on" section
  const dependsOn = Object.entries(m.dependsOn).sort((a, b) => b[1] - a[1]);
  if (dependsOn.length) {
    html += '<div class="dep-detail-group"><h4>此模块引用的模块</h4><div class="dep-tags">';
    const maxCount = dependsOn[0]?.[1] || 1;
    for (const [name, count] of dependsOn) {
      const opacity = 0.3 + (count / maxCount) * 0.7;
      html += `<span class="dep-tag" style="background:rgba(206,111,51,${opacity.toFixed(2)});color:#fff" onclick="selectDepModule('${escapeHtml(name)}')">${escapeHtml(name)} (${count})</span>`;
    }
    html += '</div></div>';
  }

  html += '</div>';
  return html;
}

function selectDepModule(name) {
  depSelectedModule = name;
  renderDependency();
}

function sortDep(by) {
  depSortBy = by;
  renderDependency();
}
```

- [ ] **Step 3: Commit**

```bash
git add app.js styles.css
git commit -m "feat: render module dependency panel with leaderboard and tag cloud"
```

---

### Task 9: 集成测试和收尾

**Files:**
- Modify: `app.js`

- [ ] **Step 1: 确认 renderAll 调用了所有 6 个 render 函数**

`renderAll` 应为：

```js
function renderAll() {
  renderSummary();
  renderBarChart();
  renderTable();
  renderDeadCode();
  renderLibrary();
  renderDependency();
}
```

- [ ] **Step 2: 用 reference/Solinteg_GEARM.map 手动验证**

在浏览器中打开 `index.html`，加载 `reference/Solinteg_GEARM.map`，验证：
- Tab 切换正常，淡入淡出动画生效
- 「死代码分析」面板显示排行榜，展开详情正常
- 「库文件分析」面板显示饼图、对比卡片、库成员表
- 「模块依赖」面板显示排行榜，点击模块显示详情标签云，点击标签可跳转

- [ ] **Step 3: Commit**

```bash
git add app.js
git commit -m "feat: integrate all three analysis panels with tab navigation"
```

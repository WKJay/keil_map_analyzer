const state = {
  fileName: "",
  rawText: "",
  summary: null,
  regions: [],
  objects: [],
  symbols: {},   // { "main.o": [ { execAddr, loadAddr, size, type, attr, idx, entry, section }, ... ] }
  removedUnused: null,
  library: null,
  dependencies: null,
};

const el = {
  fileInput: document.getElementById("fileInput"),
  fileInput2: document.getElementById("fileInput2"),
  fileName: document.getElementById("fileName"),
  barMessage: document.getElementById("barMessage"),
  message: document.getElementById("message"),
  summaryCards: document.getElementById("summaryCards"),
  regionCards: document.getElementById("regionCards"),
  metricSelect: document.getElementById("metricSelect"),
  topNInput: document.getElementById("topNInput"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  objectTableBody: document.getElementById("objectTableBody"),
  barChart: document.getElementById("barChart"),
  tabNav: document.getElementById("tabNav"),
  tabPanels: document.getElementById("tabPanels"),
  uploaderLanding: document.getElementById("uploaderLanding"),
  uploaderBar: document.getElementById("uploaderBar"),
  contentArea: document.getElementById("contentArea"),
};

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

function setMessage(msg, isError = false) {
  el.message.textContent = msg;
  el.message.style.color = isError ? "#b73d22" : "#5d655d";
}

function parseMap(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");

  const summary = {
    totalRO: null,
    totalRW: null,
    totalROM: null,
    grandTotals: null,
    removedUnusedSections: null,
  };

  const regions = [];
  const objects = [];

  for (const line of lines) {
    const mRO = line.match(/Total\s+RO\s+Size\s+\(Code \+ RO Data\)\s+(\d+)/i);
    if (mRO) summary.totalRO = Number(mRO[1]);

    const mRW = line.match(/Total\s+RW\s+Size\s+\(RW Data \+ ZI Data\)\s+(\d+)/i);
    if (mRW) summary.totalRW = Number(mRW[1]);

    const mROM = line.match(/Total\s+ROM Size\s+\(Code \+ RO Data \+ RW Data\)\s+(\d+)/i);
    if (mROM) summary.totalROM = Number(mROM[1]);

    const mUnused = line.match(/unused section\(s\)\s+\(total\s+(\d+)\s+bytes\)\s+removed/i);
    if (mUnused) summary.removedUnusedSections = Number(mUnused[1]);

    const mRegion = line.match(/Execution Region\s+([^\s]+)\s+\(Exec base:\s*(0x[0-9a-f]+),\s*Load base:\s*(0x[0-9a-f]+),\s*Size:\s*(0x[0-9a-f]+),\s*Max:\s*(0x[0-9a-f]+)/i);
    if (mRegion) {
      const size = parseInt(mRegion[4], 16);
      const max = parseInt(mRegion[5], 16);
      regions.push({
        name: mRegion[1],
        execBase: mRegion[2],
        loadBase: mRegion[3],
        size,
        max,
        usage: max > 0 ? (size / max) * 100 : 0,
      });
    }

    const mGrand = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+Grand Totals\s*$/);
    if (mGrand) {
      summary.grandTotals = {
        codeIncData: Number(mGrand[1]),
        incData: Number(mGrand[2]),
        ro: Number(mGrand[3]),
        rw: Number(mGrand[4]),
        zi: Number(mGrand[5]),
        debug: Number(mGrand[6]),
      };
    }
  }

  const symbols = {};
  const memberToLibrary = {};   // { "__main.o": "c_w.l", ... }

  let inExecRegion = false;
  let inSymbolTable = false;

  for (const line of lines) {
    // Detect Execution Region header
    if (/^    Execution Region\s+/i.test(line)) {
      inExecRegion = true;
      inSymbolTable = false;
      continue;
    }

    // Detect symbol table header within Execution Region
    if (inExecRegion && /Exec Addr\s+Load Addr\s+Size\s+Type\s+Attr/i.test(line)) {
      inSymbolTable = true;
      continue;
    }

    // New Execution Region header resets state — handled by the first check above
    // Empty lines are tolerated (header and data are separated by blank lines)

    if (!inSymbolTable) continue;

    // Try PAD row: addr addr size PAD
    const mPad = line.match(/^\s+(0x[0-9a-f]+)\s+(0x[0-9a-f]+)\s+(0x[0-9a-f]+)\s+PAD\s*$/i);
    if (mPad) {
      const objName = "__PAD__";
      if (!symbols[objName]) symbols[objName] = [];
      symbols[objName].push({
        execAddr: mPad[1],
        loadAddr: mPad[2],
        size: parseInt(mPad[3], 16),
        type: "PAD",
        attr: "",
        idx: 0,
        entry: false,
        section: "PAD",
        object: "",
      });
      continue;
    }

    // Try normal data row
    const mSym = line.match(
      /^\s+(0x[0-9a-f]+)\s+(0x[0-9a-f]+|COMPRESSED)\s+(0x[0-9a-f]+)\s+(Code|Data)\s+(RO|RW)\s+(\d+)\s+(.+)$/i
    );
    if (!mSym) continue;

    const rest = mSym[7].trim();
    const hasEntry = rest.startsWith("*");
    const trimmed = hasEntry ? rest.slice(1).trim() : rest;

    // Split section name and object name by 2+ spaces
    const parts = trimmed.split(/\s{2,}/);
    if (parts.length < 2) continue;

    const section = parts[0];
    // Object name might have library prefix like c_w.l(__main.o)
    let objName = parts[parts.length - 1].trim();
    // Strip library prefix: c_w.l(xxx.o) -> xxx.o
    const libMatch = objName.match(/^([a-z_]+\.l)\((.+)\)$/i);
    if (libMatch) {
      memberToLibrary[libMatch[2]] = libMatch[1];
      objName = libMatch[2];
    }

    if (!symbols[objName]) symbols[objName] = [];
    symbols[objName].push({
      execAddr: mSym[1],
      loadAddr: mSym[2],
      size: parseInt(mSym[3], 16),
      type: mSym[4],
      attr: mSym[5],
      idx: Number(mSym[6]),
      entry: hasEntry,
      section,
      object: parts[parts.length - 1].trim(),
    });
  }

  let inObjectTable = false;
  for (const line of lines) {
    if (/Object Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inObjectTable = true;
      continue;
    }

    if (inObjectTable && /^\s*-{10,}\s*$/.test(line)) {
      continue;
    }

    if (inObjectTable && /Object Totals/i.test(line)) {
      inObjectTable = false;
      continue;
    }

    if (!inObjectTable) continue;

    const mObj = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/);
    if (!mObj) continue;

    const name = mObj[7].trim();
    if (!name || name.startsWith("(")) continue;

    const row = {
      codeIncData: Number(mObj[1]),
      incData: Number(mObj[2]),
      ro: Number(mObj[3]),
      rw: Number(mObj[4]),
      zi: Number(mObj[5]),
      debug: Number(mObj[6]),
      name,
    };

    row.code = Math.max(0, row.codeIncData - row.incData);
    row.rom = row.codeIncData + row.ro + row.rw;
    row.ram = row.rw + row.zi;
    objects.push(row);
  }

  // --- Parse 4: Removing Unused input sections ---
  const removedSections = [];
  for (const line of lines) {
    const mRem = line.match(/Removing\s+(\S+?)\(([^)]+)\),\s*\((\d+)\s+bytes\)/i);
    if (mRem) {
      removedSections.push({
        object: mRem[1],
        section: mRem[2],
        size: Number(mRem[3]),
      });
    }
  }

  const removedByObject = {};
  let removedTotal = 0;
  for (const s of removedSections) {
    removedTotal += s.size;
    if (!removedByObject[s.object]) {
      removedByObject[s.object] = { total: 0, sections: [] };
    }
    removedByObject[s.object].total += s.size;
    removedByObject[s.object].sections.push({ section: s.section, size: s.size });
  }

  const removedUnused = {
    total: removedTotal,
    byObject: removedByObject,
    objectNames: Object.keys(removedByObject).sort((a, b) => removedByObject[b].total - removedByObject[a].total),
  };

  // --- Parse 5: Library Member & Library Name sections ---
  const libMembers = [];
  let inLibMember = false;

  for (const line of lines) {
    if (/Library Member Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inLibMember = true;
      continue;
    }

    if (/Library Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inLibMember = false;
      continue;
    }

    if (/^\s*-{10,}\s*$/.test(line)) continue;
    if (/Library Totals/i.test(line)) continue;
    if (/Object Totals/i.test(line)) continue;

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
    }
  }

  // Parse Object Totals and Library Totals
  let objectTotalsLine = null;
  let libTotalsLine = null;
  for (const line of lines) {
    const mObjTotals = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+Object Totals\s*$/i);
    if (mObjTotals) {
      objectTotalsLine = { codeIncData: Number(mObjTotals[1]), incData: Number(mObjTotals[2]), ro: Number(mObjTotals[3]), rw: Number(mObjTotals[4]), zi: Number(mObjTotals[5]), debug: Number(mObjTotals[6]) };
    }
    const mLibTotals = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+Library Totals\s*$/i);
    if (mLibTotals) {
      libTotalsLine = { codeIncData: Number(mLibTotals[1]), incData: Number(mLibTotals[2]), ro: Number(mLibTotals[3]), rw: Number(mLibTotals[4]), zi: Number(mLibTotals[5]), debug: Number(mLibTotals[6]) };
    }
  }

  // Build byLibrary map from Library Name section
  const byLibrary = {};
  let inLibNameSection = false;
  for (const line of lines) {
    if (/Library Name\s*$/i.test(line) && /Code \(inc\. data\)/i.test(line)) {
      inLibNameSection = true;
      continue;
    }
    if (inLibNameSection) {
      if (/^\s*-{10,}\s*$/.test(line)) continue;
      if (/Library Totals/i.test(line)) continue;
      if (/Grand Totals|ELF Image Totals|ROM Totals/i.test(line)) { inLibNameSection = false; continue; }
      const mLibName = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/);
      if (mLibName) {
        const name = mLibName[7].trim();
        if (name && name !== "Library Totals" && !name.startsWith("(")) {
          byLibrary[name] = {
            codeIncData: Number(mLibName[1]), incData: Number(mLibName[2]), ro: Number(mLibName[3]),
            rw: Number(mLibName[4]), zi: Number(mLibName[5]), debug: Number(mLibName[6]),
          };
        }
      }
    }
  }

  const library = {
    members: libMembers,
    byLibrary,
    objectTotals: objectTotalsLine,
    libraryTotals: libTotalsLine,
  };

  // --- Parse 6: Section Cross References ---
  const edges = {};
  let inCrossRef = false;

  for (const line of lines) {
    if (/^Section Cross References\s*$/i.test(line.trim())) {
      inCrossRef = true;
      continue;
    }
    if (inCrossRef && /^={5,}/.test(line.trim())) {
      inCrossRef = false;
      continue;
    }
    if (!inCrossRef) continue;

    const mRef = line.match(/\s+(\S+\.o)\s*\([^)]*\)\s+refers to\s+(\S+\.o)\s*\([^)]*\)\s+for\s+(\S+)/i);
    if (mRef) {
      const source = mRef[1];
      const target = mRef[2];
      const symbol = mRef[3];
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

  const depByModule = {};
  const edgeList = Object.values(edges);
  for (const e of edgeList) {
    if (!depByModule[e.source]) depByModule[e.source] = { dependsOn: {}, dependedBy: {} };
    if (!depByModule[e.target]) depByModule[e.target] = { dependsOn: {}, dependedBy: {} };
    depByModule[e.source].dependsOn[e.target] = (depByModule[e.source].dependsOn[e.target] || 0) + e.count;
    depByModule[e.target].dependedBy[e.source] = (depByModule[e.target].dependedBy[e.source] || 0) + e.count;
  }

  const moduleNames = Object.keys(depByModule).sort();

  const dependencies = {
    edges: edgeList,
    byModule: depByModule,
    moduleNames,
  };

  return { summary, regions, objects, symbols, removedUnused, library, dependencies, memberToLibrary };
}

function fmtBytes(value) {
  if (value == null || Number.isNaN(value)) return "-";
  if (value < 1024) return `${value} B`;
  return `${(value / 1024).toFixed(2)} KB`;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderSummary() {
  const s = state.summary || {};
  const cards = [
    { key: "Total RO", value: s.totalRO, type: "bytes" },
    { key: "Total RW", value: s.totalRW, type: "bytes" },
    { key: "Total ROM", value: s.totalROM, type: "bytes" },
    { key: "Removed Unused", value: s.removedUnusedSections, type: "bytes" },
    { key: "Objects", value: state.objects.length, type: "count" },
    { key: "Regions", value: state.regions.length, type: "count" },
  ];

  el.summaryCards.innerHTML = cards
    .map(
      (item) => {
        const display =
          typeof item.value === "number"
            ? item.type === "bytes"
              ? fmtBytes(item.value)
              : String(item.value)
            : "-";

        return `<div class="metric"><div class="k">${item.key}</div><div class="v">${display}</div></div>`;
      }
    )
    .join("");

  if (!state.regions.length) {
    el.regionCards.innerHTML = "<div class='muted'>未检测到 Execution Region。</div>";
    return;
  }

  el.regionCards.innerHTML = state.regions
    .map((r) => {
      const p = Math.min(100, Math.max(0, r.usage));
      return `
      <div class="region-card">
        <div><strong>${escapeHtml(r.name)}</strong></div>
        <div class="muted rc-field">Exec Base: ${r.execBase}</div>
        <div class="muted rc-field">Load Base: ${r.loadBase}</div>
        <div class="muted rc-field">Used ${fmtBytes(r.size)} / Max ${fmtBytes(r.max)}</div>
        <div class="bar rc-bar" data-pct="${p.toFixed(1)}%"><span style="width:${p.toFixed(2)}%"></span></div>
      </div>`;
    })
    .join("");
}

function getFilteredObjects() {
  const metric = el.metricSelect.value;
  const topN = Math.max(5, Math.min(100, Number(el.topNInput.value) || 20));

  const arr = state.objects
    .slice()
    .sort((a, b) => (b[metric] || 0) - (a[metric] || 0))
    .slice(0, topN);

  return { arr, metric };
}

function renderBarChart() {
  const { arr, metric } = getFilteredObjects();
  const canvas = el.barChart;

  const left = 240;
  const right = 40;
  const top = 24;
  const bottom = 28;
  const dynamicHeight = Math.max(520, arr.length * 24 + top + bottom);
  if (canvas.height !== dynamicHeight) {
    canvas.height = dynamicHeight;
  }

  const ctx = canvas.getContext("2d");

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!arr.length) {
    ctx.fillStyle = "#666";
    ctx.font = "16px Verdana";
    ctx.fillText("没有可显示的数据", 24, 40);
    return;
  }

  const areaW = w - left - right;
  const rowH = Math.max(18, Math.floor((h - top - bottom) / arr.length));
  const maxVal = Math.max(...arr.map((x) => x[metric] || 0), 1);

  ctx.font = "12px Verdana";

  for (let i = 0; i < arr.length; i += 1) {
    const o = arr[i];
    const y = top + i * rowH;
    const val = o[metric] || 0;
    const bw = Math.round((val / maxVal) * areaW);

    ctx.fillStyle = i % 2 === 0 ? "#f7faf2" : "#ffffff";
    ctx.fillRect(0, y, w, rowH - 1);

    ctx.fillStyle = "#263126";
    ctx.fillText(o.name.slice(0, 30), 8, y + rowH * 0.65);

    const grad = ctx.createLinearGradient(left, 0, left + bw, 0);
    grad.addColorStop(0, "#2a8b78");
    grad.addColorStop(1, "#d87e45");
    ctx.fillStyle = grad;
    ctx.fillRect(left, y + 4, bw, rowH - 8);

    const valueText = String(val);
    const outX = left + bw + 8;
    const textWidth = ctx.measureText(valueText).width;
    const rightEdge = w - 8;

    if (outX + textWidth <= rightEdge) {
      ctx.fillStyle = "#263126";
      ctx.fillText(valueText, outX, y + rowH * 0.65);
    } else {
      const inX = Math.max(left + 6, left + bw - textWidth - 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(valueText, inX, y + rowH * 0.65);
    }
  }

  ctx.strokeStyle = "#d7ddcf";
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, h - bottom);
  ctx.stroke();
}

const SVG_CHEVRON = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">'
  + '<path d="M5 3L9 7L5 11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
  + '</svg>';

function toggleExpand(btn, objName) {
  const row = btn.closest("tr");
  const isExpanded = btn.classList.toggle("expanded");

  if (isExpanded) {
    // Insert detail rows after this row
    const syms = (state.symbols[objName] || [])
      .filter((s) => s.type !== "PAD")
      .sort((a, b) => b.size - a.size);

    const fragment = document.createDocumentFragment();
    const wrapper = document.createElement("tr");
    wrapper.className = "symbol-wrapper";
    wrapper.innerHTML = `<td colspan="11">
      <table class="symbol-table">
        <thead><tr>
          <th>Section</th><th>Exec Addr</th><th>Load Addr</th>
          <th>Size</th><th>Type</th><th>Attr</th><th>Idx</th>
        </tr></thead>
        <tbody>${syms.map((s) => `<tr>
          <td class="sym-section">${escapeHtml(s.section)}</td>
          <td>${s.execAddr}</td>
          <td>${s.loadAddr}</td>
          <td>${s.size}</td>
          <td>${s.type}</td>
          <td>${s.attr}</td>
          <td>${s.idx}</td>
        </tr>`).join("")}</tbody>
      </table>
    </td>`;
    fragment.appendChild(wrapper);
    row.after(fragment);
  } else {
    // Remove detail rows
    const next = row.nextElementSibling;
    if (next && next.classList.contains("symbol-wrapper")) {
      next.remove();
    }
  }
}

function renderTable() {
  const metric = el.metricSelect.value;

  const arr = state.objects
    .slice()
    .sort((a, b) => (b[metric] || 0) - (a[metric] || 0));

  el.objectTableBody.innerHTML = arr
    .map((o) => {
      const syms = state.symbols[o.name] || [];
      const hasSymbols = syms.some((s) => s.type !== "PAD");
      const expandBtn = hasSymbols
        ? `<button class="expand-btn" onclick="toggleExpand(this,'${escapeHtml(o.name)}')">${SVG_CHEVRON}</button>`
        : '<span class="expand-spacer"></span>';

      return `<tr data-obj="${escapeHtml(o.name)}">
        <td class="cell-expand">${expandBtn}</td>
        <td>${escapeHtml(o.name)}</td>
        <td>${o.code}</td>
        <td>${o.codeIncData}</td>
        <td>${o.incData}</td>
        <td>${o.ro}</td>
        <td>${o.rw}</td>
        <td>${o.zi}</td>
        <td>${o.rom}</td>
        <td>${o.ram}</td>
        <td>${o.debug}</td>
      </tr>`;
    })
    .join("");
}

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

  // Max removed for bar scaling
  const maxRemoved = ru.byObject[sortedNames[0]]?.total || 1;

  // Object list with sticky header inside scroll container
  html += '<div class="dc-list">';
  html += `<div class="dc-list-header">
    <span>对象文件</span>
    <span>移除大小</span>
    <span>死代码率</span>
  </div>`;
  for (const name of sortedNames) {
    const info = ru.byObject[name];
    const rom = objRomMap[name] || 0;
    const rate = info.total / (info.total + rom);
    const ratePct = (rate * 100).toFixed(1);

    let barColor;
    if (rate > 0.6) barColor = "#e53935";
    else if (rate > 0.3) barColor = "#ff7043";
    else barColor = "#2a8b78";

    html += `<div class="dc-item">
      <div class="dc-item-row" onclick="toggleDeadCodeDetail(this)">
        <span class="dc-item-name">
          <span class="dc-item-arrow">▶</span>
          ${escapeHtml(name)}
        </span>
        <span class="dc-item-size" style="color:${barColor}">${fmtBytes(info.total)}</span>
        <div class="dc-item-bar-wrap">
          <div class="dc-item-bar"><span style="width:${ratePct}%;background:${barColor}"></span></div>
          <span class="dc-item-rate" style="color:${barColor}">${ratePct}%</span>
        </div>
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

let depSortBy = "dependedBy";
let depSelectedModule = null;

function renderDependency() {
  const panel = document.getElementById("dependencyPanel");
  const dep = state.dependencies;

  if (!dep || !dep.moduleNames.length) {
    panel.innerHTML = "<p class='muted'>未检测到模块交叉引用信息。</p>";
    return;
  }

  let html = `<div class="dep-filters">
    <span class="muted" style="font-size:13px">排序：</span>
    <button class="dep-sort-btn${depSortBy === "dependedBy" ? " active" : ""}" onclick="sortDep('dependedBy')">按被依赖数排序</button>
    <button class="dep-sort-btn${depSortBy === "dependsOn" ? " active" : ""}" onclick="sortDep('dependsOn')">按依赖数排序</button>
  </div>`;

  const sorted = [...dep.moduleNames].sort((a, b) => {
    const mA = dep.byModule[a];
    const mB = dep.byModule[b];
    if (depSortBy === "dependedBy") {
      return Object.keys(mB.dependedBy).length - Object.keys(mA.dependedBy).length;
    }
    return Object.keys(mB.dependsOn).length - Object.keys(mA.dependsOn).length;
  });

  html += '<div class="dep-layout">';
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

  html += '<div class="dep-detail-section">';
  html += renderDepDetail(depSelectedModule);
  html += '</div></div>';

  panel.innerHTML = html;
}

function renderDepDetail(moduleName) {
  const dep = state.dependencies;
  if (!moduleName || !dep?.byModule[moduleName]) {
    return '<div class="dep-empty">点击左侧模块查看依赖详情</div>';
  }

  const m = dep.byModule[moduleName];
  let html = `<div class="dep-detail-card"><div class="dep-detail-title">${escapeHtml(moduleName)}</div>`;

  const dependedBy = Object.entries(m.dependedBy).sort((a, b) => b[1] - a[1]);
  if (dependedBy.length) {
    html += '<div class="dep-detail-group"><h4>引用此模块的模块</h4><div class="dep-tags">';
    const maxCount = dependedBy[0]?.[1] || 1;
    for (const [name, count] of dependedBy) {
      const opacity = (0.3 + (count / maxCount) * 0.7).toFixed(2);
      html += `<span class="dep-tag" style="background:rgba(17,109,92,${opacity});color:#fff" onclick="selectDepModule('${escapeHtml(name)}')">${escapeHtml(name)} (${count})</span>`;
    }
    html += '</div></div>';
  }

  const dependsOn = Object.entries(m.dependsOn).sort((a, b) => b[1] - a[1]);
  if (dependsOn.length) {
    html += '<div class="dep-detail-group"><h4>此模块引用的模块</h4><div class="dep-tags">';
    const maxCount = dependsOn[0]?.[1] || 1;
    for (const [name, count] of dependsOn) {
      const opacity = (0.3 + (count / maxCount) * 0.7).toFixed(2);
      html += `<span class="dep-tag" style="background:rgba(206,111,51,${opacity});color:#fff" onclick="selectDepModule('${escapeHtml(name)}')">${escapeHtml(name)} (${count})</span>`;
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

function renderLibrary() {
  const panel = document.getElementById("libraryPanel");
  const lib = state.library;

  if (!lib || !lib.members.length) {
    panel.innerHTML = "<p class='muted'>未检测到库文件信息。</p>";
    return;
  }

  const objTotals = lib.objectTotals || {};
  const libTotals = lib.libraryTotals || {};

  const userRom = (objTotals.codeIncData || 0) + (objTotals.ro || 0) + (objTotals.rw || 0);

  // Dynamically compute ROM for each library found in the map file
  const libColors = ["#ce6f33", "#26a69a", "#8e6bbf", "#c9a227"];
  const libEntries = [];
  for (const [name, data] of Object.entries(lib.byLibrary)) {
    libEntries.push({
      name,
      rom: data.codeIncData + data.ro + data.rw,
    });
  }
  libEntries.sort((a, b) => b.rom - a.rom);

  const totalRom = userRom + libEntries.reduce((s, l) => s + l.rom, 0);

  // Pie chart + legend
  let html = '<div class="lib-top">';
  html += `<div class="lib-pie-wrap"><canvas id="libPieChart" width="440" height="440"></canvas></div>`;
  html += '<div class="lib-legend">';
  html += `<div class="lib-legend-item">
    <div class="lib-legend-dot" style="background:#116d5c"></div>
    <span class="lib-legend-label">用户代码</span>
    <span class="lib-legend-value">${fmtBytes(userRom)} (${totalRom > 0 ? ((userRom / totalRom) * 100).toFixed(1) : 0}%)</span>
  </div>`;
  for (let i = 0; i < libEntries.length; i++) {
    const l = libEntries[i];
    const color = libColors[i % libColors.length];
    html += `<div class="lib-legend-item">
      <div class="lib-legend-dot" style="background:${color}"></div>
      <span class="lib-legend-label">${escapeHtml(l.name)}</span>
      <span class="lib-legend-value">${fmtBytes(l.rom)} (${totalRom > 0 ? ((l.rom / totalRom) * 100).toFixed(1) : 0}%)</span>
    </div>`;
  }
  html += '</div></div>';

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

  const sortedMembers = [...lib.members].sort((a, b) => b.rom - a.rom);
  html += `<div class="lib-table-wrap"><table>
    <thead><tr>
      <th>Library Member</th><th>所属库</th><th>Code</th><th>RO</th><th>RW</th><th>ZI</th><th>ROM</th><th>RAM</th>
    </tr></thead>
    <tbody>${sortedMembers.map((m) => `<tr>
      <td>${escapeHtml(m.name)}</td>
      <td>${escapeHtml(state.memberToLibrary[m.name] || "-")}</td>
      <td>${m.code}</td>
      <td>${m.ro}</td>
      <td>${m.rw}</td>
      <td>${m.zi}</td>
      <td>${m.rom}</td>
      <td>${m.ram}</td>
    </tr>`).join("")}</tbody>
  </table></div>`;

  panel.innerHTML = html;
  drawLibPie(userRom, libEntries, libColors);
}

function drawLibPie(userRom, libEntries, libColors) {
  const canvas = document.getElementById("libPieChart");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(cx, cy) - 20;

  const slices = [
    { value: userRom, color: "#116d5c" },
    ...libEntries.map((l, i) => ({ value: l.rom, color: libColors[i % libColors.length] })),
  ];

  const total = slices.reduce((s, sl) => s + sl.value, 0);
  if (total === 0) return;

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

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, 2 * Math.PI);
  ctx.fillStyle = "#fdfcf9";
  ctx.fill();

  ctx.fillStyle = "#1f241f";
  ctx.font = "bold 24px Verdana";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fmtBytes(total), cx, cy - 10);
  ctx.font = "14px Verdana";
  ctx.fillStyle = "#5d655d";
  ctx.fillText("总 ROM", cx, cy + 16);
}

/* ── Search Modal (Ctrl+K) ── */

const searchOverlay = document.getElementById("searchOverlay");
const searchModalInput = document.getElementById("searchModalInput");
const searchResults = document.getElementById("searchResults");
const searchEmpty = document.getElementById("searchEmpty");

function clearHighlights() {
  document.querySelectorAll(".highlight").forEach((e) => e.classList.remove("highlight"));
}

function openSearch() {
  if (!state.objects.length) return;
  searchOverlay.style.display = "flex";
  searchModalInput.value = "";
  searchResults.innerHTML = "";
  searchEmpty.style.display = "none";
  searchModalInput.focus();
}

function closeSearch() {
  searchOverlay.style.display = "none";
}

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); openSearch(); }
  if (e.key === "Escape") closeSearch();
});

document.getElementById("searchTrigger").addEventListener("click", openSearch);

searchOverlay.addEventListener("click", (e) => {
  if (e.target === searchOverlay) closeSearch();
});

let modalTimer = null;
searchModalInput.addEventListener("input", () => {
  clearTimeout(modalTimer);
  const kw = searchModalInput.value.trim();
  if (!kw) { searchResults.innerHTML = ""; searchEmpty.style.display = "none"; return; }
  modalTimer = setTimeout(() => buildResults(kw), 150);
});

searchModalInput.addEventListener("keydown", (e) => {
  const items = searchResults.querySelectorAll("li");
  if (!items.length) return;
  let idx = [...items].findIndex((li) => li.classList.contains("active"));

  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (idx >= 0) items[idx].classList.remove("active");
    idx = idx < items.length - 1 ? idx + 1 : 0;
    items[idx].classList.add("active");
    items[idx].scrollIntoView({ block: "nearest" });
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    if (idx >= 0) items[idx].classList.remove("active");
    idx = idx > 0 ? idx - 1 : items.length - 1;
    items[idx].classList.add("active");
    items[idx].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    e.preventDefault();
    const target = idx >= 0 ? items[idx] : items[0];
    if (target) target.click();
  }
});

function buildResults(keyword) {
  const kw = keyword.toLowerCase();
  const results = [];

  // Object matches
  for (const o of state.objects) {
    if (o.name.toLowerCase().includes(kw)) {
      results.push({ type: "object", name: o.name });
    }
    if (results.length >= 50) break;
  }

  // Symbol matches
  if (results.length < 50) {
    const seen = new Set();
    for (const [objName, syms] of Object.entries(state.symbols)) {
      for (const s of syms) {
        if (s.type === "PAD") continue;
        if (s.section.toLowerCase().includes(kw)) {
          const key = objName + ":" + s.section;
          if (!seen.has(key)) {
            seen.add(key);
            results.push({ type: "symbol", name: s.section, parent: objName });
          }
        }
        if (results.length >= 50) break;
      }
      if (results.length >= 50) break;
    }
  }

  searchResults.innerHTML = "";
  if (!results.length) {
    searchEmpty.style.display = "block";
    return;
  }
  searchEmpty.style.display = "none";

  searchResults.innerHTML = results.map((r, i) => {
    const tag = r.type === "object"
      ? `<span class="sr-tag obj">对象</span>`
      : `<span class="sr-tag sym">符号</span>`;
    const parent = r.parent ? `<span class="sr-parent">${escapeHtml(r.parent)}</span>` : "";
    return `<li data-type="${r.type}" data-obj="${escapeHtml(r.type === "object" ? r.name : r.parent)}"${r.type === "symbol" ? ` data-section="${escapeHtml(r.name)}"` : ""} class="${i === 0 ? "active" : ""}">${tag}<span class="sr-name">${escapeHtml(r.name)}</span>${parent}</li>`;
  }).join("");

  searchResults.querySelectorAll("li").forEach((li) => {
    li.addEventListener("click", () => {
      jumpTo(li.dataset.type, li.dataset.obj, li.dataset.section || null);
    });
  });
}

function jumpTo(type, objName, section) {
  closeSearch();
  switchTab("overview");

  clearHighlights();

  const parentRow = el.objectTableBody.querySelector(`tr[data-obj="${CSS.escape(objName)}"]`);
  if (!parentRow) return;

  if (type === "symbol" && section) {
    const btn = parentRow.querySelector(".expand-btn");
    if (btn && !btn.classList.contains("expanded")) {
      toggleExpand(btn, objName);
    }

    const wrapper = parentRow.nextElementSibling;
    if (wrapper && wrapper.classList.contains("symbol-wrapper")) {
      const sectionRows = wrapper.querySelectorAll(".symbol-table tbody tr");
      for (const sRow of sectionRows) {
        const sectionCell = sRow.querySelector(".sym-section");
        if (sectionCell && sectionCell.textContent === section) {
          sRow.classList.add("highlight");
          sRow.scrollIntoView({ block: "center", behavior: "smooth" });
          return;
        }
      }
    }
  }

  parentRow.classList.add("highlight");
  parentRow.scrollIntoView({ block: "center", behavior: "smooth" });
}

function renderAll() {
  renderSummary();
  renderBarChart();
  renderTable();
  renderDeadCode();
  renderLibrary();
  renderDependency();
}

function loadMapText(text, fileName) {
  try {
    const parsed = parseMap(text);
    state.rawText = text;
    state.fileName = fileName;
    state.summary = parsed.summary;
    state.regions = parsed.regions;
    state.objects = parsed.objects;
    state.symbols = parsed.symbols;
    state.removedUnused = parsed.removedUnused;
    state.library = parsed.library;
    state.dependencies = parsed.dependencies;
    state.memberToLibrary = parsed.memberToLibrary;

    // Switch from landing to working mode
    el.uploaderLanding.style.display = "none";
    el.uploaderBar.style.display = "flex";
    el.contentArea.style.display = "block";

    el.fileName.textContent = fileName;

    if (!state.objects.length) {
      el.barMessage.textContent = "未解析到对象级内存表，请确认格式。";
      el.barMessage.style.color = "#b73d22";
    } else {
      el.barMessage.textContent = `解析完成：${state.objects.length} 个对象，${state.regions.length} 个执行区`;
      el.barMessage.style.color = "#5d655d";
    }

    switchTab("overview");
    renderAll();
  } catch (err) {
    console.error(err);
    el.barMessage.textContent = `解析失败: ${err.message}`;
    el.barMessage.style.color = "#b73d22";
  }
}

function exportCsv() {
  const { arr } = getFilteredObjects();
  if (!arr.length) {
    setMessage("没有可导出的数据。", true);
    return;
  }

  const header = ["Object", "Code", "Code(inc.data)", "inc.data", "RO", "RW", "ZI", "ROM", "RAM", "Debug"];
  const rows = arr.map((o) => [o.name, o.code, o.codeIncData, o.incData, o.ro, o.rw, o.zi, o.rom, o.ram, o.debug]);
  const csv = [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `keil_map_top_${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  setMessage("CSV 导出完成。");
}

function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => loadMapText(String(reader.result || ""), file.name);
  reader.readAsText(file, "utf-8");
}

el.fileInput.addEventListener("change", (e) => handleFile(e.target.files?.[0]));
el.fileInput2.addEventListener("change", (e) => handleFile(e.target.files?.[0]));

// Drag & drop on landing area
el.uploaderLanding.addEventListener("dragover", (e) => {
  e.preventDefault();
  el.uploaderLanding.classList.add("drag-over");
});
el.uploaderLanding.addEventListener("dragleave", () => {
  el.uploaderLanding.classList.remove("drag-over");
});
el.uploaderLanding.addEventListener("drop", (e) => {
  e.preventDefault();
  el.uploaderLanding.classList.remove("drag-over");
  handleFile(e.dataTransfer.files?.[0]);
});

// Click landing area to trigger file input (unless clicking the button itself)
el.uploaderLanding.addEventListener("click", (e) => {
  if (e.target.closest("label")) return;
  el.fileInput.click();
});

el.metricSelect.addEventListener("change", renderAll);
el.topNInput.addEventListener("change", renderAll);
el.exportCsvBtn.addEventListener("click", exportCsv);

renderAll();

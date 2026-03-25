const state = {
  fileName: "",
  rawText: "",
  summary: null,
  regions: [],
  objects: [],
};

const el = {
  fileInput: document.getElementById("fileInput"),
  fileName: document.getElementById("fileName"),
  message: document.getElementById("message"),
  summaryCards: document.getElementById("summaryCards"),
  regionCards: document.getElementById("regionCards"),
  metricSelect: document.getElementById("metricSelect"),
  topNInput: document.getElementById("topNInput"),
  searchInput: document.getElementById("searchInput"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  objectTableBody: document.getElementById("objectTableBody"),
  barChart: document.getElementById("barChart"),
};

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

  return { summary, regions, objects };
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
        <div class="muted">Exec Base ${r.execBase}, Load Base ${r.loadBase}</div>
        <div class="muted">Used ${fmtBytes(r.size)} / Max ${fmtBytes(r.max)} (${p.toFixed(2)}%)</div>
        <div class="bar"><span style="width:${p.toFixed(2)}%"></span></div>
      </div>`;
    })
    .join("");
}

function getFilteredObjects() {
  const metric = el.metricSelect.value;
  const topN = Math.max(5, Math.min(100, Number(el.topNInput.value) || 20));
  const keyword = el.searchInput.value.trim().toLowerCase();

  const arr = state.objects
    .filter((o) => (keyword ? o.name.toLowerCase().includes(keyword) : true))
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

function renderTable() {
  const { arr } = getFilteredObjects();

  el.objectTableBody.innerHTML = arr
    .map(
      (o) => `
      <tr>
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
      </tr>`
    )
    .join("");
}

function renderAll() {
  renderSummary();
  renderBarChart();
  renderTable();
}

function loadMapText(text, fileName) {
  try {
    const parsed = parseMap(text);
    state.rawText = text;
    state.fileName = fileName;
    state.summary = parsed.summary;
    state.regions = parsed.regions;
    state.objects = parsed.objects;

    el.fileName.textContent = fileName;

    if (!state.objects.length) {
      setMessage("已读取文件，但未解析到对象级内存表。请确认 map 文件格式。", true);
    } else {
      setMessage(`解析完成：${state.objects.length} 个对象，${state.regions.length} 个执行区。`);
    }

    renderAll();
  } catch (err) {
    console.error(err);
    setMessage(`解析失败: ${err.message}`, true);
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

el.fileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => loadMapText(String(reader.result || ""), file.name);
  reader.readAsText(file, "utf-8");
});

el.metricSelect.addEventListener("change", renderAll);
el.topNInput.addEventListener("change", renderAll);
el.searchInput.addEventListener("input", renderAll);
el.exportCsvBtn.addEventListener("click", exportCsv);

setMessage("请选择 map 文件开始分析。");
renderAll();

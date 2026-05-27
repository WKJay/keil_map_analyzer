/**
 * 构建脚本：将 HTML/CSS/JS 压缩后内联为单个发布文件（仅压缩，不混淆）
 *
 * 用法: node build.js
 * 输出: dist/index.html
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");

// 1. 安装依赖（如未安装）
const NM = path.join(ROOT, "node_modules");
if (!fs.existsSync(NM)) {
  console.log("安装构建依赖...");
  execSync("npm install --no-save terser clean-css", {
    cwd: ROOT,
    stdio: "inherit",
  });
}

const { minify: terserMinify } = require("terser");
const CleanCSS = require("clean-css");

async function build() {
  // 读取源文件
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  const js = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

  // 读取 favicon 转 base64
  const icoBuf = fs.readFileSync(path.join(ROOT, "favicon.ico"));
  const icoB64 = "data:image/x-icon;base64," + icoBuf.toString("base64");

  // 压缩 CSS
  console.log("压缩 CSS...");
  const cssResult = new CleanCSS({ level: 2 }).minify(css);
  const minCss = cssResult.styles;
  console.log(`  CSS: ${css.length} → ${minCss.length} bytes (${Math.round((1 - minCss.length / css.length) * 100)}%)`);

  // 压缩 JS（保留函数名，去掉空格换行）
  console.log("压缩 JS...");
  const jsResult = await terserMinify(js, {
    compress: { drop_console: false, passes: 2 },
    mangle: false,
    format: { comments: false },
  });
  const minJs = jsResult.code;
  console.log(`  JS:  ${js.length} → ${minJs.length} bytes (${Math.round((1 - minJs.length / js.length) * 100)}%)`);

  // 替换 HTML：内联 CSS 和 JS，favicon 转 base64
  let output = html
    .replace(/<link rel="icon" href="favicon\.ico" \/>/, `<link rel="icon" href="${icoB64}" />`)
    .replace(/<link rel="stylesheet" href="styles\.css" \/>/, `<style>${minCss}</style>`)
    .replace(/<script src="app\.js"><\/script>/, `<script>${minJs}</script>`);

  // 移除 HTML 注释
  output = output.replace(/<!--[\s\S]*?-->/g, "");

  // 压缩 HTML 标签间空白（只处理 <script>/<style> 外部的部分）
  const parts = output.split(/(<script[\s>][\s\S]*?<\/script>|<style[\s>][\s\S]*?<\/style>)/i);
  output = parts.map((part, i) => {
    // 奇数索引是 script/style 块，不处理
    if (i % 2 === 1) return part;
    // 偶数索引是 HTML，压缩标签间空白
    return part.replace(/>\s+</g, "><").replace(/\n\s*/g, "");
  }).join("");

  // 输出
  if (!fs.existsSync(DIST)) fs.mkdirSync(DIST);
  const outPath = path.join(DIST, "index.html");
  fs.writeFileSync(outPath, output, "utf8");

  const origSize = html.length + css.length + js.length + icoBuf.length;
  const newSize = Buffer.byteLength(output, "utf8");
  console.log(`\n完成!`);
  console.log(`  原始总大小: ${(origSize / 1024).toFixed(1)} KB`);
  console.log(`  输出大小:   ${(newSize / 1024).toFixed(1)} KB (${Math.round((1 - newSize / origSize) * 100)}%)`);
  console.log(`  输出路径:   ${outPath}`);

  // Gzip 压缩
  const zlib = require("zlib");
  const gzBuf = zlib.gzipSync(output, { level: 9 });
  const gzPath = path.join(DIST, "index.html.gz");
  fs.writeFileSync(gzPath, gzBuf);
  console.log(`  Gzip:       ${(gzBuf.length / 1024).toFixed(1)} KB (传输大小)`);
}

build().catch((err) => {
  console.error("构建失败:", err);
  process.exit(1);
});

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = path.resolve(import.meta.dirname, '..');
const webDistDir = path.join(rootDir, 'mobile', 'dist');
const backendPublicDir = path.join(rootDir, 'backend', 'public');

function createPngBuffer(size) {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const cx = width / 2;
  const cy = height / 2;
  const rOuter = width * 0.42;
  const rInner = width * 0.22;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      let r = 15;
      let g = 23;
      let b = 42;
      const a = 255;

      if (dist <= rOuter) {
        const t = (x + y) / (width + height);
        r = Math.round(59 + t * (139 - 59));
        g = Math.round(130 + t * (92 - 130));
        b = 246;
      }

      if (dist <= rInner) {
        r = 248;
        g = 250;
        b = 252;
      }

      if (dist <= rInner * 0.45) {
        r = 59;
        g = 130;
        b = 246;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (!fs.existsSync(webDistDir)) {
  console.error('❌ Không tìm thấy mobile/dist. Hãy chạy "npx expo export --platform web" trong thư mục mobile trước.');
  process.exit(1);
}

fs.rmSync(backendPublicDir, { recursive: true, force: true });
copyDir(webDistDir, backendPublicDir);

fs.writeFileSync(path.join(backendPublicDir, 'apple-touch-icon.png'), createPngBuffer(180));
fs.writeFileSync(path.join(backendPublicDir, 'icon-192.png'), createPngBuffer(192));
fs.writeFileSync(path.join(backendPublicDir, 'icon-512.png'), createPngBuffer(512));

const manifest = {
  name: 'Tin Tức AI — Báo cáo Thông minh',
  short_name: 'Tin Tức AI',
  description: 'Tổng hợp tin tức trong nước & quốc tế, dịch tiếng Việt và báo cáo AI theo chủ đề',
  start_url: '/',
  display: 'standalone',
  background_color: '#0B1120',
  theme_color: '#0B1120',
  orientation: 'portrait',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
};
fs.writeFileSync(path.join(backendPublicDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

const indexHtmlPath = path.join(backendPublicDir, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  let html = fs.readFileSync(indexHtmlPath, 'utf8');
  const pwaHeadTags = `
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Tin Tức AI" />
    <meta name="theme-color" content="#0B1120" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  `;
  if (!html.includes('apple-mobile-web-app-capable')) {
    html = html.replace('</head>', `${pwaHeadTags}\n</head>`);
  }
  html = html.replace(/<title>.*?<\/title>/i, '<title>Tin Tức AI</title>');
  fs.writeFileSync(indexHtmlPath, html, 'utf8');
}

console.log('✅ Đã đóng gói PWA (iOS & Android) vào backend/public thành công!');

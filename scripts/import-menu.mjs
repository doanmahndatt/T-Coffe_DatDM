#!/usr/bin/env node
/**
 * One-time import of the shop's real menu (D-05/D-06/D-07) from infra/initial-menu into a running
 * T-Coffee (local, staging or production). Runs on the PO's machine: the real menu and photos are
 * never committed (public repo).
 *
 * It logs in as OWNER and calls the same API as the web screens, so every row is audited
 * (INV-06) and every check of O-02…O-05 applies. The server import is one transaction: any error →
 * nothing written. Photos are uploaded first (content-addressed, so re-running is harmless).
 *
 *   pnpm menu:import --url https://staging.t-coffe.io.vn --dry-run
 *   pnpm menu:import --url https://staging.t-coffe.io.vn
 *   pnpm menu:import --url http://localhost:3000 --dir infra/initial-menu/mau --dry-run
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_PRICE = 10_000_000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
};

// ── Arguments ────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const out = { url: null, dir: null, pics: null, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--url') out.url = argv[++i];
    else if (a === '--dir') out.dir = argv[++i];
    else if (a === '--pics') out.pics = argv[++i];
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a !== '--') throw new Error(`Tham số lạ: ${a}`);
  }
  return out;
}

// ── CSV ──────────────────────────────────────────────────────────────────────

/** RFC 4180-ish: quoted fields, "" escapes, CRLF/LF, UTF-8 BOM. Delimiter from the header line. */
export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // BOM from "CSV UTF-8" in Excel
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delim =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else {
        if (c === '\n') line++;
        field += c;
      }
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delim) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push({ line: rowLine, cells: row });
      row = [];
      field = '';
      line++;
      rowLine = line;
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push({ line: rowLine, cells: row });
  }
  return rows.filter((r) => r.cells.some((c) => c.trim() !== ''));
}

class Problems {
  list = [];
  add(file, line, msg) {
    this.list.push(`${file}${line ? ` dòng ${line}` : ''}: ${msg}`);
  }
}

/** Reads a CSV into objects keyed by header; checks the required columns are present. */
function readTable(dir, file, columns, problems, { optional = false } = {}) {
  const full = path.join(dir, file);
  if (!existsSync(full)) {
    if (!optional) problems.add(file, null, 'không tìm thấy file.');
    return [];
  }
  const rows = parseCsv(readFileSync(full, 'utf8'));
  if (rows.length === 0) {
    if (!optional) problems.add(file, null, 'file trống.');
    return [];
  }
  const header = rows[0].cells.map((h) => h.trim().toLowerCase());
  const missing = columns.filter((c) => !header.includes(c));
  if (missing.length) {
    problems.add(
      file,
      1,
      `thiếu cột ${missing.join(', ')}. Dòng đầu phải là: ${columns.join(',')}`,
    );
    return [];
  }
  return rows.slice(1).map((r) => {
    const o = { line: r.line };
    for (const c of columns) o[c] = (r.cells[header.indexOf(c)] ?? '').trim().replace(/\s+/g, ' ');
    return o;
  });
}

/** Same rules as the server's parseVnd: digits, optionally grouped by . or , in threes. */
export function parseVnd(raw) {
  const s = raw.replace(/\s/g, '');
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(s)) return null;
  const n = Number(s.replace(/[.,]/g, ''));
  return Number.isSafeInteger(n) && n <= MAX_PRICE ? n : null;
}

const flag = (v) => /^(x|có|co|yes|y|1|true)$/i.test(v);
const key = (s) => s.toLocaleLowerCase('vi');

// ── Build the import payload ─────────────────────────────────────────────────

export function buildPayload(dir, picsDir) {
  const p = new Problems();
  const cats = readTable(dir, 'danh-muc.csv', ['ten_danh_muc'], p);
  const mon = readTable(
    dir,
    'mon.csv',
    ['danh_muc', 'ten_mon', 'mo_ta', 'size', 'gia', 'anh', 'nen_thu'],
    p,
  );
  const top = readTable(
    dir,
    'topping.csv',
    ['nhom', 'bat_buoc', 'chon_toi_thieu', 'chon_toi_da', 'ten', 'gia_cong_them'],
    p,
    {
      optional: true,
    },
  );
  const gan = readTable(dir, 'gan-topping.csv', ['danh_muc', 'ten_mon', 'nhom'], p, {
    optional: true,
  });

  const categories = new Map();
  for (const r of cats) {
    if (!r.ten_danh_muc) p.add('danh-muc.csv', r.line, 'thiếu tên danh mục.');
    else if (categories.has(key(r.ten_danh_muc)))
      p.add('danh-muc.csv', r.line, `danh mục "${r.ten_danh_muc}" bị lặp.`);
    else categories.set(key(r.ten_danh_muc), r.ten_danh_muc);
  }

  const products = new Map();
  let last = null;
  for (const r of mon) {
    const at = (m) => p.add('mon.csv', r.line, m);
    if (!r.ten_mon) {
      at('thiếu tên món.');
      continue;
    }
    const k = key(r.ten_mon);
    const category = categories.get(key(r.danh_muc));
    if (!category) at(`danh mục "${r.danh_muc}" không có trong danh-muc.csv.`);
    const price = parseVnd(r.gia);
    if (price === null)
      at(`giá "${r.gia}" không hợp lệ: ghi số nguyên đồng như 29000 hoặc 29.000, không ghi 29k.`);

    let prod = products.get(k);
    if (prod && last !== k)
      at(`món "${r.ten_mon}" đã có ở dòng ${prod.line}; các size của một món phải nằm liền nhau.`);
    if (!prod) {
      prod = {
        line: r.line,
        category: category ?? r.danh_muc,
        name: r.ten_mon,
        description: r.mo_ta || null,
        isFeatured: flag(r.nen_thu),
        image: r.anh || null,
        variants: [],
      };
      products.set(k, prod);
    } else if (category && key(prod.category) !== key(category))
      at(`món "${r.ten_mon}" nằm ở hai danh mục khác nhau.`);
    last = k;

    const size = r.size || null;
    if (prod.variants.some((v) => (v.name === null) !== (size === null)))
      at(`món "${r.ten_mon}" vừa có dòng để trống size vừa có dòng ghi size.`);
    else if (prod.variants.some((v) => v.name !== null && key(v.name) === key(size ?? '')))
      at(`size "${size}" của món "${r.ten_mon}" bị lặp.`);
    if (price !== null) prod.variants.push({ name: size, price });
  }
  if (cats.length && mon.length === 0) p.add('mon.csv', null, 'chưa có món nào.');

  const groups = new Map();
  let lastGroup = null;
  for (const r of top) {
    const at = (m) => p.add('topping.csv', r.line, m);
    if (!r.nhom) {
      at('thiếu tên nhóm.');
      continue;
    }
    const k = key(r.nhom);
    let g = groups.get(k);
    if (g && lastGroup !== k)
      at(`nhóm "${r.nhom}" đã có ở dòng ${g.line}; các dòng cùng nhóm phải nằm liền nhau.`);
    if (!g) {
      const isRequired = flag(r.bat_buoc);
      const min = r.chon_toi_thieu === '' ? (isRequired ? 1 : 0) : Number(r.chon_toi_thieu);
      const max = r.chon_toi_da === '' ? 1 : Number(r.chon_toi_da);
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < 1)
        at('chon_toi_thieu từ 0, chon_toi_da từ 1, ghi số nguyên.');
      else if (min > max) at('chon_toi_thieu lớn hơn chon_toi_da.');
      else if (isRequired && min < 1) at('nhóm bắt buộc phải có chon_toi_thieu ít nhất 1.');
      else if (!isRequired && min > 0)
        at('nhóm không bắt buộc thì chon_toi_thieu là 0 (hoặc đánh x ở bat_buoc).');
      g = { line: r.line, name: r.nhom, isRequired, minSelect: min, maxSelect: max, modifiers: [] };
      groups.set(k, g);
    } else if (r.bat_buoc || r.chon_toi_thieu || r.chon_toi_da) {
      at(
        `bat_buoc / chon_toi_thieu / chon_toi_da chỉ ghi ở dòng đầu của nhóm "${r.nhom}" (dòng ${g.line}).`,
      );
    }
    lastGroup = k;
    if (!r.ten) {
      at('thiếu tên tùy chọn.');
      continue;
    }
    const priceDelta = r.gia_cong_them === '' ? 0 : parseVnd(r.gia_cong_them);
    if (priceDelta === null) at(`giá cộng thêm "${r.gia_cong_them}" không hợp lệ.`);
    else if (g.modifiers.some((m) => key(m.name) === key(r.ten)))
      at(`tùy chọn "${r.ten}" bị lặp trong nhóm "${r.nhom}".`);
    else g.modifiers.push({ name: r.ten, priceDelta });
  }

  const links = new Map(); // product key → group names in order
  for (const r of gan) {
    const at = (m) => p.add('gan-topping.csv', r.line, m);
    const g = groups.get(key(r.nhom));
    if (!g) {
      at(`nhóm "${r.nhom}" không có trong topping.csv.`);
      continue;
    }
    let targets;
    if (r.ten_mon) {
      const prod = products.get(key(r.ten_mon));
      if (!prod) {
        at(`món "${r.ten_mon}" không có trong mon.csv.`);
        continue;
      }
      if (r.danh_muc && key(r.danh_muc) !== key(prod.category)) {
        at(`món "${r.ten_mon}" thuộc danh mục "${prod.category}", không phải "${r.danh_muc}".`);
        continue;
      }
      targets = [prod];
    } else if (r.danh_muc) {
      if (!categories.has(key(r.danh_muc))) {
        at(`danh mục "${r.danh_muc}" không có trong danh-muc.csv.`);
        continue;
      }
      targets = [...products.values()].filter((x) => key(x.category) === key(r.danh_muc));
    } else {
      at('ghi danh_muc (gán cả danh mục) hoặc ten_mon (gán một món).');
      continue;
    }
    for (const t of targets) {
      const list = links.get(key(t.name)) ?? [];
      if (!list.some((n) => key(n) === key(g.name))) list.push(g.name);
      links.set(key(t.name), list);
    }
  }

  const images = new Map(); // file name → products using it
  for (const prod of products.values()) {
    if (!prod.image) continue;
    const file = path.join(picsDir, prod.image);
    const ext = path.extname(prod.image).toLowerCase();
    if (!IMAGE_TYPES[ext])
      p.add('mon.csv', prod.line, `ảnh "${prod.image}": chỉ nhận .jpg, .jpeg, .png, .webp, .heic.`);
    else if (!existsSync(file))
      p.add('mon.csv', prod.line, `không thấy ảnh "${prod.image}" trong pic-items/.`);
    else if (statSync(file).size > MAX_IMAGE_BYTES)
      p.add('mon.csv', prod.line, `ảnh "${prod.image}" lớn hơn 10 MB.`);
    else images.set(prod.image, { file, type: IMAGE_TYPES[ext] });
  }

  const payload = {
    categories: [...categories.values()].map((name) => ({ name })),
    products: [...products.values()].map((x) => ({
      category: x.category,
      name: x.name,
      description: x.description,
      isFeatured: x.isFeatured,
      image: x.image,
      variants: x.variants,
    })),
    optionGroups: [...groups.values()].map(
      ({ name, isRequired, minSelect, maxSelect, modifiers }) => ({
        name,
        isRequired,
        minSelect,
        maxSelect,
        modifiers,
      }),
    ),
    productOptionGroups: [...products.values()]
      .filter((x) => links.has(key(x.name)))
      .map((x) => ({ product: x.name, optionGroups: links.get(key(x.name)) })),
  };
  return { payload, images, problems: p.list };
}

// ── HTTP ─────────────────────────────────────────────────────────────────────

class Client {
  cookies = new Map();
  constructor(base) {
    this.base = base.replace(/\/+$/, '');
  }
  async call(pathname, { method = 'POST', json, body, type } = {}) {
    const headers = { 'Idempotency-Key': randomUUID() };
    if (this.cookies.size)
      headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    if (type) headers['Content-Type'] = type;
    const res = await fetch(this.base + pathname, {
      method,
      headers,
      body: json !== undefined ? JSON.stringify(json) : body,
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error(data?.error?.message ?? `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }
}

/**
 * Prompts on one readline with a line queue: piped input (tests, CI) can arrive before the
 * question is asked. Hidden answers (password) are not echoed on a terminal.
 */
function prompter() {
  const tty = process.stdin.isTTY === true;
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: tty });
  const lines = [];
  const waiting = [];
  let ended = false;
  rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
  rl.on('close', () => {
    ended = true;
    while (waiting.length) waiting.shift()(null);
  });
  let muted = false;
  const write = rl._writeToOutput?.bind(rl);
  if (write) rl._writeToOutput = (s) => (muted && !/^\r?\n$/.test(s) ? undefined : write(s));
  return {
    async ask(question, { hidden = false } = {}) {
      process.stdout.write(question);
      muted = hidden && tty;
      const answer = lines.length
        ? lines.shift()
        : ended
          ? null
          : await new Promise((r) => waiting.push(r));
      if (muted) process.stdout.write('\n');
      muted = false;
      if (!tty) process.stdout.write('\n');
      if (answer === null) throw new Error('Không có dữ liệu nhập.');
      return answer.trim();
    },
    close: () => rl.close(),
  };
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.url) {
    console.log(
      'Cách dùng: pnpm menu:import --url <địa chỉ hệ thống> [--dry-run] [--dir <thư mục CSV>] [--pics <thư mục ảnh>]',
    );
    console.log(
      'Mặc định đọc infra/initial-menu/menu-items và ảnh ở infra/initial-menu/pic-items.',
    );
    process.exit(args.help ? 0 : 1);
  }
  const dir = path.resolve(ROOT, args.dir ?? 'infra/initial-menu/menu-items');
  const pics = path.resolve(ROOT, args.pics ?? 'infra/initial-menu/pic-items');
  const { payload, images, problems } = buildPayload(dir, pics);
  if (problems.length) {
    console.error(`Có ${problems.length} lỗi trong file, chưa gửi gì lên hệ thống:\n`);
    for (const m of problems) console.error(`  • ${m}`);
    process.exit(1);
  }
  const variants = payload.products.reduce((n, x) => n + x.variants.length, 0);
  const modifiers = payload.optionGroups.reduce((n, g) => n + g.modifiers.length, 0);
  console.log(
    `Đọc được: ${payload.categories.length} danh mục, ${payload.products.length} món (${variants} size), ` +
      `${payload.optionGroups.length} nhóm tùy chọn (${modifiers} tùy chọn), ${images.size} ảnh.`,
  );

  const client = new Client(args.url);
  const input = prompter();
  const phone = await input.ask('SĐT chủ quán: ');
  const password = await input.ask('Mật khẩu: ', { hidden: true });
  input.close();
  const login = await client.call('/api/auth/login', { json: { phone, password } });
  if (login.account.role !== 'OWNER') throw new Error('Tài khoản này không phải chủ quán.');
  if (login.mustSetup) throw new Error('Tài khoản cần đổi mật khẩu/đặt PIN trên web trước.');

  const keys = new Map();
  if (args.dryRun) {
    console.log('Chạy thử: bỏ qua tải ảnh, hệ thống kiểm tra rồi hủy, không ghi gì.');
  } else {
    let i = 0;
    for (const [name, img] of images) {
      i++;
      process.stdout.write(`Tải ảnh ${i}/${images.size}: ${name} … `);
      const r = await client.call('/api/catalog/images', {
        body: readFileSync(img.file),
        type: img.type,
      });
      keys.set(name, r.key);
      console.log('xong');
    }
  }

  const body = {
    ...payload,
    products: payload.products.map(({ image, ...x }) =>
      image && keys.has(image) ? { ...x, imageKey: keys.get(image) } : x,
    ),
  };
  const result = await client.call(`/api/catalog/import${args.dryRun ? '?dryRun=1' : ''}`, {
    json: body,
  });
  console.log(
    args.dryRun
      ? 'Chạy thử OK, hệ thống chấp nhận dữ liệu. Chạy lại không có --dry-run để nạp thật.'
      : 'Đã nạp thực đơn.',
  );
  const sum = result?.summary;
  if (sum)
    console.log(`Hệ thống: ${sum.categories} danh mục, ${sum.products} món, ${sum.variants} size.`);
  await client.call('/api/auth/logout', { json: {} }).catch(() => undefined);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`\nKhông nạp được: ${err.message}`);
    process.exit(1);
  });
}

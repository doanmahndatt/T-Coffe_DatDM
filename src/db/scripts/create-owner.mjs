// REQ-ACC-01: the first OWNER account is created by a command on the server, never through the API.
// Runs only while there is NO active OWNER. Prompts for name, phone, password and PIN (hidden input);
// nothing is passed on the command line, so secrets never reach shell history or `docker inspect`.
//
//   Local:    pnpm db:create-owner
//   Staging:  docker compose -p tcoffee-staging --env-file infra/env/staging.env \
//               -f infra/compose.yml -f infra/compose.devhost.yml run --rm -it migrate \
//               node src/db/scripts/create-owner.mjs
//
// Plain JS (like migrate.mjs) so it runs inside the `migrate` image without a TS toolchain.
import { hash } from '@node-rs/argon2';
import postgres from 'postgres';

// Same rules as @tcoffee/be/domain/auth (normalizeVnPhone, isValidPassword, isValidPin).
function normalizeVnPhone(input) {
  const compact = input.replace(/[\s.\-()]/g, '');
  let digits;
  if (/^\+84\d+$/.test(compact)) digits = '0' + compact.slice(3);
  else if (/^84\d{9}$/.test(compact)) digits = '0' + compact.slice(2);
  else digits = compact;
  return /^0[35789]\d{8}$/.test(digits) ? digits : null;
}
const isValidPassword = (p) => [...p].length >= 8 && [...p].length <= 128;
const isValidPin = (p) => /^[0-9]{4}$/.test(p);

// ── Input: one line at a time; hidden when typing on a terminal ───────────────
const pendingLines = [];
let stdinEnded = false;
let waiter = null;
let buffer = '';
const tty = process.stdin.isTTY;

function onData(chunk) {
  for (const ch of chunk.toString('utf8')) {
    if (ch === '\u0003') {
      process.stdout.write('\n');
      process.exit(130); // Ctrl+C
    }
    if (ch === '\r' || ch === '\n') {
      if (tty && ch === '\n' && buffer === '' && pendingLines.lastWasCr) {
        pendingLines.lastWasCr = false;
        continue;
      }
      pendingLines.lastWasCr = ch === '\r';
      pendingLines.push(buffer);
      buffer = '';
      if (tty) process.stdout.write('\n');
    } else if (ch === '\u007f' || ch === '\b') {
      if (buffer) {
        buffer = [...buffer].slice(0, -1).join('');
        if (tty && !hidden) process.stdout.write('\b \b');
      }
    } else {
      buffer += ch;
      if (tty) process.stdout.write(hidden ? '' : ch);
    }
  }
  flush();
}
function flush() {
  if (waiter && (pendingLines.length || stdinEnded)) {
    const w = waiter;
    waiter = null;
    w(pendingLines.length ? pendingLines.shift() : null);
  }
}
let hidden = false;
if (tty) process.stdin.setRawMode(true);
process.stdin.on('data', onData);
process.stdin.on('end', () => {
  stdinEnded = true;
  if (buffer) {
    pendingLines.push(buffer);
    buffer = '';
  }
  flush();
});

async function ask(question, { secret = false } = {}) {
  hidden = secret;
  process.stdout.write(question);
  const line = await new Promise((resolve) => {
    waiter = resolve;
    flush();
  });
  if (line === null) throw new Error('input ended');
  return line;
}

async function askValid(question, validate, error, opts) {
  for (;;) {
    const value = await ask(question, opts);
    const ok = validate(value);
    if (ok) return ok === true ? value : ok;
    console.log(`  ✗ ${error}`);
  }
}

async function askConfirmed(label, validate, error) {
  for (;;) {
    const first = await askValid(`${label}: `, validate, error, { secret: true });
    const again = await ask(`Nhập lại ${label}: `, { secret: true });
    if (first === again) return first;
    console.log('  ✗ Hai lần nhập không khớp, nhập lại.');
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL chưa được đặt.');
  process.exit(1);
}
const sql = postgres(url, { max: 1, onnotice: () => {} });

async function activeOwnerCount(db) {
  const [{ n }] =
    await db`select count(*)::int as n from accounts where role = 'OWNER' and is_active`;
  return n;
}

try {
  if ((await activeOwnerCount(sql)) > 0) {
    console.error(
      'Đã có tài khoản OWNER đang hoạt động. Hãy đăng nhập và thêm tài khoản ở màn "Tài khoản" (O-08).',
    );
    process.exitCode = 1;
  } else {
    console.log('Tạo tài khoản OWNER đầu tiên của T-Coffee.\n');
    const fullName = await askValid(
      'Họ tên: ',
      (v) => v.trim() || false,
      'Họ tên không được để trống.',
    );
    const phone = await askValid(
      'Số điện thoại: ',
      (v) => normalizeVnPhone(v) ?? false,
      'SĐT di động Việt Nam 10 số, ví dụ 0912345678.',
    );
    const password = await askConfirmed(
      'Mật khẩu',
      isValidPassword,
      'Mật khẩu cần từ 8 ký tự trở lên.',
    );
    const pin = await askConfirmed('PIN', isValidPin, 'PIN gồm đúng 4 chữ số.');

    const [passwordHash, pinHash] = [await hash(password), await hash(pin)];
    const created = await sql.begin(async (tx) => {
      // Serialise with a concurrent run of this command.
      await tx`select pg_advisory_xact_lock(hashtext('tcoffee:create-owner'))`;
      if ((await activeOwnerCount(tx)) > 0) return null;
      const taken = await tx`select 1 from accounts where phone = ${phone}`;
      if (taken.length) return 'PHONE_TAKEN';
      const [row] = await tx`
        insert into accounts (phone, password_hash, pin_hash, full_name, role, must_change_password)
        values (${phone}, ${passwordHash}, ${pinHash}, ${fullName.trim()}, 'OWNER', false)
        returning id, phone, full_name, role, is_active`;
      // INV-06: audit in the same transaction. Actor = SYSTEM (no one is logged in).
      await tx`
        insert into audit_logs (actor_type, actor_id, action, entity_type, entity_id, before_json, after_json)
        values ('SYSTEM', null, 'ACCOUNT_CREATE', 'account', ${row.id}, null,
                ${tx.json({ phone: row.phone, fullName: row.full_name, role: row.role, isActive: row.is_active, via: 'create-owner' })})`;
      return row;
    });
    if (created === null) {
      console.error('Đã có OWNER được tạo trong lúc chạy lệnh. Không tạo thêm.');
      process.exitCode = 1;
    } else if (created === 'PHONE_TAKEN') {
      console.error('Số điện thoại này đã có tài khoản (đang vô hiệu). Dùng số khác.');
      process.exitCode = 1;
    } else {
      console.log(
        `\n✓ Đã tạo OWNER ${created.full_name} (${created.phone}). Đăng nhập bằng SĐT và mật khẩu vừa đặt.`,
      );
    }
  }
} catch (err) {
  console.error(`Không tạo được tài khoản: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await sql.end();
  if (tty) process.stdin.setRawMode(false);
  process.stdin.pause();
}

#!/usr/bin/env node
/**
 * Tạo một dòng MONGODB_URI đúng encode — tránh lỗi gõ tay.
 *
 * Cách dùng:
 *   node scripts/build-atlas-uri.js
 *
 * Hoặc truyền tham số (mật khẩu dạng thô, script sẽ encode):
 *   node scripts/build-atlas-uri.js "cluster0.xxx.mongodb.net" "db_username" "mat_khau_tho" "meeting-app"
 *
 * Chỉ dán dòng in ra vào backend/.env → MONGODB_URI=...
 */
const readline = require('readline');

function build(host, user, plainPassword, dbName) {
  const encodedUser = encodeURIComponent(user);
  const encodedPass = encodeURIComponent(plainPassword);
  const path = dbName ? `/${dbName}` : '';
  return `mongodb+srv://${encodedUser}:${encodedPass}@${host}${path}?retryWrites=true&w=majority`;
}

async function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    })
  );
}

async function main() {
  const argv = process.argv.slice(2);
  let host;
  let user;
  let pass;
  let db;

  if (argv.length >= 4) {
    [host, user, pass, db = 'meeting-app'] = argv;
  } else {
    console.log('Nhập thông tin Atlas (mật khẩu sẽ không được lưu, chỉ in URI):\n');
    host = await prompt('Host (ví dụ cluster0.xxxxx.mongodb.net): ');
    user = await prompt('Database username: ');
    pass = await prompt('Database password (plain): ');
    db = (await prompt('Tên database [meeting-app]: ')) || 'meeting-app';
  }

  if (!host || !user || !pass) {
    console.error('Thiếu host / user / password.');
    process.exit(1);
  }

  const uri = build(host, user, pass, db);
  console.log('\n--- Dán dòng sau vào backend/.env ---\n');
  console.log(`MONGODB_URI=${uri}`);
  console.log('\n(không thêm dấu ngoặc kép quanh toàn bộ URI trừ khi shell yêu cầu)\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

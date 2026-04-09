#!/usr/bin/env node
/**
 * In mật khẩu đã URL-encode để dán vào MONGODB_URI (phần sau dấu : và trước @).
 *
 * Dùng: node scripts/encode-db-password.js "mật_khẩu_của_bạn"
 */
const p = process.argv[2];
if (!p) {
  console.error('Cách dùng: node scripts/encode-db-password.js "mat-khau-database-user"');
  process.exit(1);
}
console.log(encodeURIComponent(p));

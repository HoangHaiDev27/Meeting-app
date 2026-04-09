#!/usr/bin/env node
/**
 * Kiểm tra nhanh MONGODB_URI trong .env (không in mật khẩu).
 * Chạy từ thư mục backend: node scripts/diagnose-mongo-uri.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const uri = process.env.MONGODB_URI;

function main() {
  if (!uri) {
    console.error('Không có MONGODB_URI trong backend/.env');
    process.exit(1);
  }

  console.log('--- Chẩn đoán MONGODB_URI ---\n');

  if (/[<>]/.test(uri)) {
    console.error(
      '❌ URI chứa ký tự < hoặc > — xóa hẳn (đó không phải một phần của mật khẩu).'
    );
  } else {
    console.log('✓ Không thấy ký tự < > trong chuỗi.');
  }

  // mongodb+srv://user:password@host/...
  const m = uri.match(
    /^mongodb\+srv:\/\/([^:]+):([^@]*)@([^/?]+)(\/[^?]*)?(\?.*)?$/i
  );
  if (!m) {
    console.error(
      '❌ Không parse được dạng mongodb+srv://USER:PASS@HOST/...\n' +
        '   Thường do: thiếu user/pass, hoặc mật khẩu thô có ký tự @ mà chưa encode (%40).'
    );
    process.exit(1);
  }

  const [, user, passPart, host] = m;
  console.log(`✓ Host cluster: ${host}`);
  console.log(`✓ Database user (username): ${user} (${user.length} ký tự)`);
  console.log(
    `✓ Đoạn mật khẩu trong URI: ${passPart.length} ký tự (đã là dạng trong file, thường là đã encode).`
  );

  if (passPart.includes('@')) {
    console.error(
      '❌ Trong phần mật khẩu (giữa : và @) không được có ký tự @ thô — phải là %40.'
    );
  }

  const suspicious = /[\s<>"'`]/.test(passPart);
  if (suspicious) {
    console.warn(
      '⚠ Phần mật khẩu có khoảng trắng hoặc ký tự lạ — nên encode bằng encode-db-password.js.'
    );
  }

  console.log(
    '\nNếu vẫn "bad auth" sau khi URI đúng định dạng:\n' +
      '  1) Atlas → Database Access → chọn user → Edit Password → đặt mật khẩu MỚI (có thể chỉ chữ và số để thử).\n' +
      '  2) Dùng: node scripts/build-atlas-uri.js\n' +
      '  3) Đảm bảo user có quyền "Read and write to any database" (hoặc ít nhất đúng DB).\n' +
      '  4) Network Access đã cho phép IP (0.0.0.0/0 khi dev).\n'
  );
}

main();

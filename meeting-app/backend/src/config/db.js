const mongoose = require('mongoose');

async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Thiếu MONGODB_URI trong .env');
  try {
    await mongoose.connect(uri);
    const { host, name: dbName } = mongoose.connection;
    console.log(
      `MongoDB: đã kết nối — host: ${host ?? '?'}, database: ${dbName ?? '?'}`
    );
  } catch (err) {
    const msg = err.message || String(err);
    if (/bad auth|Authentication failed/i.test(msg)) {
      console.error(
        [
          'Gợi ý khi lỗi xác thực MongoDB:',
          '  • Dùng đúng user/mật khẩu trong Atlas → Database Access (không phải mật khẩu đăng nhập web Atlas).',
          '  • Trong URI không được có ký tự < hoặc > quanh mật khẩu (chỉ là placeholder trên trang Connect).',
          '  • Mật khẩu có ký tự đặc biệt: chạy  node scripts/encode-db-password.js "mat_khau"  rồi dán phần in ra vào URI.',
        ].join('\n')
      );
    }
    if (/querySrv|ENOTFOUND/i.test(msg)) {
      console.error(
        [
          'Gợi ý khi lỗi DNS (querySrv ENOTFOUND):',
          '  • Kiểm tra hostname cluster trùng Atlas → Database → Connect (copy lại, tránh gõ nhầm).',
          '  • Máy phải tra cứu DNS được bản ghi SRV của mongodb+srv — thử mạng khác / bật VPN / đổi DNS (ví dụ 8.8.8.8).',
          '  • Trên Atlas: Connect → Drivers → thường có "I need a connection string that doesn\'t use SRV" → dùng chuỗi mongodb://... (nhiều host :27017) thay cho mongodb+srv://.',
          '  • Kiểm tra nhanh:  dig SRV _mongodb._tcp.<hostname-khong-co-mongodb+srv>  (hoặc dùng trang Atlas để lấy đúng host).',
        ].join('\n')
      );
    }
    throw err;
  }
}

module.exports = { connectDb };

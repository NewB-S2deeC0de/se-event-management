# WMS Backend — Issue #6

Dùng Node.js 24.x. Các lệnh dưới đây chạy từ thư mục `backend/`.

```powershell
npm ci
Copy-Item .env.example .env
```

Trên Linux hoặc macOS:

```bash
npm ci
cp .env.example .env
```

Chạy server và kiểm thử HTTP:

```bash
npm run dev
```

Ở terminal khác, chạy `curl -i http://localhost:3000/health` (`curl.exe` trên Windows).
Kết quả là HTTP 200 với `{"data":{"status":"ok"}}`. Chạy `npm test` để build và kiểm tra
HTTP trên loopback, gồm JSON, preflight, thứ tự xử lý lỗi và các ngoại lệ multipart/CSV.

## JSON và thứ tự middleware

`createApp(apiRouter, prepareApiRequest)` gắn CORS trước bước chuẩn bị request và gắn
router xử lý API sau bộ đọc JSON. Khi tích hợp endpoint được bảo vệ, truyền middleware
hoặc router chuẩn bị vào `prepareApiRequest`. Đặt các bước xác thực, kiểm tra role,
lookup và ownership theo từng route ở đây. Khi đã qua các bước này, gọi `next()`
để bộ đọc JSON kiểm tra media và giới hạn kích thước trước khi router xử lý kiểm tra
input và nghiệp vụ. Giữ preflight phía trước các bước xác thực.

JSON có body yêu cầu `application/json` UTF-8. JSON lỗi cú pháp trả
`400 VALIDATION_ERROR`, body JSON vượt 256 KiB trả `413 PAYLOAD_TOO_LARGE` và
media sai trả `415 UNSUPPORTED_MEDIA_TYPE`. Các route cho phép bỏ body nhận
`undefined` với request 0 byte. Route upload banner tự xử lý multipart và dùng
giới hạn 5 MiB với `413 FILE_TOO_LARGE` theo API Contract. Route export giữ
`text/csv` cho response thành công.

## Kết nối PostgreSQL runtime trên Supabase test

`DATABASE_URL` dùng tài khoản PostgreSQL riêng `wms_app_runtime`. Quản trị viên
cơ sở dữ liệu tạo role trên dự án test, đặt mật khẩu qua kênh quản trị và cung cấp
chuỗi kết nối qua cấu hình local. Giữ role tách biệt với owner, admin, service role
và các login có `BYPASSRLS`. Kết nối qua driver phải đăng nhập bằng runtime role
đó. Các migration hiện có giữ nguyên grants chuyển tiếp. Khi có read policy và RPC
nghiệp vụ, cấp đúng quyền đọc và `EXECUTE` cần thiết trong issue triển khai.

Ví dụ tạo login mới trên dự án test từ `psql` bằng tài khoản quản trị:

```sql
CREATE ROLE wms_app_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
\password wms_app_runtime
```

Sau khi áp dụng schema test và điền `DATABASE_URL` cục bộ:

```bash
npm run build
npm run check:db
```

Lệnh kiểm tra đọc PostgreSQL catalog, chạy một hàm built-in, kiểm tra giá trị
`bigint` qua truy vấn có tham số và xác nhận role thiếu quyền sở hữu/DML trực tiếp
trên bốn bảng WMS. Đây là phạm vi kiểm tra quyền của skeleton. Việc đọc dữ liệu
nghiệp vụ theo RLS và `EXECUTE` RPC nghiệp vụ sẽ được kiểm tra khi các policy và
RPC tương ứng có mặt. Lệnh chỉ in kết quả tổng quát hoặc mã lỗi.

### Dùng chung pool

Tạo pool **một lần mỗi tiến trình** ở nơi khởi tạo ứng dụng khi có module dùng DB.
Truyền đối tượng `db` cho các module dùng chung. Gọi `db.close()` khi tắt ứng dụng
hoặc kết thúc script. Giá trị đầu vào truyền qua tham số PostgreSQL, và ID gửi qua
API giữ kiểu chuỗi theo contract.

```ts
const db = createDatabase(connectionString);
const result = await db.query<{ id: string }>(
  "SELECT $1::bigint::text AS id",
  ["9007199254740993"],
);
// result.rows[0]?.id === "9007199254740993"
```

Khi triển khai ghi nghiệp vụ, dùng routine được cấp `EXECUTE` và giữ cùng nguyên tắc
truyền tham số.

## Smoke test Supabase Auth và Storage

Điền `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BANNER_BUCKET` và
`SUPABASE_SMOKE_ACCESS_TOKEN` trong `.env` cục bộ. Token là access token còn hạn
của tài khoản **test** đăng nhập trong cùng dự án Supabase. Dùng bucket test đã có.
Giữ khóa và token trong cấu hình backend cục bộ.

```bash
npm run build
npm run check:supabase
```

Smoke test xác minh token qua Auth và kiểm tra quyền liệt kê bucket. Chương trình
chỉ in bước đạt hoặc bước lỗi và giữ nguyên dữ liệu dự án test.

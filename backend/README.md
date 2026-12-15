\# WMS Backend — Issue #6



Đã kiểm tra trên Node.js v24.16.0. Chạy các lệnh từ thư mục `backend/`.



```powershell

npm ci

Copy-Item .env.example .env

```



Điền cấu hình Supabase test trong `.env`. `DATABASE\_URL` dùng cho kiểm tra PostgreSQL. `SUPABASE\_BANNER\_BUCKET` cần khi sử dụng Storage cho banner.



```powershell

npm run dev

```



Trong terminal khác, kiểm tra `GET /health`:



```powershell

curl.exe -i http://localhost:3000/health

```



Kết quả mong đợi là HTTP 200 và `{"data":{"status":"ok"}}`. Route này kiểm tra server HTTP. Để kiểm tra riêng kết nối PostgreSQL và ID `bigint`, chạy:



```powershell

npm run build

npm run check:db

```



Các module sau có thể truyền router vào `createApp(apiRouter)` để mount dưới `/api/v1`.


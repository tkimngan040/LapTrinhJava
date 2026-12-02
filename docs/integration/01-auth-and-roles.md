# 01 — Đăng nhập và phân quyền

## 1. Chuẩn bị

Chạy ở thư mục gốc dự án:

```powershell
docker compose up -d
```

Chạy backend trong terminal khác:

```powershell
cd backend
mvn spring-boot:run
```

Trong Postman tạo environment `Local`:

| Variable | Initial value |
|---|---|
| `baseUrl` | `http://localhost:8080` |
| `token` | để trống |
| `brandAdminToken` | để trống |

Nếu backend không khởi động được do Flyway/database, ghi lỗi và dừng kiểm thử API.

## 2. Requests

### AUTH-01 — Health

- Method: `GET`
- URL: `{{baseUrl}}/actuator/health`
- Authorization: `No Auth`
- Expected: `200 OK`

```json
{"status":"UP"}
```

### AUTH-02 — Đăng nhập quản trị viên nền tảng

- Method: `POST`
- URL: `{{baseUrl}}/api/auth/login`
- Header: `Content-Type: application/json`
- Body → raw → JSON:

```json
{
  "username": "admin@scentstation.local",
  "password": "Admin@12345"
}
```

- Expected: `200 OK`; response có `token` và `user.roles` chứa `PLATFORM_SUPER_ADMIN`.
- Copy `token` trong response vào environment variable `token`.

### AUTH-03 — Lấy người dùng hiện tại

- Method: `GET`
- URL: `{{baseUrl}}/api/auth/me`
- Authorization → Bearer Token: `{{token}}`
- Expected: `200 OK`; email và role trùng với tài khoản vừa đăng nhập.

### AUTH-04 — Từ chối khi không có token

- Method: `GET`
- URL: `{{baseUrl}}/api/auth/me`
- Authorization: `No Auth`
- Expected: `401 Unauthorized`.

### AUTH-05 — Từ chối thông tin đăng nhập sai

- Method: `POST`
- URL: `{{baseUrl}}/api/auth/login`
- Header: `Content-Type: application/json`
- Body → raw → JSON:

```json
{
  "username": "admin@scentstation.local",
  "password": "sai-mat-khau"
}
```

- Expected: `401 Unauthorized`.

### AUTH-06 — Kiểm tra giới hạn theo role

- Method: `POST`
- URL: `{{baseUrl}}/api/auth/login`
- Header: `Content-Type: application/json`
- Body → raw → JSON:

```json
{
  "username": "admin@maisonaroma.local",
  "password": "Admin@12345"
}
```

- Expected: `200 OK`; `user.roles` chứa `BRAND_ADMIN`.
- Copy `token` vào environment variable `brandAdminToken`.

Request tiếp:

- Method: `GET`
- URL: `{{baseUrl}}/api/audit-logs`
- Authorization → Bearer Token: `{{brandAdminToken}}`
- Expected: `403 Forbidden` (endpoint chỉ dành cho `PLATFORM_SUPER_ADMIN`).

### AUTH-07 — Đăng xuất và thu hồi token cũ

- Method: `POST`
- URL: `{{baseUrl}}/api/auth/logout`
- Authorization → Bearer Token: `{{token}}`
- Expected: `204 No Content`.

Gọi lại `GET {{baseUrl}}/api/auth/me` với token cũ:

- Expected: `401 Unauthorized`.

## 3. Ghi kết quả

| ID | Kết quả thực tế (HTTP/status) | Đạt/Không đạt | Ảnh minh chứng |
|---|---|---|---|
| AUTH-01 | Chưa chạy | Chưa chạy | — |
| AUTH-02 | Chưa chạy | Chưa chạy | — |
| AUTH-03 | Chưa chạy | Chưa chạy | — |
| AUTH-04 | Chưa chạy | Chưa chạy | — |
| AUTH-05 | Chưa chạy | Chưa chạy | — |
| AUTH-06 | Chưa chạy | Chưa chạy | — |
| AUTH-07 | Chưa chạy | Chưa chạy | — |

Chụp response của từng request đạt/không đạt và lưu trong `docs/integration/evidence/`.
Che token và mật khẩu trước khi lưu ảnh. Không ghi giá trị token vào tài liệu.

# Luồng sử dụng ScentStation theo vai trò

Tài liệu này mô tả **người dùng web app là ai, được dùng màn hình nào, và từ
màn hình đó đi theo luồng nghiệp vụ nào**. Phân quyền mong muốn lấy theo
`Report/Appendix B. User Interface Specification.md` (bảng *Role access by
screen*). Các đường dẫn là route trong frontend; ví dụ `/dashboard` mở tại
`http://localhost:3000/dashboard`.

## Các vai trò trong hệ thống

|  Mã  | Vai trò                                               | Cách sử dụng                                 |
|:----:|:------------------------------------------------------|:---------------------------------------------|
| PSA  | Platform Super Administrator — Quản trị viên nền tảng | Quản lý toàn nền tảng                        |
|  BA  | Brand Administrator — Quản trị viên thương hiệu       | Quản lý hoạt động trong thương hiệu của mình |
|  OM  | Operations Manager — Quản lý vận hành                 | Theo dõi máy và điều phối vận hành           |
|  TE  | Technician — Kỹ thuật viên                            | Xử lý ticket, kiểm tra và sửa máy            |
|  IS  | Inventory Staff — Nhân viên kho                       | Quản lý tồn và thao tác bình/chai            |
|  VW  | Viewer — Người xem                                    | Chỉ xem dữ liệu trong phạm vi được cấp       |
|  CU  | Customer / Kiosk User — Khách hàng                    | Dùng kiosk, không cần đăng nhập portal       |

Nhân viên PSA, BA, OM, TE, IS, VW bắt đầu tại `/login`. Customer bắt đầu tại
`/kiosk/{deviceId}`.

## 1. PSA — Quản trị viên nền tảng

**Màn hình theo đặc tả:**

- Dashboard `/dashboard`
- Notifications / Alerts `/alerts`
- Profile / Account `/profile`
- Brands `/brands`
- Perfume Products `/products`
- Machines `/machines`
- Transactions `/transactions`
- Inventory `/inventory`
- Maintenance `/maintenance`
- Users & Roles `/users`
- Reports `/reports`
- Settings `/settings`

**Luồng sử dụng:** `/dashboard` xem tình hình toàn hệ thống → `/brands` tạo và
quản lý brand → `/users` tạo/quản lý tài khoản và quyền → theo dõi
`/machines`, `/alerts`, `/transactions`, `/inventory`, `/maintenance` → xem
`/reports`, `/settings` hoặc `/profile` khi cần.

## 2. BA — Quản trị viên thương hiệu

**Màn hình theo đặc tả:**

- Dashboard `/dashboard`
- Notifications / Alerts `/alerts`
- Profile / Account `/profile`
- Brands `/brands` — chỉ thương hiệu của mình
- Perfume Products `/products`
- Machines `/machines`
- Transactions `/transactions`
- Inventory `/inventory`
- Maintenance `/maintenance`
- Users & Roles `/users` — chỉ người dùng trong thương hiệu của mình
- Reports `/reports`
- Settings `/settings` — thiết lập thương hiệu của mình

**Luồng sử dụng:** `/dashboard` xem số liệu brand → `/brands` xem thông tin
brand → `/products` quản lý danh mục/giá → `/machines` và `/inventory` theo dõi
sản phẩm tại máy → `/transactions` xem hoạt động bán → `/users` quản lý nhân
viên brand → `/reports` xem kết quả kinh doanh.

## 3. OM — Quản lý vận hành

**Màn hình theo đặc tả:**

- Dashboard `/dashboard`
- Notifications / Alerts `/alerts`
- Profile / Account `/profile`
- Perfume Products `/products` — chỉ đọc
- Machines `/machines`
- Transactions `/transactions`
- Inventory `/inventory`
- Refill / Replacement `/refill`
- Maintenance `/maintenance`
- Reports `/reports`

**Luồng sử dụng:** `/dashboard` theo dõi tổng quan → `/alerts` xem sự cố →
`/machines` kiểm tra máy → `/maintenance` tạo/phân công/theo dõi ticket cùng
kỹ thuật viên → `/inventory` và `/refill` điều phối lượng bình, thao tác nạp/
thay → `/transactions` xử lý vấn đề đơn hàng → `/reports` theo dõi vận hành.

## 4. TE — Kỹ thuật viên

**Màn hình theo đặc tả:**

- Notifications / Alerts `/alerts`
- Profile / Account `/profile`
- Machines `/machines`
- Refill / Replacement `/refill`
- Maintenance `/maintenance`

**Luồng sử dụng:** `/alerts` nhận biết sự cố → `/machines` xem tình trạng máy →
`/maintenance` mở ticket được giao, bắt đầu xử lý, ghi nhận sửa chữa và chạy
kiểm tra → `/refill` thao tác nạp/thay bình khi được giao → cập nhật kết quả
ticket.

## 5. IS — Nhân viên kho

**Màn hình theo đặc tả:**

- Notifications / Alerts `/alerts`
- Profile / Account `/profile`
- Perfume Products `/products` — chỉ đọc
- Machines `/machines` — chỉ đọc
- Inventory `/inventory`
- Refill / Replacement `/refill`

**Luồng sử dụng:** `/alerts` xem cảnh báo tồn → `/inventory` kiểm tra lô/chai và
số lượng → `/machines` xem máy/khe cần phục vụ → `/refill` lắp, nạp, thay hoặc
tháo bình → quay lại `/inventory` kiểm tra lịch sử và tồn kho đã cập nhật.

## 6. VW — Viewer (người xem)

**Màn hình theo đặc tả:**

- Dashboard `/dashboard` — chỉ đọc
- Profile / Account `/profile`
- Reports `/reports` — chỉ đọc

**Luồng sử dụng:** `/dashboard` xem số liệu trong phạm vi được cấp → mở
`/reports` xem báo cáo → `/profile` xem tài khoản. Viewer không tạo, sửa hoặc
xóa dữ liệu.

## 7. CU — Customer / Kiosk User

Customer không vào portal quản trị và không cần đăng nhập.

**Luồng sử dụng trên `/kiosk/{deviceId}`:** mở kiosk → duyệt danh mục/hương →
xem chi tiết và chọn sản phẩm → xác nhận đơn → thanh toán QR → theo dõi thanh
toán và trạng thái xịt → nhận kết quả hoặc hướng dẫn khi đơn thất bại.

## Khác biệt cần lưu ý giữa đặc tả và menu frontend hiện tại

README này ghi luồng **theo đặc tả**. Menu quyền hiện tại trong
`frontend/src/lib/rbac.ts` chưa khớp hoàn toàn với bảng Role access by screen:

| Vai trò | Màn hình đặc tả có nhưng menu hiện tại chưa hiện                                   |
|:--------|:-----------------------------------------------------------------------------------|
| PSA     | `/alerts`, `/products`, `/machines`, `/transactions`, `/inventory`, `/maintenance` |
| BA      | `/alerts`, `/inventory`, `/maintenance`                                            |
| OM      | `/inventory`                                                                       |
| TE      | `/refill`                                                                          |
| IS      | `/products`, `/machines`                                                           |

Vì vậy có thể route đã được ghi ở đây nhưng tài khoản hiện tại chưa thấy link
trên sidebar. Cần xem đây là chênh lệch cần xác nhận/cập nhật, không phải thao
tác đã có sẵn trên giao diện. Mức quyền “own brand”, “read” và “read-only” vẫn
phải được áp dụng đúng theo đặc tả và kiểm soát ở backend.

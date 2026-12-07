# Chương 3 — 5 file patch, mỗi người chạy 2 lệnh

Tao đã sửa sẵn nội dung. Mỗi người **không phải dán tay chữ nào**, chỉ chạy lệnh.
Patch tạo trên commit `49feb4b` (bản `main` mới nhất, 24/11).

## Gửi file nào cho ai

| File | Người | Sửa |
|---|---|---|
| `trami.patch` | Tra My | 3.1.3, 3.1.5, 2 tham chiếu sai, mục 4.3 |
| `long.patch` | Long | 3.2.3, 3.2.5, mục 4.1 |
| `hoaianh.patch` | Hoài Anh | bảng 3.1, 3.3.3, 3.3.4, bảng 4.2 |
| `kimtuyen.patch` | Kim Tuyên | mở đầu 3.4, bảng 3.4.16 mới |
| `kimngan.patch` | Kim Ngan | 3.5 viết lại (thêm 3.5.2, đánh số lại tới 3.5.5), `OWNERS.md`, mục 4.4 |

## Mỗi người làm

Để file patch vào thư mục gốc `LapTrinhJava`, rồi:

```bash
cd ~/LapTrinhJava
git checkout main
git pull
git checkout -b docs/<tên mình>-ch3
git apply --check <tên file>.patch
```

Lệnh `--check` không sửa gì, chỉ thử. Không in ra gì là áp được. Sau đó:

```bash
git apply <tên file>.patch
git status --short
```

Phải thấy các dòng ` M Report/...`. Rồi commit:

```bash
git add -A Report OWNERS.md
git commit -m "docs(report): <việc của mình>"
git push -u origin docs/<tên mình>-ch3
```

Câu commit gợi ý cho từng người:

- Tra My: `docs(report): fill section 3.1 environment and write section 4.3`
- Long: `docs(report): refresh section 3.2 statistics and write section 4.1`
- Hoài Anh: `docs(report): correct section 3.3 coverage and rewrite section 4.2`
- Kim Tuyên: `docs(report): state data source for section 3.4 and map screens to endpoints`
- Kim Ngan: `test(report): rewrite section 3.5 with the gated test level and date every run`

Xong thì mở pull request, nhờ một người khác review.

## Nếu `git apply --check` báo lỗi

Nghĩa là `main` đã đổi sau khi tao tạo patch. Chạy:

```bash
git apply --3way <tên file>.patch
```

Vẫn lỗi thì nhắn Long, đừng tự sửa patch.

## Thứ tự

Không ai chờ ai, năm người chạy song song được. Nhưng ai merge sau thì:

```bash
git checkout main && git pull
git checkout docs/<nhánh của mình>
git rebase main
```

Năm người sửa cùng một file nhưng khác mục, cách nhau hàng trăm dòng, nên Git tự
merge. Tao đã thử áp cả 5 patch liên tiếp lên cùng một bản: không conflict.

## Hai chỗ còn trống sau khi áp hết 5 patch

1. **Bảng 3.1.5** (dòng ~137) còn chữ `ĐIỀN`: hệ điều hành, editor, phiên bản Java
   và Node của 5 người. Chỉ nhóm trả lời được. Mỗi người chạy:

   ```bash
   java -version
   node --version
   ```

   rồi gửi Tra My điền vào trước khi push.

2. **Hai ảnh của mục 3.2** (TODO ghi tên Long): cây thư mục và cây package chụp từ
   IDE. Không có vẫn nộp được, chỉ thiếu hai hình minh hoạ.

Ngoài hai chỗ đó, chương 3 và chương 4 đầy đủ sau khi 5 patch vào.

## Những gì patch sửa, tóm tắt

- **Bảng 3.1 đang ghi FR7 và FR8 là "Chưa làm"** trong khi `AlertService` và
  `MaintenanceService` đã merge ngày 24/11 và có đủ endpoint. Sửa thành "Một phần"
  kèm dẫn chứng. Ngược lại FR9 hạ xuống "Chưa làm" vì `domain/report` trên `main`
  là thư mục trống.
- **Mục 3.4 nói các màn nối với IoT gateway** — không màn nào gọi backend. Patch
  nói rõ dữ liệu từ `localStorage`, và thêm bảng đối chiếu 15 màn với endpoint có
  thật.
- **Mục 3.2.5 dùng số ngày 4/11.** Số mới: 149 file Java, 13.673 dòng, 16 package,
  22 entity, 10 migration, 77 endpoint, 35 file TypeScript.
- **Mục 3.5 thiếu 60 test.** Repo có 109 `@Test`, nhưng 5 lớp bị
  `@EnabledIfEnvironmentVariable` chặn nên `mvn test` trơn chỉ chạy 35. Patch thêm
  mục 3.5.2 nói rõ và đưa lệnh set biến.
- **Báo cáo nói sai về `BackendBoundaryIT`** ("chưa nối vào failsafe"). `backend/pom.xml`
  khai failsafe không kèm `<includes>` nên nó dùng mặc định `**/*IT.java`, vốn đã
  khớp sẵn. Patch sửa lại.
- **Bốn chỗ trỏ sang "Section 3.6"** trong khi chương chỉ có tới 3.5. Sửa hết.
- **Mục 4.1, 4.3, 4.4 đang trống.** Patch viết đủ ba mục.
- Mọi số liệu test đều ghi kèm ngày chạy (17/11, 17–20/11) thay vì nói như thể là
  số mới nhất. Chạy lại sau khi sửa migration thì cập nhật, commit riêng một lần.

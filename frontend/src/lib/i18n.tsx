"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Language = "vi" | "en";

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (vi: string, en: string) => string;
}

const STORAGE_KEY = "scentstation-lang";

const I18nContext = createContext<I18nContextValue>({
  lang: "vi",
  setLang: () => {},
  toggleLang: () => {},
  t: (vi) => vi,
});

/**
 * Exact English -> Vietnamese dictionary for UI labels, headings, table headers,
 * buttons, and status text across all 5 group pages.
 */
const EN_TO_VI: Record<string, string> = {
  // Navigation & Global
  "Dashboard": "Tổng quan",
  "Kiosk": "Kiosk mua hàng",
  "Machines": "Đội máy",
  "Products": "Sản phẩm",
  "Inventory": "Tồn kho",
  "Refill": "Nạp / Thay bình",
  "Transactions": "Giao dịch",
  "Reviews": "Đối soát & Hoàn tiền",
  "Alerts": "Cảnh báo",
  "Maintenance": "Bảo trì",
  "Brands": "Thương hiệu",
  "Users": "Người dùng",
  "Reports": "Báo cáo",
  "Audit": "Nhật ký Audit",
  "Audit Logs": "Nhật ký Audit",
  "Profile": "Hồ sơ",
  "Login": "Đăng nhập",
  "Logout": "Đăng xuất",
  "Sign in": "Đăng nhập",
  "Sign In": "Đăng nhập",
  "Sign out": "Đăng xuất",
  "Sign Out": "Đăng xuất",
  "Signing in...": "Đang đăng nhập...",
  "Refresh": "Làm mới",
  "Loading...": "Đang tải...",
  "Cancel": "Hủy",
  "Save": "Lưu",
  "Create": "Tạo mới",
  "Update": "Cập nhật",
  "Edit": "Sửa",
  "Close": "Đóng",
  "Confirm": "Xác nhận",
  "Search": "Tìm kiếm",
  "Filter": "Lọc",
  "Reset": "Đặt lại",
  "Actions": "Thao tác",
  "Status": "Trạng thái",
  "All": "Tất cả",
  "Details": "Chi tiết",
  "Back": "Quay lại",
  "Submit": "Gửi",

  // Dashboard
  "Operations Dashboard": "Tổng quan vận hành",
  "Platform Overview": "Tổng quan nền tảng",
  "Total Revenue": "Tổng doanh thu",
  "Confirmed DISPENSED orders": "Đơn hàng đã xịt thành công (DISPENSED)",
  "Dispensed Orders": "Đơn đã xịt",
  "Review Queue": "Hàng đợi đối soát",
  "Machines Online": "Máy trực tuyến",
  "Uncertain Orders": "Đơn chờ đối soát",
  "Failed Orders": "Đơn thất bại",
  "Open Alerts": "Cảnh báo đang mở",
  "Maintenance Tickets": "Phiếu bảo trì",
  "Open Tickets": "Phiếu đang mở",
  "Platform Modules": "Phân hệ hệ thống",
  "Manual Review & Refunds": "Đối soát & Hoàn tiền",
  "Revenue & Utilization Reports": "Báo cáo doanh thu & Hiệu suất",
  "Immutable Audit Logs": "Nhật ký Audit bất biến",
  "Machines & Slots": "Đội máy & Khoang xịt",
  "Fragrance Catalogue": "Danh mục nước hoa",
  "Operational Alerts": "Cảnh báo vận hành",
  "Inventory & Bottles": "Kho & Chai nước hoa",

  // Auth / Login / Profile / Users / Brands
  "Email": "Email",
  "Password": "Mật khẩu",
  "Full Name": "Họ và tên",
  "Full name": "Họ và tên",
  "Role": "Vai trò",
  "Roles": "Vai trò",
  "Brand": "Thương hiệu",
  "Brand Management": "Quản lý thương hiệu",
  "Create Brand": "Tạo thương hiệu",
  "User Management": "Quản lý người dùng",
  "Users & Roles": "Người dùng & Phân quyền",
  "Create User": "Tạo tài khoản",
  "Assign Roles": "Gán vai trò",
  "Lock": "Khóa",
  "Unlock": "Mở khóa",
  "Activate": "Kích hoạt",
  "Deactivate": "Vô hiệu hóa",
  "Suspend": "Tạm ngưng",
  "User Profile": "Hồ sơ tài khoản",
  "Tenant Scope": "Phạm vi thương hiệu",
  "Global Platform": "Toàn nền tảng",

  // Catalog / Machines / Products
  "Products Catalogue": "Danh mục sản phẩm",
  "Create Product": "Thêm sản phẩm",
  "Product Name": "Tên sản phẩm",
  "Price": "Giá",
  "Price per Spray": "Giá mỗi lượt xịt",
  "Fragrance Notes": "Tầng hương",
  "Description": "Mô tả",
  "Register Machine": "Đăng ký máy mới",
  "Device ID": "Mã thiết bị",
  "Serial Number": "Số seri",
  "Firmware": "Firmware",
  "Connectivity": "Kết nối",
  "Operating": "Vận hành",
  "Slots": "Khoang xịt",
  "Slot": "Khoang",

  // Kiosk / Orders / Transactions
  "Kiosk Ordering": "Mua nước hoa tại Kiosk",
  "Select Machine": "Chọn máy Kiosk",
  "Order Now": "Mua ngay",
  "Create Order": "Tạo đơn hàng",
  "Simulate Payment (Dev)": "Giả lập thanh toán (Dev)",
  "Cancel Order": "Hủy đơn",
  "Order Status": "Trạng thái đơn",
  "Order History": "Lịch sử giao dịch",
  "Orders": "Đơn hàng",
  "Order ID": "Mã đơn",
  "Amount": "Số tiền",
  "Currency": "Tiền tệ",
  "Created At": "Thời điểm tạo",
  "Payment Ref": "Mã thanh toán",

  // Inventory / Refill / Alerts / Maintenance
  "Inventory Management": "Quản lý tồn kho",
  "Batches": "Lô hàng",
  "Bottles": "Chai nước hoa",
  "Movements": "Lịch sử xuất / nhập",
  "Stock Levels": "Mức tồn kho",
  "Receive Batch": "Nhập lô hàng",
  "Register Bottle": "Đăng ký chai mới",
  "Adjust Stock": "Điều chỉnh tồn kho",
  "Reason": "Lý do",
  "Refill & Replacement": "Nạp & Thay chai",
  "Install Bottle": "Lắp chai",
  "Refill Bottle": "Nạp thêm",
  "Replace Bottle": "Thay chai",
  "Remove Bottle": "Tháo chai",
  "Severity": "Mức độ",
  "Acknowledge": "Xác nhận đã xem",
  "Resolve": "Đã xử lý",
  "Reopen": "Mở lại",
  "Create Ticket": "Tạo phiếu bảo trì",
  "Assign": "Phân công",
  "Start": "Bắt đầu",
  "Record Repair": "Ghi nhận sửa chữa",
  "Diagnostic Test": "Xịt thử chẩn đoán",
  "Close Ticket": "Đóng phiếu",

  // Reviews / Refunds / Reports / Audit
  "Review & Refund": "Đối soát & Hoàn tiền",
  "Resolve Uncertain Order": "Duyệt đơn chờ đối soát",
  "Decision": "Quyết định",
  "Evidence": "Bằng chứng",
  "Note": "Ghi chú",
  "Request Refund": "Yêu cầu hoàn tiền",
  "Retry Refund": "Thử hoàn tiền lại",
  "Refunds": "Phiếu hoàn tiền",
  "Revenue Report": "Báo cáo doanh thu",
  "Revenue by Day": "Doanh thu theo ngày",
  "Top Products": "Sản phẩm bán chạy",
  "Machine Utilization": "Hiệu suất máy",
  "Export CSV": "Xuất file CSV",
  "Download CSV": "Tải file CSV",
  "Action": "Hành động",
  "Actor": "Người thực hiện",
  "Target": "Đối tượng",
  "Occurred At": "Thời gian",
  "Timestamp": "Thời gian",
};

const originalTextMap = new WeakMap<Text, string>();

function translateTextNode(node: Text, lang: Language) {
  const current = node.nodeValue;
  if (!current || !current.trim()) return;

  if (!originalTextMap.has(node)) {
    originalTextMap.set(node, current);
  }
  const original = originalTextMap.get(node) ?? current;

  if (lang === "en") {
    if (node.nodeValue !== original) {
      node.nodeValue = original;
    }
    return;
  }

  const trimmed = original.trim();
  const translated = EN_TO_VI[trimmed];
  if (translated) {
    const leading = original.slice(0, original.indexOf(trimmed));
    const trailing = original.slice(original.indexOf(trimmed) + trimmed.length);
    const nextValue = `${leading}${translated}${trailing}`;
    if (node.nodeValue !== nextValue) {
      node.nodeValue = nextValue;
    }
  }
}

function walkAndTranslate(root: Node, lang: Language) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const parentTag = node.parentElement?.tagName;
    if (
      parentTag !== "SCRIPT" &&
      parentTag !== "STYLE" &&
      parentTag !== "CODE" &&
      parentTag !== "PRE" &&
      !node.parentElement?.hasAttribute("data-no-i18n")
    ) {
      translateTextNode(node as Text, lang);
    }
    node = walker.nextNode();
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>("vi");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") {
      setLangState(saved);
    }
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "vi" ? "en" : "vi");
  }, [lang, setLang]);

  const t = useCallback(
    (vi: string, en: string) => (lang === "vi" ? vi : en),
    [lang],
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang;
    walkAndTranslate(document.body, lang);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const added of m.addedNodes) {
          if (added.nodeType === Node.TEXT_NODE) {
            translateTextNode(added as Text, lang);
          } else if (added.nodeType === Node.ELEMENT_NODE) {
            walkAndTranslate(added, lang);
          }
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

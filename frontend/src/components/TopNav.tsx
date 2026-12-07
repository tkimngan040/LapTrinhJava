"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";

const NAV_ITEMS = [
  { href: "/dashboard", vi: "Tổng quan", en: "Dashboard" },
  { href: "/machines", vi: "Đội máy", en: "Machines" },
  { href: "/products", vi: "Sản phẩm", en: "Products" },
  { href: "/inventory", vi: "Tồn kho", en: "Inventory" },
  { href: "/refill", vi: "Nạp bình", en: "Refill" },
  { href: "/transactions", vi: "Giao dịch", en: "Transactions" },
  { href: "/reviews", vi: "Đối soát", en: "Reviews" },
  { href: "/alerts", vi: "Cảnh báo", en: "Alerts" },
  { href: "/maintenance", vi: "Bảo trì", en: "Maintenance" },
  { href: "/brands", vi: "Thương hiệu", en: "Brands" },
  { href: "/users", vi: "Người dùng", en: "Users" },
  { href: "/reports", vi: "Báo cáo", en: "Reports" },
  { href: "/audit-logs", vi: "Audit", en: "Audit" },
  { href: "/profile", vi: "Hồ sơ", en: "Profile" },
  { href: "/login", vi: "Đăng nhập", en: "Login" },
];

export function TopNav() {
  const pathname = usePathname();
  const { lang, setLang } = useI18n();

  if (pathname === "/kiosk" || pathname?.startsWith("/kiosk/")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0D14]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link
          href="/"
          data-no-i18n
          className="flex items-center gap-2 text-sm font-semibold tracking-wide text-amber-300"
        >
          <span>ScentStation</span>
          <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
            rewrite-main
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <nav className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname?.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-no-i18n
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-amber-400/20 text-amber-300"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {lang === "vi" ? item.vi : item.en}
                </Link>
              );
            })}
          </nav>

          <div
            data-no-i18n
            className="ml-1 inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-900 p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label="Language switcher"
          >
            <button
              type="button"
              onClick={() => setLang("vi")}
              className={`rounded-md px-2 py-1 transition-colors ${
                lang === "vi"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-md px-2 py-1 transition-colors ${
                lang === "en"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

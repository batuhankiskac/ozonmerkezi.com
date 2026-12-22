import Link from "next/link";
import { ReportPendingCount } from "./PendingCount";
import styles from "./ArticleTabs.module.css";

type Tab = "all" | "pending" | "schedule";

interface ArticleTabsProps {
  active: Tab;
  pendingCount: number;
}

// Navigation between the three article admin views.
export default function ArticleTabs({ active, pendingCount }: ArticleTabsProps) {
  const tabs: { key: Tab; href: string; label: string }[] = [
    { key: "all", href: "/admin/makaleler", label: "Tümü" },
    {
      key: "pending",
      href: "/admin/makaleler/onay",
      label: `Onay bekleyenler (${pendingCount})`,
    },
    { key: "schedule", href: "/admin/makaleler/takvim", label: "Yayın takvimi" },
  ];

  return (
    <nav className={styles.tabs} aria-label="Makale görünümleri">
      <ReportPendingCount count={pendingCount} />
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`${styles.tab} ${tab.key === active ? styles.active : ""}`}
          aria-current={tab.key === active ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

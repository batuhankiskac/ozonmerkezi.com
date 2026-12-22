import Link from "next/link";
import styles from "./layout.module.css";

// Without this file the public 404 page, with its analytics consent and contact
// counter, would be used for records missing from the admin panel.
export default function AdminNotFound() {
  return (
    <section className={styles.errorBox}>
      <h1>Kayıt bulunamadı</h1>
      <p>Bu kayıt silinmiş veya hiç var olmamış olabilir.</p>
      <Link href="/admin/makaleler">Makalelere dön</Link>
    </section>
  );
}

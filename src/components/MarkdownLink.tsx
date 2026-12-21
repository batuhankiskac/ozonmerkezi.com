import Link from "next/link";
import type { AnchorHTMLAttributes } from "react";
import { defaultUrlTransform } from "react-markdown";
import { EXTERNAL_LINK, sitePath } from "@/lib/markdown-media";
import ExternalLink from "./ExternalLink";

// Makale sayfası ve admin önizlemesi aynı bağlantı kurallarını kullanır.

// react-markdown'ın varsayılan temizliği korunur; ek olarak tel: ve whatsapp:
// bağlantılarına izin verilir (varsayılan olarak ayıklanırlar).
const CONTACT_PROTOCOL = /^(tel|whatsapp):/i;
export const markdownUrlTransform = (url: string) =>
  CONTACT_PROTOCOL.test(url) ? url : defaultUrlTransform(url);

export default function MarkdownLink({
  href,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const internal = href ? sitePath(href) : null;
  if (internal) {
    return (
      <Link href={internal} {...props}>
        {children}
      </Link>
    );
  }
  if (href && EXTERNAL_LINK.test(href)) {
    return (
      <ExternalLink href={href} {...props}>
        {children}
      </ExternalLink>
    );
  }
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}

import contactData from "@/data/contact.json";

// Tıklama takibi href'e göre yapılır: telefon `tel:<tel>`, WhatsApp
// `https://wa.me/<numara>` ile başlamalıdır. Bu biçimleri değiştirmeyin.
export function whatsappHref(
  topic?: string | null,
  number: string = contactData.whatsapp,
): string {
  const subject = topic?.trim();
  const text = subject
    ? `Merhaba, web sitenizden ulaşıyorum. ${subject} hakkında randevu ve bilgi almak istiyorum.`
    : contactData.whatsappText;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export const telHref = `tel:${contactData.tel}`;

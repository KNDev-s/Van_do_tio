// Abre o WhatsApp com a mensagem escrita; o motorista é quem toca em enviar.
export function whatsappLink(phone: string, text: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = '55' + digits;
  return digits.length >= 12 ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}
export const firstName = (name: string) => name.split(' ')[0];

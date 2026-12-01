// Phone sign-in without SMS: the phone number becomes a private login id.
// example.com is reserved, so no email is ever delivered to these addresses.
export function phoneToLoginEmail(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return `p${digits}@phone.example.com`;
}

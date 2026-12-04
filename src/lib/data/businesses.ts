export type Business = {
  id: string;
  name_bn: string;
  name_en?: string | null;
  category: string;
  address_bn: string | null;
  area_bn: string;
  area_en?: string;
  verified_level?: number;
  phone: string | null;
  whatsapp: string | null;
  featured: boolean;
};

export type Directory = { categories: string[]; businesses: Business[] };

export async function listBusinesses(
  request: (path: string, options: { method: string; body: object }) => Promise<Response>,
  category: string | null
): Promise<Directory> {
  const response = await request('/rest/v1/rpc/list_businesses', {
    method: 'POST',
    body: { directory_category: category }
  });
  if (!response.ok) throw new Error('Directory query failed');
  return response.json();
}

export function callLink(phone: string | null): string | null {
  return phone && /^\+[1-9][0-9]{6,14}$/.test(phone) ? `tel:${phone}` : null;
}

export function whatsappLink(phone: string | null, message: string): string | null {
  return phone && /^[1-9][0-9]{6,14}$/.test(phone)
    ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    : null;
}

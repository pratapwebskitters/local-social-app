export const prerender = true;
export const csr = false;

export const entries = () => ['en', 'bn'].flatMap((locale) =>
  ['privacy', 'terms', 'grievance'].map((document) => ({ locale, document })));

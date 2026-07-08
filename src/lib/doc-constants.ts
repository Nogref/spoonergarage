// Client-safe constants (no node imports).
export const DOC_CATEGORIES = ['receipt', 'manual', 'registration', 'insurance', 'inspection', 'photo', 'other'] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<string, string> = {
  receipt: 'Receipts',
  manual: 'Manuals & guides',
  registration: 'Registration',
  insurance: 'Insurance',
  inspection: 'Inspection',
  photo: 'Photos',
  other: 'Other',
};

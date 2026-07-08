// VIN decoding via the free NHTSA vPIC API (no key required).
export interface DecodedVin {
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  engine?: string;
  bodyClass?: string;
  error?: string;
}

function titleCase(s?: string): string | undefined {
  if (!s) return undefined;
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export async function decodeVin(vinRaw: string): Promise<DecodedVin> {
  const vin = vinRaw.trim().toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{11,17}$/.test(vin)) {
    return { error: 'That doesn’t look like a valid VIN. Modern VINs are 17 characters.' };
  }
  let data: any;
  try {
    const res = await fetch(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`,
      { cache: 'no-store' },
    );
    if (!res.ok) return { error: `Lookup service returned ${res.status}. Try again or enter details manually.` };
    data = await res.json();
  } catch {
    return { error: 'Could not reach the VIN lookup service. Enter details manually.' };
  }
  const r = (data?.Results && data.Results[0]) || {};
  const make = titleCase(r.Make);
  const model = r.Model || undefined;
  if (!make && !model) {
    return { error: r.ErrorText ? String(r.ErrorText).replace(/^\d+\s*-\s*/, '') : 'Could not decode this VIN. It may be a pre-1981 or non-US vehicle — enter details manually.' };
  }
  const year = r.ModelYear ? parseInt(r.ModelYear, 10) : undefined;
  const trim = r.Trim || r.Series || undefined;
  const engine = [
    r.DisplacementL ? `${Number(r.DisplacementL).toFixed(1)}L` : null,
    r.EngineCylinders ? `${r.EngineCylinders}-cyl` : null,
    r.FuelTypePrimary && r.FuelTypePrimary !== 'Gasoline' ? r.FuelTypePrimary : null,
  ]
    .filter(Boolean)
    .join(' ') || undefined;
  return { year: year && !isNaN(year) ? year : undefined, make, model, trim, engine, bodyClass: r.BodyClass || undefined };
}

// Safety recall lookup via the free NHTSA recalls API (by make/model/year).
export interface Recall {
  campaign: string;
  component: string;
  summary: string;
  consequence: string;
  remedy: string;
  date: string;
  parkIt: boolean;
  parkOutside: boolean;
}

export async function getRecalls(make?: string | null, model?: string | null, year?: number | null): Promise<{ recalls: Recall[]; error?: string }> {
  if (!make || !model || !year) {
    return { recalls: [], error: 'Add make, model, and year to this vehicle to check for recalls.' };
  }
  if (year < 1949) return { recalls: [], error: 'NHTSA recall data only goes back so far — nothing on file for this vehicle.' };
  const url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${year}`;
  let data: any;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (res.status === 400 || res.status === 404) {
      return { recalls: [], error: 'NHTSA has no recall records on file for this vehicle (common for older or specialty vehicles).' };
    }
    if (!res.ok) return { recalls: [], error: `Recall service returned ${res.status}. Try again later.` };
    data = await res.json();
  } catch {
    return { recalls: [], error: 'Could not reach the recall service.' };
  }
  const results: any[] = data?.results || [];
  const recalls: Recall[] = results.map((r) => ({
    campaign: r.NHTSACampaignNumber || '',
    component: r.Component || '',
    summary: r.Summary || '',
    consequence: r.Consequence || '',
    remedy: r.Remedy || '',
    date: r.ReportReceivedDate || '',
    parkIt: r.parkIt === true || r.parkIt === 'true',
    parkOutside: r.parkOutSide === true || r.parkOutSide === 'true',
  }));
  return { recalls };
}

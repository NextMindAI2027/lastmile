import { apiFetch } from './http';

export interface Country {
  code: string;
  name: string;
}

export interface City {
  id: string;
  name: string;
  country_code: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export async function getCountries(): Promise<Country[]> {
  const response = await apiFetch(`${API_BASE_URL}/locations/countries`);
  if (!response.ok) throw new Error('No fue posible cargar los países');
  return (await response.json()) as Country[];
}

export async function getCities(countryCode = 'CO'): Promise<City[]> {
  const response = await apiFetch(
    `${API_BASE_URL}/locations/cities?country_code=${encodeURIComponent(countryCode)}`,
  );
  if (!response.ok) throw new Error('No fue posible cargar las ciudades');
  return (await response.json()) as City[];
}

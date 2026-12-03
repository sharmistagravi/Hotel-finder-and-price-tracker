import type { SearchInput, SupplierResult } from "../types";

const API_BASE = process.env.SUPPLIER_API_BASE ?? "http://localhost:4000";

async function fetchSupplier(
  supplier: "A" | "B",
  input: SearchInput
): Promise<SupplierResult> {
  const query = new URLSearchParams(input).toString();
  const response = await fetch(`${API_BASE}/supplier${supplier}/hotels?${query}`);

  if (!response.ok) {
    throw new Error(`Supplier ${supplier} returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as SupplierResult;
  return data;
}

export async function fetchSupplierA(input: SearchInput): Promise<SupplierResult> {
  return fetchSupplier("A", input);
}

export async function fetchSupplierB(input: SearchInput): Promise<SupplierResult> {
  return fetchSupplier("B", input);
}

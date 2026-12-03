export type SupplierName = "Supplier A" | "Supplier B";

export interface Hotel {
  hotelId: string;
  name: string;
  price: number;
}

export interface SupplierResult {
  supplier: SupplierName;
  hotels: Hotel[];
}

export interface SearchInput {
  city: string;
  checkIn: string;
  checkOut: string;
}

export interface BestRate extends Hotel {
  supplier: SupplierName;
}

export interface HotelSearchResult {
  status: "completed" | "no_hotels_found" | "suppliers_unavailable";
  bestRate: BestRate | null;
  results: SupplierResult[];
  errors: string[];
}

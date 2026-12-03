import {
  proxyActivities,
  CancellationScope,
} from "@temporalio/workflow";
import type { SearchInput, SupplierResult, HotelSearchResult, BestRate } from "../types";
import type * as activities from "../activities/supplierActivities";

const { fetchSupplierA, fetchSupplierB } = proxyActivities<typeof activities>({
  // One supplier cannot hold up the search indefinitely.
  scheduleToCloseTimeout: "5 seconds",
  startToCloseTimeout: "5 seconds",
  retry: {
    initialInterval: "200 milliseconds",
    backoffCoefficient: 2,
    maximumInterval: "1 second",
    maximumAttempts: 3,
  },
});

function cheapest(results: SupplierResult[]): BestRate | null {
  const candidates = results.flatMap((result) =>
    result.hotels.map((hotel) => ({ ...hotel, supplier: result.supplier }))
  );

  // Stable tie-break: Supplier A wins equal-price comparisons.
  candidates.sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    if (a.supplier === b.supplier) return a.hotelId.localeCompare(b.hotelId);
    return a.supplier === "Supplier A" ? -1 : 1;
  });

  return candidates[0] ?? null;
}

export async function hotelSearchWorkflow(input: SearchInput): Promise<HotelSearchResult> {
  const tasks = await Promise.allSettled([
    fetchSupplierA(input),
    fetchSupplierB(input),
  ]);

  const results: SupplierResult[] = [];
  const errors: string[] = [];

  tasks.forEach((task, index) => {
    if (task.status === "fulfilled") {
      results.push(task.value);
    } else {
      const supplier = index === 0 ? "Supplier A" : "Supplier B";
      errors.push(`${supplier}: ${task.reason instanceof Error ? task.reason.message : String(task.reason)}`);
    }
  });

  const bestRate = cheapest(results);
  if (bestRate) {
    return { status: "completed", bestRate, results, errors };
  }

  if (results.length === 0) {
    return { status: "suppliers_unavailable", bestRate: null, results, errors };
  }

  return { status: "no_hotels_found", bestRate: null, results, errors };
}

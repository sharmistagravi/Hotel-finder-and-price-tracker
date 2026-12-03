import type { Request, Response } from "express";
import type { Hotel, SupplierName } from "../types";

type Scenario = "normal" | "delay" | "timeout" | "empty" | "error" | "fail-twice";

const failureCounts = new Map<string, number>();

function getHotels(supplier: SupplierName, city: string): Hotel[] {
  const normalized = city.trim() || "Demo City";
  if (supplier === "Supplier A") {
    return [
      { hotelId: "A-101", name: `${normalized} Central Hotel`, price: 420 },
      { hotelId: "A-102", name: `${normalized} Garden Suites`, price: 510 }
    ];
  }
  return [
    { hotelId: "B-201", name: `${normalized} Riverside Hotel`, price: 395 },
    { hotelId: "B-202", name: `${normalized} Business Inn`, price: 465 }
  ];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function mockSupplierHandler(
  supplier: SupplierName,
  req: Request,
  res: Response
): Promise<void> {
  const envScenario = supplier === "Supplier A"
    ? process.env.SUPPLIER_A_SCENARIO
    : process.env.SUPPLIER_B_SCENARIO;
  const scenario = (req.query.scenario ?? envScenario ?? "normal") as Scenario;

  if (scenario === "delay") await wait(2500);
  if (scenario === "timeout") await wait(8000);
  if (scenario === "empty") {
    res.json({ supplier, hotels: [] });
    return;
  }
  if (scenario === "error") {
    res.status(503).json({ message: `${supplier} is temporarily unavailable` });
    return;
  }
  if (scenario === "fail-twice") {
    const key = `${supplier}:${req.query.city ?? "default"}`;
    const attempts = failureCounts.get(key) ?? 0;
    if (attempts < 2) {
      failureCounts.set(key, attempts + 1);
      res.status(503).json({ message: `${supplier} simulated transient failure (${attempts + 1}/2)` });
      return;
    }
    failureCounts.delete(key);
  }

  const hotels = getHotels(supplier, String(req.query.city ?? "Demo City"));
  res.json({ supplier, hotels });
}

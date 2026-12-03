import "dotenv/config";
import express from "express";
import { randomUUID } from "node:crypto";
import cors from "cors";
import { z } from "zod";
import { getTemporalClient } from "./temporalClient";
import { mockSupplierHandler } from "./suppliers/mockSupplier";

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

const searchSchema = z.object({
  city: z.string().trim().min(1, "City is required"),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Check-in must be YYYY-MM-DD"),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Check-out must be YYYY-MM-DD"),
}).refine((value) => value.checkOut > value.checkIn, {
  message: "Check-out must be after check-in",
  path: ["checkOut"],
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.get("/supplierA/hotels", (req, res) => {
  void mockSupplierHandler("Supplier A", req, res);
});
app.get("/supplierB/hotels", (req, res) => {
  void mockSupplierHandler("Supplier B", req, res);
});

app.post("/api/search-hotels", async (req, res) => {
  const parsed = searchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid search input" });
    return;
  }

  try {
    const client = await getTemporalClient();
    const searchId = `hotel-search-${randomUUID()}`;
    const handle = await client.workflow.start("hotelSearchWorkflow", {
      taskQueue: process.env.TEMPORAL_TASK_QUEUE ?? "hotel-search-queue",
      workflowId: searchId,
      args: [parsed.data],
    });

    const result = await handle.result();
    const statusCode = result.status === "suppliers_unavailable" ? 502 : 200;
    res.status(statusCode).json({ searchId, ...result });
  } catch (error) {
    console.error("Hotel search failed:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Hotel search failed",
    });
  }
});

app.delete("/api/search-hotels/:searchId", async (req, res) => {
  try {
    const client = await getTemporalClient();
    const handle = client.workflow.getHandle(req.params.searchId);
    await handle.cancel();
    res.status(202).json({ message: "Cancellation requested", searchId: req.params.searchId });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Unable to cancel search",
    });
  }
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`Backend listening on http://localhost:${port}`));

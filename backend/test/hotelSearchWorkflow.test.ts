import { TestWorkflowEnvironment } from "@temporalio/testing";
import { Worker } from "@temporalio/worker";
import type { SearchInput, SupplierResult } from "../src/types";

const input: SearchInput = {
  city: "Singapore",
  checkIn: "2027-01-10",
  checkOut: "2027-01-13",
};

const a: SupplierResult = {
  supplier: "Supplier A",
  hotels: [{ hotelId: "A1", name: "A Hotel", price: 420 }],
};
const b: SupplierResult = {
  supplier: "Supplier B",
  hotels: [{ hotelId: "B1", name: "B Hotel", price: 395 }],
};

describe("hotelSearchWorkflow", () => {
  let env: TestWorkflowEnvironment;

  beforeAll(async () => {
    env = await TestWorkflowEnvironment.createTimeSkipping();
  });

  afterAll(async () => {
    await env.teardown();
  });

  async function execute(
    fetchA: () => Promise<SupplierResult>,
    fetchB: () => Promise<SupplierResult>
  ) {
    const worker = await Worker.create({
      connection: env.nativeConnection,
      namespace: env.namespace,
      taskQueue: `test-${Math.random()}`,
      workflowsPath: require.resolve("../src/workflows/hotelSearchWorkflow"),
      activities: {
        fetchSupplierA: fetchA,
        fetchSupplierB: fetchB,
      },
    });

    return worker.runUntil(
      env.client.workflow.execute("hotelSearchWorkflow", {
        taskQueue: worker.options.taskQueue,
        workflowId: `test-${Date.now()}-${Math.random()}`,
        args: [input],
      })
    );
  }

  test("returns Supplier A when A is cheaper", async () => {
    const result = await execute(
      async () => ({ ...a, hotels: [{ ...a.hotels[0], price: 300 }] }),
      async () => b
    );
    expect(result.bestRate?.supplier).toBe("Supplier A");
  });

  test("returns Supplier B when B is cheaper", async () => {
    const result = await execute(async () => a, async () => b);
    expect(result.bestRate?.supplier).toBe("Supplier B");
  });

  test("breaks equal-price ties in favor of Supplier A", async () => {
    const equalB = { ...b, hotels: [{ ...b.hotels[0], price: 420 }] };
    const result = await execute(async () => a, async () => equalB);
    expect(result.bestRate?.supplier).toBe("Supplier A");
  });

  test("uses Supplier B when Supplier A fails", async () => {
    const result = await execute(
      async () => { throw new Error("A unavailable"); },
      async () => b
    );
    expect(result.bestRate?.supplier).toBe("Supplier B");
    expect(result.errors.length).toBe(1);
  });

  test("reports supplier failure when both fail", async () => {
    const result = await execute(
      async () => { throw new Error("A unavailable"); },
      async () => { throw new Error("B unavailable"); }
    );
    expect(result.status).toBe("suppliers_unavailable");
  });

  test("uses available supplier when the other is empty", async () => {
    const emptyA = { supplier: "Supplier A" as const, hotels: [] };
    const result = await execute(async () => emptyA, async () => b);
    expect(result.bestRate?.supplier).toBe("Supplier B");
  });

  test("returns no_hotels_found when both suppliers are empty", async () => {
    const emptyA = { supplier: "Supplier A" as const, hotels: [] };
    const emptyB = { supplier: "Supplier B" as const, hotels: [] };
    const result = await execute(async () => emptyA, async () => emptyB);
    expect(result.status).toBe("no_hotels_found");
  });

  test("uses the available supplier when the other supplier exceeds its deadline", async () => {
    const result = await execute(
      () => new Promise<SupplierResult>(() => { /* simulate a supplier that never responds */ }),
      async () => b
    );
    expect(result.bestRate?.supplier).toBe("Supplier B");
    expect(result.errors.length).toBe(1);
  });

  test("retries transient Supplier A failures and then succeeds", async () => {
    let attempts = 0;
    const worker = await Worker.create({
      connection: env.nativeConnection,
      namespace: env.namespace,
      taskQueue: "retry-test",
      workflowsPath: require.resolve("../src/workflows/hotelSearchWorkflow"),
      activities: {
        fetchSupplierA: async () => {
          attempts += 1;
          if (attempts <= 2) throw new Error("temporary");
          return a;
        },
        fetchSupplierB: async () => b,
      },
    });
    const result = await worker.runUntil(
      env.client.workflow.execute("hotelSearchWorkflow", {
        taskQueue: "retry-test",
        workflowId: `retry-${Date.now()}`,
        args: [input],
      })
    );
    expect(attempts).toBe(3);
    expect(result.status).toBe("completed");
  });
});

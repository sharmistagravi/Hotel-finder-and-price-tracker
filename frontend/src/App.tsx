import { FormEvent, useState } from "react";

type BestRate = {
  hotelId: string;
  name: string;
  price: number;
  supplier: string;
};

type SearchResponse = {
  searchId?: string;
  status?: string;
  bestRate?: BestRate | null;
  error?: string;
  errors?: string[];
};

const today = new Date().toISOString().slice(0, 10);

export default function App() {
  const [city, setCity] = useState("");
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SearchResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch("/api/search-hotels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city, checkIn, checkOut }),
      });
      const data = (await response.json()) as SearchResponse;
      if (!response.ok) throw new Error(data.error ?? "Unable to search hotels");
      setResult(data);
      if (data.status === "suppliers_unavailable") {
        setError(data.errors?.join(" | ") || "Both suppliers are unavailable.");
      } else if (data.status === "no_hotels_found") {
        setError("No hotels found for these dates and destination.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <div className="brand-mark">H</div>
        <span className="brand-name">StayWise</span>
        <span className="topbar-note">Hotel rate comparison</span>
      </header>

      <section className="hero">
        <p className="eyebrow">TRAVEL SMARTER</p>
        <h1>Find your stay.<br /><span>Compare the best rates.</span></h1>
        <p className="subtitle">
          Search two hotel suppliers at once and discover the lowest available rate.
        </p>
      </section>

      <section className="search-card">
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <label className="field city-field">
              <span>Destination</span>
              <input
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Where are you going?"
                required
              />
            </label>
            <label className="field">
              <span>Check-in</span>
              <input
                type="date"
                value={checkIn}
                min={today}
                onChange={(event) => setCheckIn(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Check-out</span>
              <input
                type="date"
                value={checkOut}
                min={checkIn || today}
                onChange={(event) => setCheckOut(event.target.value)}
                required
              />
            </label>
          </div>
          <button className="search-button" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Comparing suppliers...</> : "Search hotels"}
          </button>
        </form>
      </section>

      {loading && (
        <section className="status-card" aria-live="polite">
          <div className="loader-ring" />
          <div>
            <strong>Finding your best rate</strong>
            <p>Supplier A and Supplier B are being queried in parallel.</p>
          </div>
        </section>
      )}

      {error && !loading && (
        <section className="message error" role="alert">
          <strong>{result?.status === "no_hotels_found" ? "No results" : "Search issue"}</strong>
          <p>{error}</p>
        </section>
      )}

      {result?.bestRate && !loading && (
        <section className="result-card">
          <div className="result-heading">
            <div>
              <p className="eyebrow">LOWEST AVAILABLE RATE</p>
              <h2>{result.bestRate.name}</h2>
              <p className="supplier-label">Found via {result.bestRate.supplier}</p>
            </div>
            <div className="price">
              <strong>${result.bestRate.price.toFixed(2)}</strong>
              <span>total stay</span>
            </div>
          </div>
          <div className="result-footer">
            <span>Hotel ID: {result.bestRate.hotelId}</span>
            <span className="success-pill">Best price found</span>
          </div>
        </section>
      )}

      <footer>
        <span>Powered by Temporal workflows</span>
        <span>Demo supplier data · USD</span>
      </footer>
    </main>
  );
}

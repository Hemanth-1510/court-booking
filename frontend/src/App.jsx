import { useEffect, useMemo, useState } from "react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:4000/api";

function App() {
  const [courts, setCourts] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [coaches, setCoaches] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pricing, setPricing] = useState(null);
  const [viewMode, setViewMode] = useState("user"); // "user" or "admin"
  const [adminTab, setAdminTab] = useState("courts");
  const [adminForms, setAdminForms] = useState({
    court: { name: "", type: "INDOOR", baseRate: 2000 },
    equipment: { name: "", rentalFee: 200, totalQuantity: 5 },
    coach: { name: "", bio: "", hourlyRate: 2200 },
    rule: { name: "", type: "SURCHARGE", scope: "COURT_TYPE", surcharge: 0, multiplier: 1.1 },
  });
  const [form, setForm] = useState({
    userName: "",
    userEmail: "",
    userPhone: "",
    courtId: "",
    coachId: "",
    durationMinutes: 60,
    startTime: "",
    waitlistIfFull: true,
    equipment: [],
  });

  useEffect(() => {
    refreshCatalogs();
  }, []);

  async function refreshCatalogs() {
    const [courtsRes, equipmentRes, coachesRes, bookingsRes, waitlistRes] = await Promise.all([
      fetch(`${API_BASE}/courts`).then((r) => r.json()),
      fetch(`${API_BASE}/equipment`).then((r) => r.json()),
      fetch(`${API_BASE}/coaches`).then((r) => r.json()),
      fetch(`${API_BASE}/bookings`).then((r) => r.json()),
      fetch(`${API_BASE}/waitlist`).then((r) => r.json()),
    ]);
    setCourts(courtsRes);
    setEquipment(equipmentRes);
    setCoaches(coachesRes);
    setBookings(bookingsRes);
    setWaitlist(waitlistRes);
  }

  const endTime = useMemo(() => {
    if (!form.startTime) return "";
    const start = new Date(form.startTime);
    const end = new Date(start.getTime() + Number(form.durationMinutes || 0) * 60000);
    return end.toISOString();
  }, [form.startTime, form.durationMinutes]);

  const equipmentPayload = useMemo(
    () => form.equipment.filter((e) => e.quantity > 0).map((e) => ({ equipmentId: e.id, quantity: e.quantity })),
    [form.equipment]
  );

  async function handleQuote() {
    if (!form.courtId || !form.startTime) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/price/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courtId: form.courtId,
          coachId: form.coachId || undefined,
          equipment: equipmentPayload,
          startTime: form.startTime,
          endTime,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to quote");
      setPricing(data);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.courtId || !form.startTime) {
      alert("Please pick court and start time");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          courtId: form.courtId,
          coachId: form.coachId || undefined,
          equipment: equipmentPayload,
          endTime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.message || "Booking failed");
      } else {
        setBookings((prev) => [data, ...prev]);
        alert("Booked!");
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  }

  function updateEquipment(id, quantity) {
    setForm((prev) => {
      const existing = prev.equipment.find((e) => e.id === id);
      const rest = prev.equipment.filter((e) => e.id !== id);
      return { ...prev, equipment: [...rest, { id, quantity }] };
    });
  }

  async function handleAdminSubmit(kind) {
    try {
      if (kind === "court") {
        await fetch(`${API_BASE}/admin/courts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(adminForms.court),
        });
      } else if (kind === "equipment") {
        await fetch(`${API_BASE}/admin/equipment`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(adminForms.equipment),
        });
      } else if (kind === "coach") {
        await fetch(`${API_BASE}/admin/coaches`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(adminForms.coach),
        });
      } else if (kind === "rule") {
        const cfg =
          adminForms.rule.scope === "COURT_TYPE"
            ? { courtTypes: [adminForms.rule.courtType || "INDOOR"], surcharge: Number(adminForms.rule.surcharge) }
            : adminForms.rule.scope === "TIME_RANGE"
              ? { startHour: Number(adminForms.rule.startHour || 0), endHour: Number(adminForms.rule.endHour || 24), multiplier: Number(adminForms.rule.multiplier || 1), daysOfWeek: [1, 2, 3, 4, 5, 6, 0] }
              : { multiplier: Number(adminForms.rule.multiplier || 1) };
        await fetch(`${API_BASE}/admin/pricing-rules`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: adminForms.rule.name,
            description: adminForms.rule.description,
            type: adminForms.rule.type,
            scope: adminForms.rule.scope,
            isActive: true,
            priority: Number(adminForms.rule.priority || 0),
            config: cfg,
          }),
        });
      }
      await refreshCatalogs();
      alert("Saved");
    } catch (err) {
      alert("Admin action failed: " + err.message);
    }
  }

  return (
    <div className="layout">
      <header>
        <h1>Court Booking</h1>
        <p>Book court, equipment, and coach with dynamic pricing.</p>
        <div className="view-switch">
          <button className={viewMode === "user" ? "active" : ""} type="button" onClick={() => setViewMode("user")}>
            User view
          </button>
          <button className={viewMode === "admin" ? "active" : ""} type="button" onClick={() => setViewMode("admin")}>
            Admin view
          </button>
        </div>
      </header>

      {viewMode === "user" && (
        <main className="grid">
          <section className="card">
            <h2>Make a Booking</h2>
            <form className="form" onSubmit={handleSubmit}>
              <label>
                Name
                <input value={form.userName} onChange={(e) => setForm({ ...form, userName: e.target.value })} required />
              </label>
              <label>
                Email
                <input value={form.userEmail} onChange={(e) => setForm({ ...form, userEmail: e.target.value })} />
              </label>
              <label>
                Phone
                <input value={form.userPhone} onChange={(e) => setForm({ ...form, userPhone: e.target.value })} />
              </label>

              <label>
                Court
                <select value={form.courtId} onChange={(e) => setForm({ ...form, courtId: e.target.value })} required>
                  <option value="">Select court</option>
                  {courts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.type})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Coach (optional)
                <select value={form.coachId} onChange={(e) => setForm({ ...form, coachId: e.target.value })}>
                  <option value="">No coach</option>
                  {coaches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (${(c.hourlyRate / 100).toFixed(2)}/hr)
                    </option>
                  ))}
                </select>
              </label>

              <div className="inline">
                <label>
                  Start time
                  <input
                    type="datetime-local"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    required
                  />
                </label>
                <label>
                  Duration (minutes)
                  <input
                    type="number"
                    min="30"
                    step="30"
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                  />
                </label>
              </div>

              <div className="equipment">
                <div className="inline-header">
                  <h3>Equipment</h3>
                  <span>(quantity per booking)</span>
                </div>
                {equipment.map((eq) => (
                  <div key={eq.id} className="equipment-row">
                    <span>
                      {eq.name} (${(eq.rentalFee / 100).toFixed(2)}) available: {eq.totalQuantity}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max={eq.totalQuantity}
                      value={form.equipment.find((e) => e.id === eq.id)?.quantity || 0}
                      onChange={(e) => updateEquipment(eq.id, Number(e.target.value))}
                    />
                  </div>
                ))}
              </div>

              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={form.waitlistIfFull}
                  onChange={(e) => setForm({ ...form, waitlistIfFull: e.target.checked })}
                />
                Auto join waitlist if slot is full
              </label>

              <div className="actions">
                <button type="button" onClick={handleQuote} disabled={loading}>
                  Get price
                </button>
                <button type="submit" disabled={loading}>
                  Confirm booking
                </button>
              </div>
              {pricing && (
                <div className="pricing">
                  <h4>Price breakdown</h4>
                  <ul>
                    <li>Court: ${(pricing.breakdown.baseCourt / 100).toFixed(2)}</li>
                    <li>Coach: ${(pricing.breakdown.coachFee / 100).toFixed(2)}</li>
                    <li>Equipment: ${(pricing.breakdown.equipmentFee / 100).toFixed(2)}</li>
                    <li>Pre-rules: ${(pricing.breakdown.preRuleTotal / 100).toFixed(2)}</li>
                    {pricing.breakdown.rules.map((r) => (
                      <li key={r.ruleId}>
                        {r.name}: {r.type === "multiplier" ? `x${r.multiplier}` : ""}
                        {r.delta ? ` (${(r.delta / 100).toFixed(2)})` : ""}
                      </li>
                    ))}
                    <li className="total">Total: ${(pricing.total / 100).toFixed(2)}</li>
                  </ul>
                </div>
              )}
            </form>
          </section>

          <section className="card">
            <h2>Recent Bookings</h2>
            <ul className="booking-list">
              {bookings.map((b) => (
                <li key={b.id}>
                  <div className="booking-row">
                    <strong>{b.court?.name}</strong>
                    <span>{new Date(b.startTime).toLocaleString()}</span>
                    <span>${(b.totalPrice / 100).toFixed(2)}</span>
                  </div>
                  <div className="booking-row sub">
                    {b.coach ? `Coach: ${b.coach.name}` : "No coach"} • Equipment items:{" "}
                    {b.equipmentItems.map((ei) => `${ei.quantity}x ${ei.equipment.name}`).join(", ") || "None"}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </main>
      )}

      {viewMode === "admin" && (
      <section className="card admin">
        <div className="admin-tabs">
          {["courts", "equipment", "coaches", "pricing", "waitlist"].map((t) => (
            <button key={t} className={adminTab === t ? "active" : ""} type="button" onClick={() => setAdminTab(t)}>
              {t}
            </button>
          ))}
        </div>

        {adminTab === "courts" && (
          <div className="admin-grid">
            <div>
              <h3>Add court</h3>
              <label>
                Name
                <input
                  value={adminForms.court.name}
                  onChange={(e) => setAdminForms((f) => ({ ...f, court: { ...f.court, name: e.target.value } }))}
                />
              </label>
              <label>
                Type
                <select
                  value={adminForms.court.type}
                  onChange={(e) => setAdminForms((f) => ({ ...f, court: { ...f.court, type: e.target.value } }))}
                >
                  <option value="INDOOR">INDOOR</option>
                  <option value="OUTDOOR">OUTDOOR</option>
                </select>
              </label>
              <label>
                Base rate (cents/hour)
                <input
                  type="number"
                  value={adminForms.court.baseRate}
                  onChange={(e) => setAdminForms((f) => ({ ...f, court: { ...f.court, baseRate: Number(e.target.value) } }))}
                />
              </label>
              <button type="button" onClick={() => handleAdminSubmit("court")}>
                Save court
              </button>
            </div>
            <div>
              <h3>Existing</h3>
              <ul className="list">
                {courts.map((c) => (
                  <li key={c.id}>
                    {c.name} ({c.type}) — ${(c.baseRate / 100).toFixed(2)}/hr
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {adminTab === "equipment" && (
          <div className="admin-grid">
            <div>
              <h3>Add equipment</h3>
              <label>
                Name
                <input
                  value={adminForms.equipment.name}
                  onChange={(e) => setAdminForms((f) => ({ ...f, equipment: { ...f.equipment, name: e.target.value } }))}
                />
              </label>
              <label>
                Rental fee (cents)
                <input
                  type="number"
                  value={adminForms.equipment.rentalFee}
                  onChange={(e) =>
                    setAdminForms((f) => ({ ...f, equipment: { ...f.equipment, rentalFee: Number(e.target.value) } }))
                  }
                />
              </label>
              <label>
                Total quantity
                <input
                  type="number"
                  value={adminForms.equipment.totalQuantity}
                  onChange={(e) =>
                    setAdminForms((f) => ({ ...f, equipment: { ...f.equipment, totalQuantity: Number(e.target.value) } }))
                  }
                />
              </label>
              <button type="button" onClick={() => handleAdminSubmit("equipment")}>
                Save equipment
              </button>
            </div>
            <div>
              <h3>Existing</h3>
              <ul className="list">
                {equipment.map((eq) => (
                  <li key={eq.id}>
                    {eq.name} — ${(eq.rentalFee / 100).toFixed(2)} (qty {eq.totalQuantity})
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {adminTab === "coaches" && (
          <div className="admin-grid">
            <div>
              <h3>Add coach</h3>
              <label>
                Name
                <input
                  value={adminForms.coach.name}
                  onChange={(e) => setAdminForms((f) => ({ ...f, coach: { ...f.coach, name: e.target.value } }))}
                />
              </label>
              <label>
                Bio
                <input
                  value={adminForms.coach.bio}
                  onChange={(e) => setAdminForms((f) => ({ ...f, coach: { ...f.coach, bio: e.target.value } }))}
                />
              </label>
              <label>
                Hourly rate (cents)
                <input
                  type="number"
                  value={adminForms.coach.hourlyRate}
                  onChange={(e) =>
                    setAdminForms((f) => ({ ...f, coach: { ...f.coach, hourlyRate: Number(e.target.value) } }))
                  }
                />
              </label>
              <button type="button" onClick={() => handleAdminSubmit("coach")}>
                Save coach
              </button>
            </div>
            <div>
              <h3>Existing</h3>
              <ul className="list">
                {coaches.map((c) => (
                  <li key={c.id}>
                    {c.name} — ${(c.hourlyRate / 100).toFixed(2)}/hr
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {adminTab === "pricing" && (
          <div className="admin-grid">
            <div>
              <h3>Add rule</h3>
              <label>
                Name
                <input
                  value={adminForms.rule.name}
                  onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, name: e.target.value } }))}
                />
              </label>
              <label>
                Type
                <select
                  value={adminForms.rule.type}
                  onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, type: e.target.value } }))}
                >
                  <option value="SURCHARGE">SURCHARGE</option>
                  <option value="MULTIPLIER">MULTIPLIER</option>
                </select>
              </label>
              <label>
                Scope
                <select
                  value={adminForms.rule.scope}
                  onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, scope: e.target.value } }))}
                >
                  <option value="COURT_TYPE">COURT_TYPE</option>
                  <option value="TIME_RANGE">TIME_RANGE</option>
                  <option value="WEEKDAY">WEEKDAY</option>
                  <option value="CUSTOM">CUSTOM</option>
                </select>
              </label>
              <label>
                Priority
                <input
                  type="number"
                  value={adminForms.rule.priority || 0}
                  onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, priority: Number(e.target.value) } }))}
                />
              </label>
              {adminForms.rule.scope === "COURT_TYPE" && (
                <label>
                  Court type
                  <select
                    value={adminForms.rule.courtType || "INDOOR"}
                    onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, courtType: e.target.value } }))}
                  >
                    <option value="INDOOR">INDOOR</option>
                    <option value="OUTDOOR">OUTDOOR</option>
                  </select>
                </label>
              )}
              {adminForms.rule.type === "SURCHARGE" && (
                <label>
                  Surcharge (cents, negative allowed)
                  <input
                    type="number"
                    value={adminForms.rule.surcharge}
                    onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, surcharge: Number(e.target.value) } }))}
                  />
                </label>
              )}
              {adminForms.rule.type === "MULTIPLIER" && (
                <label>
                  Multiplier
                  <input
                    type="number"
                    step="0.05"
                    value={adminForms.rule.multiplier}
                    onChange={(e) =>
                      setAdminForms((f) => ({ ...f, rule: { ...f.rule, multiplier: Number(e.target.value) } }))
                    }
                  />
                </label>
              )}
              {adminForms.rule.scope === "TIME_RANGE" && (
                <div className="inline">
                  <label>
                    Start hour (0-23)
                    <input
                      type="number"
                      min="0"
                      max="23"
                      value={adminForms.rule.startHour || 0}
                      onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, startHour: Number(e.target.value) } }))}
                    />
                  </label>
                  <label>
                    End hour (0-23)
                    <input
                      type="number"
                      min="1"
                      max="24"
                      value={adminForms.rule.endHour || 24}
                      onChange={(e) => setAdminForms((f) => ({ ...f, rule: { ...f.rule, endHour: Number(e.target.value) } }))}
                    />
                  </label>
                </div>
              )}
              <button type="button" onClick={() => handleAdminSubmit("rule")}>
                Save rule
              </button>
            </div>
            <div>
              <h3>Active rules</h3>
              <ul className="list">
                {pricing && pricing.breakdown?.rules?.length === 0 && <li>No applied rules in last quote.</li>}
                {!pricing && <li>Use “Get price” to see applied rules, or check DB.</li>}
              </ul>
            </div>
          </div>
        )}

        {adminTab === "waitlist" && (
          <div className="admin-grid">
            <div>
              <h3>Waitlist entries</h3>
              <ul className="list">
                {waitlist.map((w) => (
                  <li key={w.id}>
                    {w.userName} — {new Date(w.startTime).toLocaleString()} to {new Date(w.endTime).toLocaleString()}{" "}
                    ({w.desiredCourt?.name || w.desiredType || "Any"}) — {w.status}
                  </li>
                ))}
                {!waitlist.length && <li>No waitlist entries.</li>}
              </ul>
            </div>
            <div>
              <h3>Note</h3>
              <p style={{ color: "#475569" }}>
                Waitlist entries are created when a slot is full and user opted to waitlist. On cancellation, you can
                manually promote the next entry (not automated yet).
              </p>
            </div>
          </div>
        )}
      </section>
      )}
    </div>
  );
}

export default App;

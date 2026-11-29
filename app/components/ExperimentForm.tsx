"use client";

import type { Dispatch, SetStateAction } from "react";

type CustomParameter = { name: string; value: string; unit: string };

type FormData = {
  editingId: string | null; name: string; setName: Dispatch<SetStateAction<string>>;
  type: string; setType: Dispatch<SetStateAction<string>>; temperature: string; setTemperature: Dispatch<SetStateAction<string>>;
  ph: string; setPh: Dispatch<SetStateAction<string>>; hours: string; setHours: Dispatch<SetStateAction<string>>;
  concentration: string; setConcentration: Dispatch<SetStateAction<string>>; result: string; setResult: Dispatch<SetStateAction<string>>;
  customParameters: CustomParameter[]; setCustomParameters: Dispatch<SetStateAction<CustomParameter[]>>;
  error: string; resetForm: () => void; setShowForm: Dispatch<SetStateAction<boolean>>;
  saveExperiment: (event: React.FormEvent<HTMLFormElement>) => void;
};

export default function ExperimentForm({ data }: { data: FormData }) {
  const { editingId, name, setName, type, setType, temperature, setTemperature,
    ph, setPh, hours, setHours, concentration, setConcentration, result, setResult,
    customParameters, setCustomParameters, error, resetForm, setShowForm, saveExperiment } = data;
  return (
          <section className="form-card">
            <h2>
              {editingId ? "Edit experiment" : "Create an experiment"}
            </h2>

            <form onSubmit={saveExperiment}>
              <label>
                Experiment name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Enzyme Activity Test"
                  maxLength={120}
                  required
                />
              </label>

              <label>
                Research category
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                >
                  <option>Biotechnology</option>
                  <option>Biochemistry</option>
                  <option>Cell Biology</option>
                  <option>Microbiology</option>
                </select>
              </label>

              <label>
                Temperature (°C)
                <input
                  type="number"
                  step="any"
                  value={temperature}
                  onChange={(event) =>
                    setTemperature(event.target.value)
                  }
                />
              </label>

              <label>
                pH
                <input
                  type="number"
                  min="0"
                  max="14"
                  step="0.1"
                  value={ph}
                  onChange={(event) => setPh(event.target.value)}
                />
              </label>

              <label>
                Duration (hours)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={hours}
                  onChange={(event) => setHours(event.target.value)}
                />
              </label>

              <label>
                Concentration (%)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={concentration}
                  onChange={(event) =>
                    setConcentration(event.target.value)
                  }
                />
              </label>

              <label>
                Result (%), optional
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={result}
                  onChange={(event) => setResult(event.target.value)}
                  placeholder="Leave empty if not available"
                />
              </label>

              <div style={{ gridColumn: "1 / -1", borderTop: "1px solid #e5e7eb", paddingTop: "16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
                  <div>
                    <strong>Additional parameters</strong>
                    <p style={{ margin: "4px 0 0", color: "#718096", fontSize: "13px" }}>
                      Add measurements specific to your laboratory, such as pressure, humidity, mass or optical density.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setCustomParameters((previous) => [...previous, { name: "", value: "", unit: "" }])}
                  >
                    + Add parameter
                  </button>
                </div>
                {customParameters.map((parameter, index) => (
                  <div key={index} style={{ display: "grid", gridTemplateColumns: "minmax(120px, 1.5fr) minmax(100px, 1fr) minmax(80px, .7fr) auto", gap: "10px", marginBottom: "10px" }}>
                    <input
                      aria-label={`Parameter ${index + 1} name`}
                      value={parameter.name}
                      onChange={(event) => setCustomParameters((previous) => previous.map((item, i) => i === index ? { ...item, name: event.target.value } : item))}
                      placeholder="Parameter name"
                      maxLength={80}
                    />
                    <input
                      aria-label={`Parameter ${index + 1} value`}
                      value={parameter.value}
                      onChange={(event) => setCustomParameters((previous) => previous.map((item, i) => i === index ? { ...item, value: event.target.value } : item))}
                      placeholder="Value"
                      maxLength={100}
                    />
                    <input
                      aria-label={`Parameter ${index + 1} unit`}
                      value={parameter.unit}
                      onChange={(event) => setCustomParameters((previous) => previous.map((item, i) => i === index ? { ...item, unit: event.target.value } : item))}
                      placeholder="Unit (optional)"
                      maxLength={20}
                    />
                    <button
                      type="button"
                      className="secondary-button"
                      aria-label={`Remove parameter ${index + 1}`}
                      onClick={() => setCustomParameters((previous) => previous.filter((_, i) => i !== index))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {error && (
                <p
                  role="alert"
                  style={{
                    gridColumn: "1 / -1",
                    color: "#b42318",
                  }}
                >
                  {error}
                </p>
              )}

              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    resetForm();
                    setShowForm(false);
                  }}
                >
                  Cancel
                </button>

                <button className="primary-button" type="submit">
                  {editingId ? "Save changes" : "Create experiment"}
                </button>
              </div>
            </form>
          </section>
  );
}

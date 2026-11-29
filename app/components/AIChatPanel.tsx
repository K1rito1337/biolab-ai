"use client";

import type { FormEvent } from "react";

type Message = { role: "user" | "assistant"; content: string };

export default function AIChatPanel({
  messages, input, loading, error, onInputChange, onSubmit,
}: {
  messages: Message[];
  input: string;
  loading: boolean;
  error: string;
  onInputChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section className="analysis-page">
      <section className="feature-card" style={{ textAlign: "left" }}>
        <div className="section-header" style={{ justifyContent: "flex-start", textAlign: "left" }}>
          <div>
            <h2>Ask BioLab AI</h2>
            <p>Ask questions about your saved experiments. Answers are generated using the experiment records in your database.</p>
          </div>
        </div>
        <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "12px", margin: "20px 0" }}>
          {messages.length === 0 && <p style={{ color: "#718096" }}>Try asking: “Summarize my experiments” or “What should I compare in my next experiment?”</p>}
          {messages.map((message, index) => (
            <div key={`${message.role}-${index}`} style={{ alignSelf: message.role === "user" ? "flex-end" : "stretch", maxWidth: message.role === "user" ? "85%" : "100%", padding: "14px 16px", borderRadius: "12px", background: message.role === "user" ? "#e7f5ec" : "#f5f7f8", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              <strong style={{ display: "block", marginBottom: "6px" }}>{message.role === "user" ? "You" : "BioLab AI"}</strong>
              {message.content}
            </div>
          ))}
          {loading && <p role="status" style={{ color: "#718096" }}>BioLab AI is thinking...</p>}
        </div>
        {error && <p role="alert" style={{ color: "#b42318" }}>{error}</p>}
        <form onSubmit={onSubmit} style={{ display: "flex", gap: "10px", alignItems: "stretch" }}>
          <input value={input} onChange={(event) => onInputChange(event.target.value)} placeholder="Ask a question about your experiments..." maxLength={2000} aria-label="Ask BioLab AI a question" disabled={loading} required style={{ flex: 1, minWidth: 0 }} />
          <button className="primary-button" type="submit" disabled={loading || !input.trim()}>{loading ? "Thinking..." : "Ask AI"}</button>
        </form>
        <p style={{ color: "#718096", fontSize: "12px", marginTop: "12px" }}>AI-generated answers can be inaccurate. Verify scientific conclusions before using them.</p>
      </section>
    </section>
  );
}

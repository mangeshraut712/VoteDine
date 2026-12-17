import Link from "next/link";

export default function NotFound() {
  return (
    <section aria-labelledby="missing-title" style={{ maxWidth: 680, margin: "12vh auto", padding: "2rem", textAlign: "left" }}>
      <p style={{ color: "#9c321a", font: "600 14px ui-monospace, monospace" }}>VoteDine · 404</p>
      <h1 id="missing-title" style={{ fontFamily: "Georgia, serif", fontSize: "clamp(2.3rem, 6vw, 4rem)", lineHeight: 1.05, margin: "1rem 0" }}>
        This table is empty.
      </h1>
      <p style={{ lineHeight: 1.6 }}>The page may have moved. Start a new dinner vote or open a room from your invitation.</p>
      <Link href="/" style={{ display: "inline-block", marginTop: 24, padding: "14px 20px", background: "#9c321a", color: "#fff", borderRadius: 6 }}>
        Back to VoteDine
      </Link>
    </section>
  );
}

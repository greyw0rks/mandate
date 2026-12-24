import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

export default function NotFound() {
  return (
    <main className="not-found-page">
      <div className="not-found-card">
        <span><ShieldAlert size={26} /></span>
        <small>404 · Route not found</small>
        <h1>That page is outside the mandate.</h1>
        <p>The authorization boundary does not include this route. Return to the landing page or open the consumer app.</p>
        <div>
          <Link href="/" className="btn btn-lime"><ArrowLeft size={15} /> Back to home</Link>
          <Link href="/app" className="btn btn-glass">Open app</Link>
        </div>
      </div>
    </main>
  );
}

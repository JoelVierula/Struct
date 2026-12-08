import "./success.css";

export default function Success() {
  return (
    <div className="success-page">
      <main className="success-card">
        <svg
          className="success-icon"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="32" cy="32" r="30" stroke="#1054E4" strokeWidth="4" />
          <path
            d="M19 33l9 9 17-19"
            stroke="#1054E4"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <h1 className="success-title">Payment went through</h1>

        <a className="success-btn" href="/">
          Back to home
        </a>
      </main>
    </div>
  );
}
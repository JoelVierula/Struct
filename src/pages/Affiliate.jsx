import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import "./Affiliate.css";

const ONBOARDING_URL =
  "https://omigxszvhmgeorbupspa.supabase.co/functions/v1/affiliate-onboarding";

// Amounts are stored in cents, so 600 becomes €6.00
const formatMoney = (cents, currency = "eur") =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency: String(currency).toUpperCase(),
  }).format((Number(cents) || 0) / 100);

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString() : "";

const STATUS_LABELS = {
  pending: "Pending",
  approved: "Approved",
  paid: "Paid",
  reversed: "Refunded",
};

export default function Affiliate() {
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [commissions, setCommissions] = useState([]);
  const [payout, setPayout] = useState({ stripe_account_id: null, payouts_enabled: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [payoutLoading, setPayoutLoading] = useState(false);

  // Set by Stripe's form when the affiliate comes back to this page
  const onboardingResult = new URLSearchParams(window.location.search).get("onboarding");

  useEffect(() => {
    const load = async () => {
      const { data: sessionData } = await supabase.auth.getSession();

      // Must be logged in
      if (!sessionData.session) {
        navigate("/");
        return;
      }

      // Totals for the logged-in affiliate (null if the user is not an affiliate)
      const { data, error: statsError } = await supabase.rpc("get_affiliate_stats");

      if (statsError) {
        console.error(statsError);
        setError("Could not load your affiliate stats.");
        setLoading(false);
        return;
      }

      setStats(data);

      if (data) {
        // Their own commission rows (the database only returns their own)
        const { data: rows, error: rowsError } = await supabase
          .from("commissions")
          .select("id, amount_paid, commission_amount, currency, status, payable_after, created_at")
          .order("created_at", { ascending: false })
          .limit(50);

        if (rowsError) {
          console.error(rowsError);
        } else {
          setCommissions(rows || []);
        }

        // Their payout setup status (the database only returns their own row)
        const { data: affiliateRows } = await supabase
          .from("affiliates")
          .select("stripe_account_id, payouts_enabled")
          .limit(1);

        if (affiliateRows && affiliateRows.length > 0) {
          const row = affiliateRows[0];
          setPayout(row);

          // Started the form but not marked as ready yet: ask Stripe for the latest status
          if (row.stripe_account_id && !row.payouts_enabled) {
            try {
              const res = await fetch(ONBOARDING_URL, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${sessionData.session.access_token}`,
                },
                body: JSON.stringify({ action: "refresh" }),
              });

              const result = await res.json();

              if (result.payouts_enabled) {
                setPayout({ ...row, payouts_enabled: true });
              }
            } catch (err) {
              console.error("Could not refresh payout status:", err);
            }
          }
        }
      }

      setLoading(false);
    };

    load();
  }, [navigate]);

  const affiliateLink = stats ? `${window.location.origin}/?ref=${stats.code}` : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(affiliateLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Could not copy. Select the link and copy it by hand.");
    }
  };

  // Sends the affiliate to Stripe's hosted form for identity and bank details
  const startPayoutSetup = async () => {
    setPayoutLoading(true);

    const { data: sessionData } = await supabase.auth.getSession();

    if (!sessionData?.session) {
      setPayoutLoading(false);
      navigate("/");
      return;
    }

    try {
      const res = await fetch(ONBOARDING_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
      });

      const result = await res.json();

      if (result.url) {
        window.location.href = result.url;
        return;
      }

      alert(result.error || "Could not start the payout setup.");
    } catch (err) {
      console.error(err);
      alert("Could not start the payout setup.");
    }

    setPayoutLoading(false);
  };

  return (
    <div className="affiliate-page">
      <div className="affiliate-container">
        <div className="affiliate-header">
          <h1 className="affiliate-title">Affiliate dashboard</h1>
          <button className="affiliate-btn" onClick={() => navigate("/home")}>
            Back to app
          </button>
        </div>

        {loading && <p className="affiliate-text">Loading...</p>}

        {!loading && error && (
          <p className="affiliate-text affiliate-error">{error}</p>
        )}

        {!loading && !error && !stats && (
          <p className="affiliate-text">You are not an affiliate yet.</p>
        )}

        {!loading && !error && stats && (
          <>
            {/* LINK */}
            <div className="affiliate-card affiliate-card-wide">
              <div className="affiliate-label">
                Your affiliate link ({Math.round(Number(stats.commission_rate) * 100)}% commission)
              </div>
              <div className="affiliate-row">
                <code className="affiliate-link">{affiliateLink}</code>
                <button className="affiliate-btn" onClick={copyLink}>
                  {copied ? "Copied!" : "Copy link"}
                </button>
              </div>
            </div>

            {/* PAYOUT SETUP */}
            <div className="affiliate-card affiliate-card-wide">
              <div className="affiliate-label">Payouts</div>

              {onboardingResult === "done" && !payout.payouts_enabled && (
                <p className="affiliate-text">
                  Thanks! Stripe is checking your details. This can take a moment.
                </p>
              )}

              {payout.payouts_enabled ? (
                <p className="affiliate-text">Your payout details are set up.</p>
              ) : (
                <div className="affiliate-row">
                  <span>
                    {payout.stripe_account_id
                      ? "Your payout setup is not finished yet."
                      : "To get paid, set up your payout details with Stripe."}
                  </span>
                  <button
                    className="affiliate-btn"
                    onClick={startPayoutSetup}
                    disabled={payoutLoading}
                  >
                    {payoutLoading
                      ? "Loading..."
                      : payout.stripe_account_id
                      ? "Continue payout setup"
                      : "Set up payouts"}
                  </button>
                </div>
              )}
            </div>

            {/* TOTALS */}
            <div className="affiliate-stats">
              <div className="affiliate-card">
                <div className="affiliate-label">Signups</div>
                <div className="affiliate-value">{stats.signups}</div>
              </div>
              <div className="affiliate-card">
                <div className="affiliate-label">Paying customers</div>
                <div className="affiliate-value">{stats.paying_customers}</div>
              </div>
              <div className="affiliate-card">
                <div className="affiliate-label">Pending earnings</div>
                <div className="affiliate-value">
                  {formatMoney(stats.pending_amount, stats.currency)}
                </div>
              </div>
              <div className="affiliate-card">
                <div className="affiliate-label">Paid out</div>
                <div className="affiliate-value">
                  {formatMoney(stats.paid_amount, stats.currency)}
                </div>
              </div>
            </div>

            {/* COMMISSIONS */}
            <h2 className="affiliate-subtitle">Commissions</h2>

            {commissions.length === 0 ? (
              <p className="affiliate-text affiliate-muted">No commissions yet.</p>
            ) : (
              <div className="affiliate-table-wrap">
                <table className="affiliate-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Payment</th>
                      <th>Your commission</th>
                      <th>Status</th>
                      <th>Payable after</th>
                    </tr>
                  </thead>
                  <tbody>
                    {commissions.map((c) => (
                      <tr key={c.id}>
                        <td>{formatDate(c.created_at)}</td>
                        <td>{formatMoney(c.amount_paid, c.currency)}</td>
                        <td>{formatMoney(c.commission_amount, c.currency)}</td>
                        <td>{STATUS_LABELS[c.status] || c.status}</td>
                        <td>
                          {c.status === "reversed" ? "" : formatDate(c.payable_after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="affiliate-note">
              Commissions become payable 30 days after the payment. If a payment is
              refunded, its commission is cancelled.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
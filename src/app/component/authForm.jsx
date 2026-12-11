"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getPostLoginPath } from "@/lib/auth";
import {
  isValidAdminPin,
  isValidPhone,
  loginCheckPhone,
  loginSendOtp,
} from "@/lib/loginApi";
import styles from "./authForm.module.css";

const OTP_MS = 2 * 60 * 1000;

function formatTimer(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export default function AuthForm({ theme = "default" }) {
  const router = useRouter();
  const { loginWithOtp, loginWithPassword } = useAuth();
  const isApp = theme === "app";

  const [phone, setPhone] = useState("");
  const [phoneStatus, setPhoneStatus] = useState(null);
  const [checking, setChecking] = useState(false);

  // broker OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState(null);
  const [otpUntil, setOtpUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [sending, setSending] = useState(false);

  // admin password
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [alert, setAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const showAlert = (title, message) => {
    setAlert({ title, message });
  };

  useEffect(() => {
    if (!otpUntil) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [otpUntil]);

  const resetDownstream = () => {
    setPhoneStatus(null);
    setOtpSent(false);
    setOtp("");
    setDemoOtp(null);
    setOtpUntil(0);
    setPassword("");
  };

  const handlePhoneChange = (value) => {
    const digits = value.replace(/\D/g, "").slice(0, 10);
    setPhone(digits);
    resetDownstream();
  };

  const handleCheckPhone = async () => {
    if (!isValidPhone(phone)) {
      showAlert("Check mobile number", "Enter a valid 10-digit mobile number.");
      return;
    }

    setChecking(true);
    try {
      const data = await loginCheckPhone(phone);
      setPhoneStatus(data);
      if (!data.canLogin) {
        showAlert(
          "Unable to sign in",
          data.message || "We could not continue with this number."
        );
      }
    } catch (err) {
      setPhoneStatus(null);
      showAlert(
        "Unable to sign in",
        err.message || "Something went wrong. Please try again."
      );
    } finally {
      setChecking(false);
    }
  };

  const handleSendOtp = async () => {
    setSending(true);
    try {
      const data = await loginSendOtp(phone);
      setOtpSent(true);
      setOtp("");
      setDemoOtp(data.demoOtp || null);
      setOtpUntil(Date.now() + OTP_MS);
    } catch (err) {
      showAlert(
        "Unable to send code",
        err.message || "Could not send the code. Please try again."
      );
    } finally {
      setSending(false);
    }
  };

  const handleBrokerLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await loginWithOtp(phone, otp);
      router.replace(getPostLoginPath(data.user));
    } catch (err) {
      showAlert(
        "Incorrect code",
        err.message || "The code you entered is incorrect. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    if (!isValidAdminPin(password)) {
      showAlert("Check password", "Password must be exactly 4 digits.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await loginWithPassword(phone, password);
      router.replace(getPostLoginPath(data.user));
    } catch (err) {
      showAlert(
        "Unable to sign in",
        err.message || "Incorrect password. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isAdminPath =
    phoneStatus?.canLogin &&
    phoneStatus?.type === "admin" &&
    phoneStatus?.next === "password";
  const isBrokerPath =
    phoneStatus?.canLogin &&
    phoneStatus?.type === "broker" &&
    phoneStatus?.next === "otp";

  const otpLeft = otpUntil - now;
  const canResend = otpSent && otpLeft <= 0;

  const changeNumber = () => {
    setOtpSent(false);
    setOtp("");
    setDemoOtp(null);
    setOtpUntil(0);
    setPassword("");
    setPhoneStatus(null);
  };

  return (
    <>
    <form
      className={`${styles.form} ${isApp ? styles.app : ""}`}
      onSubmit={isAdminPath ? handleAdminLogin : handleBrokerLogin}
      noValidate
    >
      <div className={styles.field}>
        <label htmlFor="phone">Mobile number</label>
        <input
          id="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          value={phone}
          onChange={(e) => handlePhoneChange(e.target.value)}
          placeholder="10-digit mobile"
          disabled={Boolean(isAdminPath || otpSent)}
          required
        />
      </div>

      {!phoneStatus?.canLogin ? (
        <button
          type="button"
          className={styles.submit}
          disabled={checking || !isValidPhone(phone)}
          onClick={handleCheckPhone}
        >
          {checking ? "Checking…" : isApp ? "Continue →" : "Continue"}
        </button>
      ) : null}

      {isAdminPath ? (
        <>
          <p className={styles.fieldOk}>
            Enter your 4-digit password.
          </p>
          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor="admin-password">Password</label>
              <button
                type="button"
                className={styles.toggle}
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              inputMode="numeric"
              autoComplete="current-password"
              value={password}
              onChange={(e) =>
                setPassword(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="4-digit password"
              required
            />
          </div>
          <p className={styles.footerNote} style={{ textAlign: "left" }}>
            Forgot password? Contact a super admin.
          </p>
          <button
            type="button"
            className={styles.linkBtn}
            onClick={changeNumber}
          >
            Change number
          </button>
          <button
            type="submit"
            className={styles.submit}
            disabled={submitting || !isValidAdminPin(password)}
          >
            {submitting
              ? "Signing in…"
              : isApp
                ? "Sign In →"
                : "Sign in"}
          </button>
        </>
      ) : null}

      {isBrokerPath && !otpSent ? (
        <>
          <p className={styles.fieldOk}>
            Number registered. Send OTP to sign in.
          </p>
          <button
            type="button"
            className={styles.submit}
            disabled={sending}
            onClick={handleSendOtp}
          >
            {sending ? "Sending…" : "Send OTP"}
          </button>
          <button
            type="button"
            className={styles.linkBtn}
            onClick={changeNumber}
          >
            Change number
          </button>
        </>
      ) : null}

      {isBrokerPath && otpSent ? (
        <>
          <div className={styles.otpBlock}>
            {demoOtp ? (
              <p className={styles.otpHint}>
                Demo OTP: <strong>{demoOtp}</strong>
              </p>
            ) : (
              <p className={styles.otpHint}>OTP sent to +91 {phone}</p>
            )}

            <div className={styles.field}>
              <label htmlFor="otp">OTP</label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="4-digit OTP"
                className={styles.otpInputWide}
                required
              />
            </div>

            <div className={styles.otpMeta}>
              {otpLeft > 0 ? (
                <span className={styles.timer}>
                  Resend in {formatTimer(otpLeft)}
                </span>
              ) : (
                <button
                  type="button"
                  className={styles.linkBtn}
                  disabled={sending || !canResend}
                  onClick={handleSendOtp}
                >
                  {sending ? "Sending…" : "Resend OTP"}
                </button>
              )}
              <button
                type="button"
                className={styles.linkBtn}
                onClick={changeNumber}
              >
                Change number
              </button>
            </div>
          </div>

          <button
            type="submit"
            className={styles.submit}
            disabled={submitting || otp.length !== 4}
          >
            {submitting
              ? "Signing in…"
              : isApp
                ? "Sign In →"
                : "Sign in"}
          </button>
        </>
      ) : null}

      {isApp ? (
        <p className={styles.secureHint}>
          <span className={styles.secureHintIcon} aria-hidden>
            ✓
          </span>
          {isAdminPath
            ? "Secure access · 4-digit PIN"
            : "Secure OTP · Valid for 2 minutes"}
        </p>
      ) : null}

      <p className={styles.footerNote}>
        New partner?{" "}
        <Link href="/register">
          {isApp ? "Register now →" : "Register"}
        </Link>
      </p>
    </form>

      {alert ? (
        <div className={styles.alertOverlay} role="presentation">
          <button
            type="button"
            className={styles.alertBackdrop}
            aria-label="Close"
            onClick={() => setAlert(null)}
          />
          <div className={styles.alertModal} role="dialog" aria-modal="true">
            <h2 className={styles.alertTitle}>{alert.title}</h2>
            <p className={styles.alertCopy}>{alert.message}</p>
            <div className={styles.alertActions}>
              <button
                type="button"
                className={styles.alertClose}
                onClick={() => setAlert(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Alert,
  Anchor,
  Button,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { KeyRound, Lock, Mail } from "lucide-react";
import { api } from "../../lib/api";
import AuthPageLayout from "../../component/AuthPageLayout";

const getErrorMessage = (error) => {
  const payload = error.response?.data;
  return typeof payload === "string"
    ? payload
    : payload?.message || "The studio server is not responding.";
};

const RESEND_COOLDOWN_SECONDS = 60;

const ForgotPasswordPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState(() =>
    typeof location.state?.email === "string" ? location.state.email : ""
  );
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;

    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => Math.max(0, seconds - 1)),
      1000
    );
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const requestOtp = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    setEmail(normalizedEmail);
    setErrorMessage("");
    setMessage("");
    setLoading(true);

    try {
      await api.post("/users/forgot-password", { email: normalizedEmail });
      setOtp("");
      setResetToken("");
      setPassword("");
      setConfirmPassword("");
      setStep("otp");
      setResendSeconds(RESEND_COOLDOWN_SECONDS);
      setMessage(
        "If an account exists for this email, a verification code has been sent."
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (event) => {
    event.preventDefault();
    await requestOtp();
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    setLoading(true);

    try {
      const response = await api.post("/users/verify-reset-otp", {
        email,
        otp: otp.trim(),
      });
      const nextResetToken = response.data?.resetToken;

      if (!nextResetToken) {
        setErrorMessage("The server did not confirm the verification code.");
        return;
      }

      setResetToken(nextResetToken);
      setStep("password");
      setMessage("Code verified. Set a new password.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");

    if (password.length < 8) {
      setErrorMessage("Your password must be at least 8 characters.");
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setErrorMessage("Your password must be no more than 72 bytes.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/users/reset-password", {
        email,
        resetToken,
        newPassword: password,
      });
      navigate("/login", {
        replace: true,
        state: { passwordResetSuccess: true },
      });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <>
      {message && (
        <Alert color="green" variant="light" mb="md">
          {message}
        </Alert>
      )}
      {errorMessage && (
        <Alert color="red" variant="light" mb="md">
          {errorMessage}
        </Alert>
      )}

      {step === "email" && (
        <form onSubmit={handleRequestOtp}>
          <Stack className="auth-form-fields">
            <TextInput
              label="Email"
              placeholder="you@email.com"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
              leftSection={<Mail size={16} />}
              autoComplete="email"
            />
            <Button type="submit" color="dark" loading={loading} fullWidth className="auth-submit">
              Send verification code
            </Button>
          </Stack>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={handleVerifyOtp}>
          <Stack className="auth-form-fields">
            <TextInput
              label="Verification code"
              placeholder="Enter the 6-digit code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              required
              value={otp}
              onChange={(event) =>
                setOtp(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))
              }
              leftSection={<KeyRound size={16} />}
            />
            <Button type="submit" color="dark" loading={loading} fullWidth className="auth-submit">
              Verify code
            </Button>
            <Button
              type="button"
              variant="subtle"
              color="dark"
              loading={loading}
              disabled={loading || resendSeconds > 0}
              onClick={requestOtp}
            >
              {resendSeconds > 0
                ? `Resend code in ${resendSeconds}s`
                : "Resend code"}
            </Button>
            <Anchor
              component="button"
              type="button"
              size="sm"
              c="dark"
              onClick={() => {
                setStep("email");
                setOtp("");
                setResetToken("");
                setPassword("");
                setConfirmPassword("");
                setMessage("");
                setErrorMessage("");
              }}
            >
              Change email address
            </Anchor>
          </Stack>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={handleResetPassword}>
          <Stack className="auth-form-fields">
            <PasswordInput
              label="New password"
              placeholder="At least 8 characters"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              leftSection={<Lock size={16} />}
            />
            <PasswordInput
              label="Confirm new password"
              placeholder="Enter your new password again"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.currentTarget.value)}
              leftSection={<Lock size={16} />}
            />
            <Button type="submit" color="dark" loading={loading} fullWidth className="auth-submit">
              Update password
            </Button>
          </Stack>
        </form>
      )}

      <Text size="sm" ta="center" mt="md" className="auth-form-switch">
        Remember your password?{" "}
        <Anchor component={Link} to="/login" fw={600} c="dark">
          Sign in
        </Anchor>
      </Text>
    </>
  );

  const pageContent = {
    email: {
      eyebrow: "ACCOUNT RECOVERY",
      title: "Forgot password?",
      description: "Enter the email linked to your account and we’ll send a verification code.",
    },
    otp: {
      eyebrow: "VERIFY YOUR EMAIL",
      title: "Check your inbox",
      description: `Enter the 6-digit verification code sent to ${email}.`,
    },
    password: {
      eyebrow: "SECURE YOUR ACCOUNT",
      title: "Choose a new password",
      description: "Set a new password for your Singha Handicraft account.",
    },
  }[step];

  return (
    <AuthPageLayout {...pageContent}>
      {content}
    </AuthPageLayout>
  );
};

export default ForgotPasswordPage;

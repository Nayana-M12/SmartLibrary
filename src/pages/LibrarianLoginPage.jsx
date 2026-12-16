import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Info, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '../layouts/AuthLayout';
import { FormField, Input } from '../components/ui/FormField';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/useToast';
import { signIn } from '../utils/api';

export function LibrarianLoginPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.email.trim()) {
      nextErrors.email = 'Official email is required.';
    }
    if (!form.password.trim()) {
      nextErrors.password = 'Password is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await signIn(form.email.trim(), form.password, 'librarian');
      navigate('/librarian/dashboard', { replace: true });
    } catch (error) {
      showToast({
        title: 'Sign-in failed',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      badge="Admin / Staff Access"
      title="Librarian Portal Login"
      subtitle="Sign in with your library staff credentials to manage books, physical copies, floor maps, and circulation."
    >
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-violet-400/20 bg-violet-500/10 p-3 text-xs text-violet-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
        <span>
          Sign in with the official email registered to your librarian account.
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField
          label="Official Email"
          htmlFor="staff-id"
          error={errors.email}
          required
        >
          <Input
            id="staff-email"
            type="email"
            value={form.email}
            onChange={(e) => {
              setForm((p) => ({ ...p, email: e.target.value }));
              if (errors.email) setErrors((p) => ({ ...p, email: '' }));
            }}
            placeholder="librarian@university.edu"
            error={errors.email}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="staff-password"
          error={errors.password}
          required
        >
          <Input
            id="staff-password"
            type="password"
            value={form.password}
            onChange={(e) => {
              setForm((p) => ({ ...p, password: e.target.value }));
              if (errors.password) setErrors((p) => ({ ...p, password: '' }));
            }}
            placeholder="Enter your password"
            error={errors.password}
          />
        </FormField>

        <Button
          type="submit"
          variant="violet"
          size="lg"
          icon={ShieldCheck}
          className="w-full"
          disabled={submitting}
        >
          {submitting ? 'Signing in…' : 'Enter Librarian Portal'}
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-400">
        <Link
          to="/signup/librarian"
          className="font-medium text-violet-300 hover:text-violet-200"
        >
          New librarian? Sign up
        </Link>
        <Link
          to="/login/student"
          className="font-medium text-slate-300 hover:text-white"
        >
          Student Login →
        </Link>
      </div>
    </AuthLayout>
  );
}

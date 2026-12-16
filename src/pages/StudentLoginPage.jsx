import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, Info } from 'lucide-react';
import { AuthLayout } from '../layouts/AuthLayout';
import { FormField, Input } from '../components/ui/FormField';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/useToast';
import { signIn } from '../utils/api';

export function StudentLoginPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.email.trim()) {
      nextErrors.email = 'University email is required.';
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
      await signIn(form.email.trim(), form.password, 'student');
      navigate('/student/dashboard', { replace: true });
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
      badge="Student Access"
      title="Student Portal Login"
      subtitle="Sign in with your university email to access book search, indoor navigation, and circulation status."
    >
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-3 text-xs text-cyan-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <span>
          Sign in with the university email registered to your library account.
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField
          label="University Email"
          htmlFor="student-id"
          error={errors.email}
          required
        >
          <Input
            id="student-email"
            type="email"
            value={form.email}
            onChange={(e) => {
              setForm((p) => ({ ...p, email: e.target.value }));
              if (errors.email) setErrors((p) => ({ ...p, email: '' }));
            }}
            placeholder="student@university.edu"
            error={errors.email}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="student-password"
          error={errors.password}
          required
        >
          <Input
            id="student-password"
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
          variant="cyan"
          size="lg"
          icon={GraduationCap}
          className="w-full"
          disabled={submitting}
        >
          {submitting ? 'Signing in…' : 'Enter Student Portal'}
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-400">
        <Link
          to="/signup/student"
          className="font-medium text-cyan-300 hover:text-cyan-200"
        >
          New student? Sign up
        </Link>
        <Link
          to="/login/librarian"
          className="font-medium text-slate-300 hover:text-white"
        >
          Librarian Login →
        </Link>
      </div>
    </AuthLayout>
  );
}

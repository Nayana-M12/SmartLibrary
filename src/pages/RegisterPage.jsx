import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '../layouts/AuthLayout';
import { FormField, Input, PasswordInput } from '../components/ui/FormField';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/useToast';
import { registerAccount, signIn } from '../utils/api';

export function RegisterPage({ role }) {
  const isStudent = role === 'student';
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: '',
    email: '',
    department: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: '' }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const nextErrors = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Enter your full name.';
    if (!/^.+@.+\..+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.department.trim().length < 2) {
      nextErrors.department = isStudent
        ? 'Enter your department.'
        : 'Enter the staff section you work in.';
    }
    if (form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await registerAccount({
        name: form.name.trim(),
        email: form.email.trim(),
        department: form.department.trim(),
        password: form.password,
        role,
      });
      await signIn(form.email.trim(), form.password, role);
      showToast({
        title: 'Account created',
        description: `Signed in as ${isStudent ? 'a student' : 'a librarian'}.`,
        tone: 'success',
      });
      navigate(isStudent ? '/student/dashboard' : '/librarian/dashboard', {
        replace: true,
      });
    } catch (error) {
      showToast({
        title: 'Sign-up failed',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const loginPath = isStudent ? '/login/student' : '/login/librarian';
  const Icon = isStudent ? GraduationCap : ShieldCheck;

  return (
    <AuthLayout
      badge={isStudent ? 'Student Registration' : 'Librarian Registration'}
      title={isStudent ? 'Create Student Account' : 'Create Librarian Account'}
      subtitle={
        isStudent
          ? 'Register with your university email and create a password.'
          : 'Register with your official staff email and create a password.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Full Name" htmlFor="register-name" error={errors.name} required>
          <Input id="register-name" value={form.name} onChange={updateField('name')} placeholder="Enter your full name" error={errors.name} />
        </FormField>
        <FormField label="Email" htmlFor="register-email" error={errors.email} required>
          <Input id="register-email" type="email" value={form.email} onChange={updateField('email')} placeholder={isStudent ? 'student@university.edu' : 'librarian@university.edu'} error={errors.email} />
        </FormField>
        <FormField
          label={isStudent ? 'Department' : 'Staff Section'}
          htmlFor="register-department"
          error={errors.department}
          required
        >
          <Input
            id="register-department"
            value={form.department}
            onChange={updateField('department')}
            placeholder={isStudent ? 'Computer Science' : 'e.g. Circulation Desk'}
            error={errors.department}
          />
        </FormField>
        <FormField label="Password" htmlFor="register-password" error={errors.password} required>
          <PasswordInput id="register-password" value={form.password} onChange={updateField('password')} placeholder="At least 8 characters" error={errors.password} />
        </FormField>
        <FormField label="Confirm Password" htmlFor="register-confirm-password" error={errors.confirmPassword} required>
          <PasswordInput id="register-confirm-password" value={form.confirmPassword} onChange={updateField('confirmPassword')} placeholder="Re-enter your password" error={errors.confirmPassword} />
        </FormField>

        <Button type="submit" variant={isStudent ? 'cyan' : 'violet'} size="lg" icon={Icon} className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create Account'}
        </Button>
      </form>

      <p className="mt-5 border-t border-white/10 pt-4 text-center text-xs text-slate-400">
        Already have an account?{' '}
        <Link to={loginPath} className={isStudent ? 'font-medium text-cyan-300' : 'font-medium text-violet-300'}>
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, RefreshCw, Save, User, X } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/FormField';
import { apiRequest, updateProfile } from '../utils/api';
import { useToast } from '../components/ui/useToast';

export function StudentProfile() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', department: '' });
  const { showToast } = useToast();

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const nextProfile = await apiRequest('/auth/me');
      setProfile(nextProfile);
      setForm({
        name: nextProfile.name || '',
        email: nextProfile.email || '',
        department: nextProfile.department || '',
      });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const cancelEditing = () => {
    setForm({
      name: profile.name || '',
      email: profile.email || '',
      department: profile.department || '',
    });
    setEditing(false);
  };

  const saveProfile = async () => {
    if (form.name.trim().length < 2) {
      showToast({ title: 'Name is required', description: 'Enter at least 2 characters.', tone: 'warning' });
      return;
    }
    if (!/^.+@.+\..+$/.test(form.email.trim())) {
      showToast({ title: 'Invalid email', description: 'Enter a valid university email.', tone: 'warning' });
      return;
    }
    if (form.department.trim().length < 2) {
      showToast({ title: 'Department is required', description: 'Enter your department.', tone: 'warning' });
      return;
    }

    setSaving(true);
    try {
      const updated = await updateProfile({
        name: form.name.trim(),
        email: form.email.trim(),
        department: form.department.trim(),
      });
      setProfile(updated);
      setForm({
        name: updated.name || '',
        email: updated.email || '',
        department: updated.department || '',
      });
      setEditing(false);
      showToast({ title: 'Profile updated', description: 'Your account details were saved.', tone: 'success' });
    } catch (saveError) {
      showToast({ title: 'Update failed', description: saveError.message, tone: 'warning' });
    } finally {
      setSaving(false);
    }
  };

  const fields = profile
    ? [
        ['Full Name', profile.name, 'name'],
        ['Student ID', profile.student_id, null],
        ['Department', profile.department, 'department'],
        ['University Email', profile.email, 'email'],
        ['Account Role', profile.role, null],
      ]
    : [];

  return (
    <Card>
      <CardHeader
        title="Student Profile"
        subtitle="Account details loaded from your authenticated library account"
        icon={User}
        action={
          <div className="flex gap-2">
            {profile && !editing && (
              <Button variant="outline" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
                Edit Profile
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              disabled={loading}
              onClick={loadProfile}
            >
              Refresh
            </Button>
          </div>
        }
      />
      <CardContent>
        {!profile ? (
          <EmptyState
            icon={User}
            title={loading ? 'Loading profile…' : 'Profile unavailable'}
            description={
              error || 'Your account details could not be loaded from the API.'
            }
            action={
              error ? (
                <Button variant="outline" onClick={loadProfile}>
                  Retry
                </Button>
              ) : null
            }
          />
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map(([label, value, field]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-slate-950/55 p-3.5"
              >
                <dt className="text-xs font-medium text-slate-400">{label}</dt>
                {editing && field ? (
                  <dd className="mt-1">
                    <Input
                      type={field === 'email' ? 'email' : 'text'}
                      value={form[field]}
                      onChange={updateField(field)}
                    />
                  </dd>
                ) : (
                  <dd className="mt-1 text-sm font-semibold text-white">
                    {value || '—'}
                  </dd>
                )}
              </div>
            ))}
            {editing && (
              <div className="flex gap-2 sm:col-span-2">
                <Button
                  variant="cyan"
                  size="sm"
                  icon={Save}
                  disabled={saving}
                  onClick={saveProfile}
                >
                  {saving ? 'Saving…' : 'Save Changes'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={X}
                  disabled={saving}
                  onClick={cancelEditing}
                >
                  Cancel
                </Button>
              </div>
            )}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

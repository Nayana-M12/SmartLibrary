import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, User } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { apiRequest } from '../utils/api';

export function StudentProfile() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setProfile(await apiRequest('/auth/me'));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const fields = profile
    ? [
        ['Full Name', profile.name],
        ['Student ID', profile.student_id],
        ['Department', profile.department],
        ['University Email', profile.email],
        ['Account Role', profile.role],
      ]
    : [];

  return (
    <Card>
      <CardHeader
        title="Student Profile"
        subtitle="Account details loaded from your authenticated library account"
        icon={User}
        action={
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            disabled={loading}
            onClick={loadProfile}
          >
            Refresh
          </Button>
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
            {fields.map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-slate-950/55 p-3.5"
              >
                <dt className="text-xs font-medium text-slate-400">{label}</dt>
                <dd className="mt-1 text-sm font-semibold text-white">
                  {value || '—'}
                </dd>
              </div>
            ))}
            <p className="text-xs text-slate-400 sm:col-span-2">
              Profile editing is not currently supported by the library API.
            </p>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

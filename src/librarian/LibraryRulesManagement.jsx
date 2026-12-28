import React, { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, RefreshCw, Save } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { FormField, Input } from '../components/ui/FormField';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

const EMPTY_RULES = {
  max_books_per_student: '3',
  borrowing_period_days: '14',
  max_renewals: '1',
  renewal_period_days: '14',
};

const RULE_FIELDS = [
  {
    key: 'max_books_per_student',
    label: 'Maximum active books per student',
    min: 1,
    helper: 'Active loans count toward this limit.',
  },
  {
    key: 'borrowing_period_days',
    label: 'Standard borrowing period (days)',
    min: 1,
    helper: 'The API calculates a due date when each copy is issued.',
  },
  {
    key: 'max_renewals',
    label: 'Renewals per loan',
    min: 0,
    helper: 'Renewal is blocked while a request for the same title is pending.',
  },
  {
    key: 'renewal_period_days',
    label: 'Extra days per renewal',
    min: 1,
    helper: 'Applied to the current due date when a renewal succeeds.',
  },
];

export function LibraryRulesManagement() {
  const { showToast } = useToast();
  const [rules, setRules] = useState(EMPTY_RULES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadRules = useCallback(async () => {
    try {
      const data = await apiRequest('/library-rules/');
      setError('');
      setRules({
        max_books_per_student: String(data.max_books_per_student),
        borrowing_period_days: String(data.borrowing_period_days),
        max_renewals: String(data.max_renewals),
        renewal_period_days: String(data.renewal_period_days),
      });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/library-rules/')
      .then((data) => {
        if (!active) return;
        setRules({
          max_books_per_student: String(data.max_books_per_student),
          borrowing_period_days: String(data.borrowing_period_days),
          max_renewals: String(data.max_renewals),
          renewal_period_days: String(data.renewal_period_days),
        });
        setError('');
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const saveRules = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...Object.fromEntries(
          Object.entries(rules).map(([key, value]) => [key, Number(value)]),
        ),
        // Demonstration settings do not charge fines or penalties.
        overdue_fine_per_day: 0,
      };
      const saved = await apiRequest('/library-rules/', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setRules({
        max_books_per_student: String(saved.max_books_per_student),
        borrowing_period_days: String(saved.borrowing_period_days),
        max_renewals: String(saved.max_renewals),
        renewal_period_days: String(saved.renewal_period_days),
      });
      showToast({
        title: 'Demonstration rules saved',
        description: 'New circulation actions will use these settings.',
        tone: 'success',
      });
    } catch (saveError) {
      setError(saveError.message);
      showToast({
        title: 'Could not save circulation rules',
        description: saveError.message,
        tone: 'warning',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Circulation Rules"
        subtitle="Demonstration settings only; these are not official institutional policies. No fines or penalties are configured."
        icon={BookOpenCheck}
        action={
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            disabled={loading || saving}
            onClick={loadRules}
          >
            Refresh
          </Button>
        }
      />
      <CardContent>
        {error && (
          <div className="mb-4 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-sm text-amber-100">
            {error}
          </div>
        )}
        <form className="space-y-5" onSubmit={saveRules}>
          <div className="grid gap-4 sm:grid-cols-2">
            {RULE_FIELDS.map((field) => (
              <FormField
                key={field.key}
                label={field.label}
                htmlFor={field.key}
                helper={field.helper}
              >
                <Input
                  id={field.key}
                  type="number"
                  min={field.min}
                  step="1"
                  required
                  disabled={loading || saving}
                  value={rules[field.key]}
                  onChange={(event) =>
                    setRules((current) => ({
                      ...current,
                      [field.key]: event.target.value,
                    }))
                  }
                />
              </FormField>
            ))}
          </div>
          <Button type="submit" icon={Save} disabled={loading || saving}>
            {saving ? 'Saving…' : 'Save demonstration rules'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

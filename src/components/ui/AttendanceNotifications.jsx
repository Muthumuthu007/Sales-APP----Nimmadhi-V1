import { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import api from '../../api/axios';
import { Button } from './Button';
import { Modal } from './Modal';

const endpoint = '/manager/attendance/cross-outlet';
const shiftTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

export default function AttendanceNotifications({ readOnly }) {
  const [pending, setPending] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(null);

  const load = useCallback(async (signal) => {
    try {
      const data = await api.get(endpoint, { signal, ignoreLocationScope: true });
      if (!signal?.aborted) {
        setPending(data.pending || []);
        setError('');
      }
    } catch (err) {
      if (!signal?.aborted) setError(err.response?.data?.error || 'Unable to load attendance approvals.');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load(controller.signal);
    }, 60000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [load]);

  async function approve(id) {
    setSaving(id);
    setError('');
    try {
      await api.patch(endpoint, { id }, { ignoreLocationScope: true });
      setPending(rows => rows.filter(row => row.SK !== id));
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to approve attendance.');
    } finally {
      setSaving(null);
    }
  }

  return <>
    <button type="button" className="icon-btn"
      aria-label={`Attendance notifications${pending.length ? `, ${pending.length} pending` : ''}`}
      onClick={() => { setOpen(true); void load(); }}>
      <Bell size={20} />
      {pending.length > 0 && <span className="badge-dot" aria-hidden="true" />}
    </button>
    <Modal isOpen={open} onClose={() => { if (!saving) setOpen(false); }} title="Cross-outlet attendance approvals">
      {error && <p role="alert">{error}</p>}
      {pending.length === 0 && !error && <p>No cross-outlet shifts awaiting approval.</p>}
      {pending.map(row => (
        <section key={row.SK} className="attendance-approval-notice">
          <strong>{row.employeeName}</strong>
          <p>Opened at {row.openingOutletId} · {shiftTime.format(new Date(row.openingAt))} IST</p>
          <p>Closed at {row.closingOutletId} · {shiftTime.format(new Date(row.closingAt))} IST</p>
          {!readOnly && <Button writeAction disabled={Boolean(saving)} onClick={() => approve(row.SK)}>
            {saving === row.SK ? 'Approving…' : 'Approve attendance'}
          </Button>}
        </section>
      ))}
    </Modal>
  </>;
}

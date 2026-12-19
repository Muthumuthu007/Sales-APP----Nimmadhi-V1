import { useEffect, useState } from 'react';
import api from '../api/axios';
import { Button } from './ui/Button';
import { Input, Select } from './ui/Input';
import { Modal } from './ui/Modal';

const bankFields = [
  ['bankAccountNumber', 'Bank account number'],
  ['ifscCode', 'IFSC code'],
  ['bankName', 'Bank name'],
  ['bankBranch', 'Bank branch'],
];
const genders = ['', 'Woman', 'Man', 'Non-binary', 'Other', 'Prefer not to say'];
const options = { ignoreLocationScope: true };

export default function ProfileDetailsEditor({ endpoint, onClose }) {
  const [saved, setSaved] = useState(null);
  const [gender, setGender] = useState('');
  const [bank, setBank] = useState({});
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { ...options, signal: controller.signal }).then(data => {
      setSaved(data);
      setGender(data.gender);
      setBank(data.bank);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.response?.data?.error || 'Unable to load your profile details.');
    });
    return () => controller.abort();
  }, [endpoint]);

  const bankChanged = saved && bankFields.some(([field]) => bank[field] !== saved.bank[field]);
  const changed = saved && (gender !== saved.gender || bankChanged);

  async function submit(event) {
    event.preventDefault();
    if (!changed || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.patch(endpoint, {
        version: saved.version,
        ...(gender !== saved.gender ? { gender } : {}),
        ...(bankChanged ? { bank, currentPassword: password } : {}),
      }, options);
      onClose('Profile details saved.');
    } catch (failure) {
      setError(failure.response?.data?.error || 'Unable to save your profile details.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  return <Modal isOpen title="Edit profile details" onClose={() => !busy && onClose()}>
    {error && <p role="alert">{error}</p>}
    {!saved && !error && <p role="status">Loading profile details…</p>}
    {saved && <form onSubmit={submit}>
      <Select label="Gender" value={gender} onChange={event => setGender(event.target.value)} disabled={busy}
        options={genders.map(value => ({ value, label: value || 'Select if you wish' }))} />
      {bankFields.map(([field, label]) => <Input key={field} label={label} disabled={busy}
        value={bank[field] || ''} inputMode={field === 'bankAccountNumber' ? 'numeric' : undefined}
        onChange={event => setBank(current => ({ ...current, [field]: event.target.value }))} />)}
      {bankChanged && <Input label="Current password" type="password" autoComplete="current-password" required
        value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />}
      <div className="employee-profile-editor-actions">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onClose()}>Cancel</Button>
        <Button type="submit" disabled={busy || !changed || (bankChanged && !password)}>
          {busy ? 'Saving…' : 'Save details'}
        </Button>
      </div>
    </form>}
  </Modal>;
}

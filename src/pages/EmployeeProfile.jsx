import { useContext, useEffect, useState } from 'react';
import api from '../api/axios';
import ProfileDetailsEditor from '../components/ProfileDetailsEditor';
import { Button } from '../components/ui/Button';
import { AuthContext } from '../context/AuthContext';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { ErrorState, LoadingState } from '../components/ui/StateContainers';
import { buildEmployeeSalarySummary } from '../utils/salaryEligibility';
import './EmployeeProfile.css';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
function indiaMonth() {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month'].map(type => parts.find(part => part.type === type).value).join('-');
}
const statusLabels = { ACTIVE: 'Active', LEFT_COMPANY: 'Left company', INACTIVE: 'Inactive' };

function Summary({ items }) {
  return <dl className="employee-profile-summary">{items.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>
  ))}</dl>;
}

export default function EmployeeProfile() {
  const { outletName, adminAccess } = useContext(AuthContext);
  const isSubAdmin = Boolean(adminAccess?.restricted);
  const [month, setMonth] = useState(indiaMonth);
  const [requestKey, setRequestKey] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!month) return;
    const controller = new AbortController();
    api.get(isSubAdmin ? '/manager/my-profile' : '/outlet/my-profile', {
      params: { month }, signal: controller.signal, ignoreLocationScope: true,
    }).then(data => {
      if (!controller.signal.aborted) setResult(data);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.response?.data?.error || 'Unable to load your profile.');
    });
    return () => controller.abort();
  }, [month, requestKey, isSubAdmin]);

  const active = result?.month === month ? result : null;
  const profile = result?.profile;
  const attendance = active?.attendance;
  const salary = active?.salary && buildEmployeeSalarySummary(active.salary, active.month);

  return <section className="employee-profile">
    <header className="employee-profile-heading">
      <h1>My Profile</h1>
      <Input type="month" label="Summary month" value={month}
        max={result?.currentMonth || indiaMonth()} onChange={event => {
          if (event.target.value) {
            setError('');
            setMonth(event.target.value);
          }
        }} />
    </header>
    {notice && <p role="status">{notice}</p>}
    {error && <ErrorState error={error} onRetry={() => { setError(''); setRequestKey(key => key + 1); }} />}
    {profile && <Card><CardHeader title={profile.name || 'Employee details'} action={<Button variant="secondary" onClick={() => { setNotice(''); setEditing(true); }}>Edit profile details</Button>} /><CardContent>
      <Summary items={[
        ...(profile.isSubAdmin ? [['Role', profile.role]] : [
          ['Role', profile.role], ['Outlet', outletName || profile.outletId],
          ['Work type', profile.workType === 'FIELD' ? 'Field work' : 'Demonstrative employee'],
        ]),
        ['Employment status', statusLabels[profile.status]],
      ]} />
    </CardContent></Card>}
    {!active && !error && <LoadingState message="Loading your monthly summary…" />}
    {attendance && <div className={profile?.isSubAdmin ? undefined : "employee-profile-panels"}>
      <Card><CardHeader title="Attendance summary" /><CardContent>
        <Summary items={[
          ['Present days', attendance.presentDays],
          ...(!profile?.isSubAdmin ? [['Recorded absences', attendance.absentDays],
            ['Pending attendance days', attendance.pendingDays]] : []),
        ]} />
      </CardContent></Card>
      {!profile?.isSubAdmin && <Card><CardHeader title="Salary summary" /><CardContent>
        {salary ? <>
          <Summary items={[
            ['Salary model', salary.salaryModel === 'MONTHLY' ? 'Monthly' : 'Daily'],
            ['Payroll attendance days', salary.presentDays], ['Attendance pay', money.format(salary.baseSalary)],
            ['Sales incentive', money.format(salary.salesIncentive)],
            ['Early closing deduction', money.format(salary.earlyClosingDeduction)],
            ['Advance recovery', money.format(salary.advanceRecovery)],
            ['Estimated net salary', money.format(salary.netSalary)],
          ]} />
          <p className="text-muted">Calculated from recorded attendance and salary settings. Pending attendance is excluded until resolved.</p>
        </> : <p className="text-muted">{active.salaryUnavailable ? 'The salary summary is temporarily unavailable.' : 'No salary calculation is available for this month.'}</p>}
      </CardContent></Card>}
    </div>}
    {editing && <ProfileDetailsEditor endpoint={isSubAdmin ? '/manager/my-profile/details' : '/outlet/my-profile/details'} onClose={message => { setEditing(false); if (message) setNotice(message); }} />}
  </section>;
}

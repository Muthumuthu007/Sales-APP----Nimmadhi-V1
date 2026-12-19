import {locationOptions} from '../utils/locationScope';
import {employeeOutlets,mapEmployeeLocations,locationId} from '../utils/employeeLocations';
import {combineAttendanceReports} from '../utils/attendanceLocations';
import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { CalendarDays, Camera, CheckCircle2, Clock3, ImageOff, MapPin, UsersRound, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { ErrorState, LoadingState } from '../components/ui/StateContainers';
import { fetchManagerAttendance, fetchOutlets, resolveMissedCheckout } from '../api/employees';
import { outletLabel } from '../utils/outlets';
import './ManagerAttendance.css';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const ManagerAttendance = () => {
  const [location,setLocation]=useState(''),[outletsReady,setOutletsReady]=useState(false);
  const loadSequence=useRef(0);
  const [outlets, setOutlets] = useState([]);
  const [outletId, setOutletId] = useState('');
  const [period, setPeriod] = useState('daily');
  const [date, setDate] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [review, setReview] = useState(null);
  const [reviewError, setReviewError] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadReport = useCallback(async () => {
    if(!outletsReady || !date)return;
    const sequence=++loadSequence.current;setLoading(true);setError(null);setReport(null);setSelectedRecord(null);
    try{
      const results=await mapEmployeeLocations(employeeOutlets(outlets,location,outletId),async outlet=>({outlet,report:await fetchManagerAttendance(locationId(outlet),period,date)}));
      if(sequence===loadSequence.current)setReport(combineAttendanceReports(results,period,date));
    }catch(err){if(sequence===loadSequence.current)setError(err.response?.data?.error || 'Unable to load attendance for every selected outlet. Please retry.');}
    finally{if(sequence===loadSequence.current)setLoading(false);}
  },[outletsReady,outlets,location,outletId,period,date]);

  useEffect(() => {
    let active = true;
    fetchOutlets({ignoreLocationScope:true}).then((response) => {
      if (!active) return;
      const list = response?.outlets || [];
      setOutlets(list);
      setOutletsReady(true);
    }).catch(() => active && setError('Unable to load registered outlets.'));
    return () => { active = false; };
  }, []);

  useEffect(()=>{const tracker=loadSequence;loadReport();return()=>{tracker.current++;};},[loadReport]);

  const saveReview = async (event) => {
    event.preventDefault();
    if (savingReview || !review?.closingAt || !review.reason.trim()) return;
    setSavingReview(true);
    setReviewError('');
    try {
      const { outletId, empId, date } = review.record;
      await resolveMissedCheckout({ outletId, empId, date, closingAt: `${review.closingAt}:00+05:30`, reason: review.reason });
      setReview(null);
      await loadReport();
    } catch (err) {
      setReviewError(err.response?.data?.error || 'Unable to save the closing time.');
    } finally {
      setSavingReview(false);
    }
  };

  const outletOptions = useMemo(() => [
    { value: '', label: 'All outlets' },
    ...employeeOutlets(outlets,location).map((outlet) => ({
      value: outlet.outletId || outlet.id,
      label: outletLabel(outlet.outletId || outlet.id, outlets),
    })),
  ], [outlets,location]);

  const summary = report?.summary || {};
  const rangeLabel = report ? (report.period === 'daily' ? report.selectedDate : `${report.startDate} to ${report.endDate}`) : '—';

  return (
    <div className="attendance-page">
      <div className="attendance-page-heading">
        <div>
          <span className="attendance-eyebrow">Workforce operations</span>
          <h2>Attendance review</h2>
          <p>View all employee attendance or filter by location and outlet.</p>
        </div>
      </div>

      <Card className="attendance-filters-card">
        <CardHeader title="Attendance report filters" action={<span className="attendance-filter-hint">Choose locations, a period and a date</span>} />
        <CardContent>
          <div className="attendance-filters">
            <Select label="Location" value={location} onChange={event=>{setLocation(event.target.value);setOutletId('');}} options={locationOptions(outlets)} disabled={!outletsReady || loading}/>
            <Select label="Outlet" value={outletId} onChange={(event) => setOutletId(event.target.value)} options={outletOptions} disabled={!outlets.length || loading} />
            <Select label="Report period" value={period} onChange={(event) => setPeriod(event.target.value)} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} disabled={loading} />
            <Input label={period === 'monthly' ? 'Any date in month' : 'Date'} type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={loading} />
            <div className="attendance-filter-action"><Button onClick={() => loadReport()} disabled={loading || !outletsReady || !date}>{loading ? 'Loading…' : 'Generate report'}</Button></div>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorState error={error} onRetry={() => loadReport()} />}
      {loading && !report ? <LoadingState message="Loading attendance records…" /> : report && (
        <>
          <Card className="attendance-overview-card">
            <CardHeader title={<><span className="attendance-card-kicker">Attendance overview</span>{`${period[0].toUpperCase() + period.slice(1)} attendance — ${rangeLabel}`}</>} action={<span className="attendance-outlet-label">{outletId?outletLabel(outletId,outlets):locationOptions(outlets).find(option=>option.value===location)?.label}</span>} />
            <CardContent>
              <div className="attendance-metrics">
                <Metric icon={<UsersRound size={20} />} label="Employees" value={summary.employeeCount || 0} />
                <Metric icon={<CalendarDays size={20} />} label="Attendance records" value={summary.attendanceRecords || 0} />
                <Metric icon={<CheckCircle2 size={20} />} label="Present records" value={summary.presentRecords || 0} tone="#10b981" />
                <Metric icon={<XCircle size={20} />} label="Absent records" value={summary.absentRecords || 0} tone="#ef4444" />
                <Metric icon={<Clock3 size={20} />} label="Missed clock-outs" value={summary.missedCheckoutRecords || 0} />
              </div>
            </CardContent>
          </Card>

          <Card className="attendance-table-card">
            <CardHeader title="Employee summary" />
            <CardContent className="attendance-table-wrap">
              <table className="attendance-table attendance-summary-table">
                <thead><tr><th scope="col">Employee</th><th scope="col">Location</th><th scope="col">Outlet</th><th scope="col">Role</th><th scope="col">Work type</th><th scope="col">Present</th><th scope="col">Absent</th><th scope="col">Recorded days</th><th scope="col">Hours worked</th></tr></thead>
                <tbody>{report.employees?.length ? report.employees.map((employee) => <tr key={`${employee.outletId}-${employee.empId}`}><td data-label="Employee" className="attendance-employee-name">{employee.employeeName}</td><td data-label="Location">{employee.locationName}</td><td data-label="Outlet">{employee.outletName} ({employee.outletId})</td><td data-label="Role">{employee.role || '—'}</td><td data-label="Work type"><span className="attendance-work-type">{employee.workType === 'FIELD' ? 'Field work' : 'Demonstrative employee'}</span></td><td data-label="Present" className="attendance-positive-value">{employee.presentDays}</td><td data-label="Absent" className="attendance-negative-value">{employee.absentDays}</td><td data-label="Recorded days">{employee.records}</td><td data-label="Hours worked">{formatHours(employee.workedSeconds || 0)}</td></tr>) : <tr><td colSpan="9" className="attendance-empty-cell">No employees found for the selected locations.</td></tr>}</tbody>
              </table>
            </CardContent>
          </Card>

          <Card className="attendance-table-card">
            <CardHeader title="Attendance records and selfie evidence" action={<span className="text-muted">{report.attendance?.length || 0} record(s)</span>} />
            <CardContent className="attendance-table-wrap">
              <table className="attendance-table attendance-records-table">
                <thead><tr><th scope="col">Date</th><th scope="col">Employee</th><th scope="col">Location</th><th scope="col">Outlet</th><th scope="col">Presence</th><th scope="col">Status</th><th scope="col">Opening</th><th scope="col">Closing</th><th scope="col">Hours worked</th><th scope="col">Pay deduction</th><th scope="col">Mode</th><th scope="col">Distance</th><th scope="col">Selfie</th></tr></thead>
                <tbody>{report.attendance?.length ? report.attendance.map((record, index) => <tr key={`${record.outletId}-${record.empId}-${record.date}-${index}`}><td data-label="Date" className="attendance-date-cell">{record.date}</td><td data-label="Employee"><strong>{record.employeeName}</strong><span className="attendance-role">{record.role || (record.workType === 'FIELD' ? 'Field work' : 'Demonstrative employee')}</span></td><td data-label="Location">{record.locationName}</td><td data-label="Outlet">{record.outletName} ({record.outletId})</td><td data-label="Presence"><span className={`attendance-status ${record.present ? 'is-present' : 'is-absent'}`}>{record.attendanceStatus !== 'INACTIVE' ? 'Pending' : record.present ? 'Present' : 'Absent'}</span></td><td data-label="Status"><span className={`attendance-status ${record.attendanceStatus === 'ACTIVE' ? 'is-present' : 'is-absent'}`}>{record.attendanceStatus === 'MISSED_CHECKOUT' ? 'Missed clock-out' : record.attendanceStatus === 'PENDING_APPROVAL' ? 'Awaiting approval' : record.attendanceStatus === 'ACTIVE' ? 'Active' : 'Inactive'}</span></td><td data-label="Opening">{record.checkIn || '—'}</td><td data-label="Closing">{record.attendanceStatus === 'MISSED_CHECKOUT' && <Button variant="secondary" writeAction onClick={() => { setReviewError(''); setReview({ record, closingAt: '', reason: '' }); }}>Review clock-out</Button>}{record.attendanceAudit && <div><small>{record.attendanceAudit.by} · {record.attendanceAudit.reason}</small></div>}{record.closingDate && record.closingDate !== record.date ? `${record.closingDate} ` : ''}{record.checkOut || '—'}{record.closingOutletId && record.closingOutletId !== record.outletId && <small> · {record.closingOutletId}</small>}</td><td data-label="Hours worked">{record.workedSeconds == null ? '—' : formatHours(record.workedSeconds)}</td><td data-label="Pay deduction">{record.salaryDeductionHours ? `${record.salaryDeductionHours}h` : '—'}</td><td data-label="Mode">{record.attendanceMode === 'FIELD_SELFIE' ? 'Field selfie' : record.attendanceMode === 'OFFICE_GEOFENCE' ? 'Demonstrative employee geo-fence' : '—'}</td><td data-label="Distance">{record.distance === null || record.distance === undefined ? '—' : `${record.distance} m`}</td><td data-label="Selfie">{record.photoUrl ? <Button variant="secondary" className="attendance-selfie-button" onClick={() => setSelectedRecord(record)}><Camera size={15} /> Opening selfie</Button> : record.hasSelfie ? <span className="attendance-selfie-unavailable"><ImageOff size={15} /> Link unavailable</span> : <span className="text-muted">No selfie</span>}{record.closingPhotoUrl && <Button variant="secondary" className="attendance-selfie-button" onClick={() => setSelectedRecord({ ...record, photoUrl: record.closingPhotoUrl, checkIn: record.checkOut, latitude: record.closingLatitude, longitude: record.closingLongitude, evidenceLabel: 'Closing' })}>Closing selfie</Button>}</td></tr>) : <tr><td colSpan="13" className="attendance-empty-cell">No attendance records in this period.</td></tr>}</tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      <Modal isOpen={Boolean(review)} onClose={() => !savingReview && setReview(null)} title="Review missed clock-out">
        {review && <form onSubmit={saveReview}>
          <p>{review.record.employeeName} opened this shift on {review.record.date} at {review.record.checkIn} IST.</p>
          <Input label="Actual closing time (IST)" type="datetime-local" required value={review.closingAt} onChange={e => setReview({ ...review, closingAt: e.target.value })} />
          <Input label="Reason for correction" required maxLength={500} value={review.reason} onChange={e => setReview({ ...review, reason: e.target.value })} />
          {reviewError && <p role="alert">{reviewError}</p>}
          <Button type="submit" writeAction disabled={savingReview || !review.closingAt || !review.reason.trim()}>{savingReview ? 'Saving…' : 'Save correction'}</Button>
        </form>}
      </Modal>
      {selectedRecord && <div className="attendance-selfie-modal" role="dialog" aria-modal="true" onClick={() => setSelectedRecord(null)}><Card className="attendance-selfie-dialog" onClick={(event) => event.stopPropagation()}><CardHeader title={`${selectedRecord.evidenceLabel || 'Opening'} selfie — ${selectedRecord.employeeName}`} action={<Button variant="secondary" onClick={() => setSelectedRecord(null)}>Close</Button>} /><CardContent><img src={selectedRecord.photoUrl} alt={`Attendance selfie uploaded by ${selectedRecord.employeeName}`} /><div className="attendance-selfie-meta"><span>{selectedRecord.locationName} · {selectedRecord.outletName} ({selectedRecord.outletId})</span><span>GPS: {selectedRecord.latitude || '—'}, {selectedRecord.longitude || '—'}</span><span><Clock3 size={15} /> {selectedRecord.date} {selectedRecord.checkIn || ''}</span><span><MapPin size={15} /> {selectedRecord.distance === null || selectedRecord.distance === undefined ? 'Field attendance' : `${selectedRecord.distance} metres from outlet`}</span></div></CardContent></Card></div>}
    </div>
  );
};

const formatHours = (seconds) => `${Math.floor(Number(seconds) / 3600)}h ${Math.floor(Number(seconds) % 3600 / 60)}m`;

const Metric = ({ icon, label, value, tone }) => <div className="attendance-metric" style={{ '--attendance-metric-tone': tone || 'var(--color-primary)' }}><div className="attendance-metric-label">{icon}<span>{label}</span></div><strong>{value}</strong></div>;

export default ManagerAttendance;

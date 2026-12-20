import React, { useState, useEffect, useRef, useContext, useCallback } from 'react';
import api from '../api/axios';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { AuthContext } from '../context/AuthContext';

import { Camera, MapPin, Clock3, LogIn, LogOut, RefreshCw, CheckCircle2, ShieldCheck } from 'lucide-react';
import './EmployeeAttendance.css';

const indiaDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const EmployeeAttendance = () => {
  const { empName, outletId, outletName, username } = useContext(AuthContext);
  const [record, setRecord] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [camera, setCamera] = useState(false);
  const [shortShiftConfirmed, setShortShiftConfirmed] = useState(0);
  const [serverClockOffset, setServerClockOffset] = useState(0);
  const [clockNow, setClockNow] = useState(Date.now());
  const streamRef = useRef(null);
  const videoRef = useRef(null);
  const stop = () => { streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setCamera(false); };
  const refresh = useCallback(async () => {
    setBusy(true); setError('');
    try { setRecord(await api.get('/outlet/attendance/selfie', { params: { outletId, date: indiaDate() }, ignoreLocationScope: true })); }
    catch (err) { setError(err.response?.data?.error || 'Unable to load attendance. Please refresh.'); }
    finally { setBusy(false); }
  }, [outletId]);
  useEffect(() => { refresh(); return () => streamRef.current?.getTracks().forEach(track => track.stop()); }, [refresh]);
  useEffect(() => { if (camera && videoRef.current) videoRef.current.srcObject = streamRef.current; }, [camera]);
  useEffect(() => { const timer = setInterval(() => setClockNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const requiresLocation = record?.requiresLocation !== false;
  const active = record?.attendanceStatus === 'ACTIVE';
  const elapsedSeconds = active && record?.openingAt ? Math.max(0, Math.floor((clockNow + serverClockOffset - Date.parse(record.openingAt)) / 1000)) : null;
  const targetSeconds = record?.fullAttendanceSeconds ?? 36000;
  const remainingSeconds = elapsedSeconds == null ? 0 : Math.max(0, targetSeconds - elapsedSeconds);
  const deductionHours = Math.ceil(remainingSeconds / 3600);
  const remainingMinutes = Math.ceil(remainingSeconds / 60);
  const remainingHours = Math.floor(remainingMinutes / 60);
  const minutesAfterHours = remainingMinutes % 60;
  const shortShift = deductionHours > 0;
  const confirmed = shortShiftConfirmed >= deductionHours;
  const closed = Boolean(record?.closingAt && record?.date === indiaDate());
  const start = async () => {
    setShortShiftConfirmed(0); setClockNow(Date.now());
    setBusy(true); setError('');
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      setCamera(true);
    } catch (err) { stop(); setError(`Camera access is required. ${err.message}`); }
    finally { setBusy(false); }
  };
  const submit = async () => {
    if (!videoRef.current?.videoWidth) { setError('Wait for the camera to be ready.'); return; }
    if (!confirmed) { setError('வருகைப் பதிவை முடிக்கும் முன் சம்பளப் பிடித்தத்தை உறுதிப்படுத்தவும்.'); return; }
    setBusy(true); setError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth; canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
      const photo = canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
      let coordinates = {};
      if (requiresLocation) {
        if (!navigator.geolocation) throw new Error('Live location is required for attendance.');
        const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
          resolve, error => reject(new Error(error.message || 'Live location is required for attendance.')),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        ));
        coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      }
      await api.post('/outlet/attendance/selfie', { phone: username, outletId, ...coordinates, photo, action: active ? 'CLOSING' : 'OPENING', ...(active ? { date: record.date, acknowledgeShortShift: shortShiftConfirmed > 0, confirmedDeductionHours: shortShiftConfirmed } : {}) });
      stop(); await refresh();
    } catch (err) {
      if (err.response?.data?.requiresShortShiftConfirmation) {
        const now = Date.now();
        setClockNow(now);
        setServerClockOffset(Date.parse(record.openingAt) + err.response.data.workedSeconds * 1000 - now);
        const target = err.response.data.fullAttendanceSeconds;
        if (target != null) setRecord(previous => ({ ...previous, fullAttendanceSeconds: target }));
        setShortShiftConfirmed(0);
        setError('சம்பளப் பிடித்தத்தைச் சரிபார்த்து மீண்டும் உறுதிப்படுத்தவும்.');
        return;
      }
      stop();
      setError(err.response?.data?.error || err.message || 'Unable to save attendance. Refresh and try again.');
    }
    finally { setBusy(false); }
  };
  const hours = record?.workedSeconds == null ? '—' : `${Math.floor(record.workedSeconds / 3600)}h ${Math.floor(record.workedSeconds % 3600 / 60)}m`;
  return <section className="employee-attendance">
    <header className="employee-attendance-heading">
      <div><span className="employee-attendance-eyebrow">Your working day</span><h2>Attendance</h2><p>Record your arrival and departure with a selfie{requiresLocation ? ' and live location' : ''}.</p></div>
      <Button variant="secondary" onClick={refresh} disabled={busy || camera}><RefreshCw size={16} />Refresh</Button>
    </header>
    <Card className="employee-attendance-card"><CardContent>
      <div className="employee-attendance-identity"><div className="employee-attendance-avatar">{(empName || 'E').slice(0, 1).toUpperCase()}</div><div><h3>{empName || 'Employee'}</h3><p><MapPin size={14} />{outletName || outletId}</p></div><span className={`employee-attendance-status ${active ? 'is-active' : ''}`}><i />{active ? 'Active' : 'Inactive'}</span></div>
      <div className="employee-attendance-date">{new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</div>
      {error && <div className="employee-attendance-error" role="alert" lang={/[\u0B80-\u0BFF]/u.test(error) ? 'ta' : undefined}>{error}</div>}
      <div className="employee-attendance-metrics">
        <div className={`employee-attendance-metric ${record?.checkIn ? 'is-complete' : ''}`}><span className="employee-attendance-metric-icon"><LogIn size={21} /></span><span className="employee-attendance-label">Opening</span><strong>{record?.checkIn || '—'}</strong><small>{record?.checkIn ? `Recorded on ${record.date}` : 'Ready when you arrive'}</small></div>
        <div className={`employee-attendance-metric ${record?.checkOut ? 'is-complete' : ''}`}><span className="employee-attendance-metric-icon"><LogOut size={21} /></span><span className="employee-attendance-label">Closing</span><strong>{record?.checkOut || '—'}</strong><small>{record?.checkOut ? (record.crossOutletApproval === 'PENDING' ? 'Awaiting admin approval' : 'Attendance completed') : 'Record before you leave'}</small></div>
        <div className="employee-attendance-metric"><span className="employee-attendance-metric-icon"><Clock3 size={21} /></span><span className="employee-attendance-label">Hours worked</span><strong>{hours}</strong><small>{record?.workedSeconds == null ? 'Calculated after closing' : 'Opening to closing'}</small></div>
      </div>
      {record?.crossOutletApproval === 'PENDING' && <p role="status">Your shift was closed at {record.closingOutletId}. It will count after admin approval.</p>}
      {record?.hasMissedCheckout && <p role="status">A previous shift has a missed clock-out. Ask your manager to review it.</p>}
      {active && record.openingOutletId && record.openingOutletId !== outletId && <p role="status">This shift was opened at {record.openingOutletId}. Closing here continues the same shift from its original opening time.</p>}
      {closed && record.salaryDeductionHours > 0 && <p lang="ta">{record.salaryDeductionHours} மணி நேரத்திற்கான சம்பளம் பிடித்தம் செய்யப்படும்.</p>}
      {shortShift && <div className="employee-attendance-warning" role="alert" lang="ta">
        <div>முழு வருகைக்குத் தேவையான நேரம் <strong>{targetSeconds / 3600} மணி நேரம்</strong></div>
        <div>மீதமுள்ள நேரம் <strong>{remainingHours > 0 && `${remainingHours} மணி நேரம் `}{(minutesAfterHours > 0 || remainingHours === 0) && `${minutesAfterHours} நிமிடம்`}</strong></div>
        <div>இப்போது வருகைப் பதிவை முடித்தால், {deductionHours} மணி நேரத்திற்கான சம்பளம் பிடித்தம் செய்யப்படும்.</div>
        {camera && <label><input type="checkbox" checked={confirmed} onChange={event => setShortShiftConfirmed(event.target.checked ? deductionHours : 0)} />இதைப் புரிந்துகொண்டேன். வருகைப் பதிவை இப்போது முடிக்க விரும்புகிறேன்.</label>}
      </div>}
      {camera ? <div className="employee-attendance-capture"><div className="employee-attendance-camera-title"><Camera size={18} /><h3>{active ? 'Closing selfie' : 'Opening selfie'}</h3></div><p>Keep your face centred and clearly visible.</p><video ref={videoRef} autoPlay playsInline muted /><div className="employee-attendance-capture-actions"><Button onClick={submit} disabled={busy || !confirmed}><Camera size={17} />{busy ? 'Saving attendance…' : `Capture & save ${active ? 'closing' : 'opening'}`}</Button><Button variant="secondary" onClick={stop} disabled={busy}>Cancel</Button></div></div> : <div className="employee-attendance-next"><div><h3>{closed ? (record.crossOutletApproval === 'PENDING' ? 'Awaiting admin approval' : 'Your attendance is complete') : active ? 'You’re checked in' : 'Start your working day'}</h3><p>{closed ? 'Both attendance records have been saved.' : active ? 'Record your closing attendance before you leave.' : 'Your opening time is saved when you capture your selfie.'}</p></div><Button onClick={start} disabled={busy || !record || closed}>{closed ? <CheckCircle2 size={18} /> : <Camera size={18} />}{busy ? 'Please wait…' : closed ? 'Completed today' : active ? 'Close attendance' : 'Open attendance'}</Button></div>}
      <div className="employee-attendance-requirements"><span><Camera size={15} />Fresh selfie</span>{requiresLocation && <span><MapPin size={15} />Live location</span>}<span><ShieldCheck size={15} />Required at opening and closing</span></div>
      {(record?.photoUrl || record?.closingPhotoUrl) && <div className="employee-attendance-evidence"><h3>Today’s selfie records</h3><div>{[['Opening', record.photoUrl, record.checkIn], ['Closing', record.closingPhotoUrl, record.checkOut]].map(([label, url, time]) => url && <figure key={label}><img src={url} alt={`${label} attendance selfie`} /><figcaption><strong>{label}</strong><span>{time}</span></figcaption></figure>)}</div></div>}
    </CardContent></Card>
  </section>;
};
export default EmployeeAttendance;

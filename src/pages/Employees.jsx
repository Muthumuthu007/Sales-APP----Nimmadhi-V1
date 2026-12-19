import {locationOptions} from '../utils/locationScope';
import {employeeOutlets,employeeAtOutlet,mapEmployeeLocations,locationId,employeeTransferOptions} from '../utils/employeeLocations';
import EmployeePasswordReset from '../components/EmployeePasswordReset';
import EmployeeBankEditor from '../components/EmployeeBankEditor';
import React, { useCallback, useEffect, useState, useRef } from 'react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import './Employees.css';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Input';
import { fetchManagerEmployees, fetchOutlets, reassignEmployee, updateEmployeeStatus, updateEmployeeWorkType } from '../api/employees';
import { LoadingState, ErrorState } from '../components/ui/StateContainers';

const employmentStatus = employee => employee?.employmentStatus === 'LEFT_COMPANY' ? 'LEFT_COMPANY' : 'ACTIVE';
const statusLabel = employee => {
  if (employmentStatus(employee) === 'LEFT_COMPANY') return 'Left company';
  return employee.isActive === false ? 'Inactive' : 'Active';
};

const Employees = () => {
  const [passwordEmployee,setPasswordEmployee]=useState(null);
  const [bankEmployee,setBankEmployee]=useState(null);
  const [location,setLocation]=useState(''),[outletsReady,setOutletsReady]=useState(false);
  const loadSequence=useRef(0);
  const [outlets, setOutlets] = useState([]);
  const [outletId, setOutletId] = useState('');
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [transferEmployee, setTransferEmployee] = useState(null);
  const [destination, setDestination] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [success, setSuccess] = useState('');
  const [workTypeEmployee, setWorkTypeEmployee] = useState(null);
  const [workType, setWorkType] = useState('OFFICE');
  const [savingWorkType, setSavingWorkType] = useState(false);
  const [workTypeError, setWorkTypeError] = useState('');
  const [statusEmployee, setStatusEmployee] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState('ACTIVE');
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');

  const openStatusEditor = employee => {
    setStatusEmployee(employee);
    setSelectedStatus(employmentStatus(employee));
    setStatusError('');
  };

  const saveStatus = async event => {
    event.preventDefault();
    const previousStatus = employmentStatus(statusEmployee);
    if (!statusEmployee || savingStatus || selectedStatus === previousStatus) return;
    setSavingStatus(true);
    setStatusError('');
    setSuccess('');
    try {
      await updateEmployeeStatus(statusEmployee.empId, statusEmployee.outletId, selectedStatus, previousStatus);
      setSuccess(`Employment status updated for ${statusEmployee.name}.`);
      setStatusEmployee(null);
      await load();
    } catch (err) {
      setStatusError(err.response?.data?.error || 'Unable to save employee status.');
    } finally {
      setSavingStatus(false);
    }
  };


  const openWorkTypeEditor = (employee) => {
    setWorkTypeEmployee(employee);
    setWorkType(employee.workType === 'FIELD' ? 'FIELD' : 'OFFICE');
    setWorkTypeError('');
  };

  const saveWorkType = async (event) => {
    event.preventDefault();
    if (!workTypeEmployee || savingWorkType) return;
    const { empId, outletId, name } = workTypeEmployee;
    const previousWorkType = workTypeEmployee.workType === 'FIELD' ? 'FIELD' : 'OFFICE';
    if (workType === previousWorkType) return;
    setSavingWorkType(true);
    setWorkTypeError('');
    setSuccess('');
    try {
      await updateEmployeeWorkType(empId, outletId, workType, previousWorkType);
      setWorkTypeEmployee(null);
      setSuccess(`Work type updated for ${name}.`);
      await load();
    } catch (err) {
      setWorkTypeError(err.response?.data?.error || 'Unable to save employee work type.');
    } finally {
      setSavingWorkType(false);
    }
  };

  const confirmTransfer = async () => {
    if (!transferEmployee || !destination || destination === transferEmployee.outletId) return;
    setTransferring(true); setTransferError(''); setSuccess('');
    try {
      await reassignEmployee(transferEmployee.empId, transferEmployee.outletId, destination);
      setSuccess(`${transferEmployee.name} reassigned successfully. They must sign in again.`);
      setTransferEmployee(null);
      await load();
    } catch (err) {
      setTransferError(err.response?.data?.error || 'Unable to reassign employee.');
    } finally { setTransferring(false); }
  };

  useEffect(() => {
    fetchOutlets({ignoreLocationScope:true}).then((data) => {
      const result = data?.outlets || data?.data || [];
      setOutlets(result);
      setOutletsReady(true);
    }).catch(() => setError('Unable to load outlets.'));
  }, []);

  const load = useCallback(async () => {
    if(!outletsReady)return;
    const sequence=++loadSequence.current;setLoading(true);setError('');setEmployees([]);
    try {
      const groups=await mapEmployeeLocations(employeeOutlets(outlets,location,outletId),async outlet=>{
        const response=await fetchManagerEmployees(locationId(outlet));
        return (response?.employees || response?.data || []).map(employee=>employeeAtOutlet(employee,outlet));
      });
      if(sequence===loadSequence.current)setEmployees(groups.flat());
    }catch(err){if(sequence===loadSequence.current)setError(err.response?.data?.error || 'Unable to load all selected employees. Refresh to retry.');}
    finally{if(sequence===loadSequence.current)setLoading(false);}
  },[outletsReady,outlets,location,outletId]);
  useEffect(()=>{const tracker=loadSequence;load();return()=>{tracker.current++;};},[load]);

  const outletOptions = [{ value: '', label: 'All outlets' }, ...employeeOutlets(outlets,location).map((outlet) => ({ value: outlet.outletId || outlet.id, label: `${outlet.outletName || outlet.name || 'Outlet'} (${outlet.outletId || outlet.id})` }))];
  return <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
    <div><p className="create-user-eyebrow">Team management</p><h2 style={{ margin: 0 }}>Employees by location</h2><p className="text-muted">View all employees or filter by location and outlet.</p></div>
    {success && <p role="status">{success}</p>}
    <Card><CardHeader title="Employee directory" /><CardContent>
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'end', flexWrap: 'wrap', marginBottom: '1.25rem' }}><div style={{ minWidth: 'min(100%,280px)', maxWidth: '100%' }}><Select label="Location" value={location} onChange={event=>{setLocation(event.target.value);setOutletId('');}} options={locationOptions(outlets)}/><Select label="Outlet" value={outletId} onChange={(event) => setOutletId(event.target.value)} options={outletOptions} /></div><Button onClick={() => load()} disabled={!outletsReady || loading}>{loading ? 'Loading…' : 'Refresh'}</Button></div>
      {!loading && !error && <p>{employees.length} employees · {locationOptions(outlets).find(option=>option.value===location)?.label}</p>}
      {loading ? <LoadingState message="Loading employees…" /> : error ? <ErrorState error={error} onRetry={() => load()} /> : employees.length?<div className="employee-directory-grid">{employees.map(row=><article className="employee-directory-card" key={`${row.outletId}-${row.empId}`}>
        <header><h3>{row.name || 'Unnamed employee'}</h3><span className={`employee-directory-status ${statusLabel(row) !== 'Active' ? 'is-inactive' : ''}`}>{statusLabel(row)}</span></header>
        <p className="employee-directory-location">{row.locationName} · {row.outletName} ({row.outletId})</p>
        <dl><div><dt>Login username</dt><dd>{row.phone || '—'}</dd></div><div><dt>Role</dt><dd>{row.role || '—'}</dd></div><div><dt>Work type</dt><dd>{row.workType==='FIELD'?'Field work':'Demonstrative employee'}</dd></div><div><dt>Salary model</dt><dd>{row.salary?.salaryModel || row.salaryModel || '—'}</dd></div><div><dt>Created</dt><dd>{row.createdAt?new Date(row.createdAt).toLocaleDateString():'—'}</dd></div></dl>
        <footer><Button variant="secondary" writeAction onClick={() => openStatusEditor(row)}>Edit status</Button><Button variant="secondary" writeAction onClick={() => openWorkTypeEditor(row)}>Edit work type</Button><Button variant="secondary" onClick={()=>setPasswordEmployee(row)}>Reset password</Button><Button variant="secondary" onClick={()=>setBankEmployee(row)}>Edit bank details</Button><Button variant="secondary" onClick={()=>{setTransferError('');setDestination('');setTransferEmployee(row);}}>Reassign outlet / godown</Button></footer>
      </article>)}</div>:<p>No employees found for the selected location and outlet.</p>}
    </CardContent></Card>
    {passwordEmployee&&<EmployeePasswordReset employee={passwordEmployee} onClose={()=>setPasswordEmployee(null)} onSaved={message=>{setSuccess(message);setPasswordEmployee(null);}}/>}
    <EmployeeBankEditor employee={bankEmployee} onClose={()=>setBankEmployee(null)} onSaved={message=>{setSuccess(message);setBankEmployee(null);load();}}/>
    <Modal isOpen={Boolean(statusEmployee)} onClose={() => !savingStatus && setStatusEmployee(null)} title="Edit employment status">
      <form onSubmit={saveStatus}>
        <p>Update the employment status for <strong>{statusEmployee?.name}</strong>.</p>
        <Select label="Employment status" value={selectedStatus} onChange={event => setSelectedStatus(event.target.value)} disabled={savingStatus} options={[
          { value: 'ACTIVE', label: 'Employed' },
          { value: 'LEFT_COMPANY', label: 'Left company' },
        ]} />
        {statusError && <p role="alert">{statusError}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '0.75rem' }}>
          <Button type="button" variant="secondary" onClick={() => setStatusEmployee(null)} disabled={savingStatus}>Cancel</Button>
          <Button type="submit" writeAction disabled={savingStatus || selectedStatus === employmentStatus(statusEmployee)}>
            {savingStatus ? 'Saving…' : 'Save status'}
          </Button>
        </div>
      </form>
    </Modal>
    <Modal isOpen={Boolean(workTypeEmployee)} onClose={() => !savingWorkType && setWorkTypeEmployee(null)} title="Edit work type">
      <form onSubmit={saveWorkType}>
        <p>Choose the work type for <strong>{workTypeEmployee?.name}</strong>.</p>
        <Select label="Work type" value={workType} onChange={(event) => setWorkType(event.target.value)} disabled={savingWorkType} options={[
          { value: 'OFFICE', label: 'Demonstrative employee' },
          { value: 'FIELD', label: 'Field work employee' },
        ]} />
        <p>{workType === 'FIELD' ? 'Attendance requires a selfie and can be marked from anywhere.' : 'Attendance requires a selfie within 100 metres of the assigned location.'}</p>
        {workTypeError && <p role="alert">{workTypeError}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <Button type="button" variant="secondary" onClick={() => setWorkTypeEmployee(null)} disabled={savingWorkType}>Cancel</Button>
          <Button type="submit" disabled={savingWorkType || workType === (workTypeEmployee?.workType === 'FIELD' ? 'FIELD' : 'OFFICE')}>
            {savingWorkType ? 'Saving…' : 'Save work type'}
          </Button>
        </div>
      </form>
    </Modal>
    <Modal isOpen={Boolean(transferEmployee)} onClose={() => !transferring && setTransferEmployee(null)} title="Reassign employee">
      <p>Move <strong>{transferEmployee?.name}</strong> from <strong>{`${transferEmployee?.outletName} (${transferEmployee?.outletId})`}</strong> to another outlet or godown.</p>
      <Select label="Destination outlet / godown" value={destination} onChange={(event) => setDestination(event.target.value)} disabled={transferring} options={[{value:'',label:'Choose outlet or godown'},...employeeTransferOptions(outlets,transferEmployee?.outletId)]} />
      <p>Login credentials, role and salary settings are retained. Past attendance stays at the original location. The employee must sign in again.</p>
      {transferError && <p role="alert">{transferError}</p>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
        <Button variant="secondary" onClick={() => setTransferEmployee(null)} disabled={transferring}>Cancel</Button>
        <Button onClick={confirmTransfer} disabled={transferring || !destination}>{transferring ? 'Reassigning…' : 'Confirm reassignment'}</Button>
      </div>
    </Modal>
  </div>;
};

export default Employees;

import { fetchManagerEmployees, fetchOutlets } from '../../api/employees';
import React,{useCallback,useEffect,useState} from 'react';
import api from '../../api/axios';
import {adminModules} from '../../auth/adminAccess';
import {Card,CardHeader,CardContent} from '../../components/ui/Card';
import {Input,Select} from '../../components/ui/Input';
import {Button} from '../../components/ui/Button';
import {Table} from '../../components/ui/Table';
import './ScopedAdminManagement.css';
const emptyForm={accessMode:'READ_WRITE',name:'',username:'',password:'',allowedModules:[],allowedLocations:[],attendanceEmployee:null};
const locationLabel=value=>value==='__UNASSIGNED__'?'Unassigned outlets':value;
export default function ScopedAdminManagement(){
 const [form,setForm]=useState(emptyForm),[editing,setEditing]=useState(''),[admins,setAdmins]=useState([]),[locations,setLocations]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [outlets,setOutlets]=useState([]),[employees,setEmployees]=useState([]);
 const attendanceOutlet=form.attendanceEmployee?.outletId || '';
 useEffect(()=>{let current=true;fetchOutlets({ignoreLocationScope:true}).then(data=>{
  if(current)setOutlets(data.outlets || []);
 }).catch(()=>{if(current)setError('Unable to load attendance outlets.');});return()=>{current=false;};},[]);
 useEffect(()=>{
  let current=true;
  if(attendanceOutlet)fetchManagerEmployees(attendanceOutlet).then(data=>{
   if(current)setEmployees((Array.isArray(data)?data:data.employees || []).filter(employee=>employee.isActive!==false && !employee.isTransferred));
  }).catch(()=>{if(current)setError('Unable to load employee records for that outlet.');});
  return()=>{current=false;};
 },[attendanceOutlet]);
 const load=useCallback(async()=>{try{const data=await api.get('/manager/admins',{ignoreLocationScope:true});setAdmins(data.admins || []);setLocations(data.locations || []);}catch(err){setError(err.response?.data?.error || 'Unable to load admin permissions.');}},[]);
 useEffect(()=>{load();},[load]);
 const toggle=(field,value)=>setForm(current=>({...current,[field]:current[field].includes(value)?current[field].filter(item=>item!==value):[...current[field],value]}));
 const save=async event=>{
  event.preventDefault();setError('');setMessage('');
  const issues=[];
  if(!form.name.trim())issues.push('Enter the admin name.');
  if(!editing && !form.username.trim())issues.push('Enter the admin login username.');
  if(!editing && form.password.length<8)issues.push('Admin password must contain at least 8 characters.');
  if(!form.allowedModules.length)issues.push('Select at least one allowed module.');
  if(!form.allowedLocations.length)issues.push('Select at least one allowed location.');
  if(form.attendanceEmployee && !form.attendanceEmployee.empId)issues.push('Choose the employee record for attendance.');
  if(issues.length){setError(issues.join(' '));return;}
  setBusy(true);
  try{
   if(editing)await api.patch(`/manager/admins/${encodeURIComponent(editing)}`,{name:form.name.trim(),allowedModules:form.allowedModules,allowedLocations:form.allowedLocations,accessMode:form.accessMode,attendanceEmployee:form.attendanceEmployee});
   else await api.post('/manager/admins',{...form,name:form.name.trim(),username:form.username.trim()});
   setMessage(editing?'Admin permissions updated immediately. Sign in again to refresh the menu.':'Restricted admin created. They can sign in using the username and password entered here.');setForm(emptyForm);setEditing('');await load();
  }catch(err){setError(err.response?.data?.error || JSON.stringify(err.response?.data || {}) || 'Unable to save admin.');}
  finally{setBusy(false);}
 };
 const changeActive=async admin=>{setBusy(true);setError('');try{await api.patch(`/manager/admins/${encodeURIComponent(admin.username)}`,{isActive:!admin.isActive});setMessage(admin.isActive?'Admin access disabled.':'Admin access enabled.');await load();}catch(err){setError(err.response?.data?.error || 'Unable to change admin access.');}finally{setBusy(false);}};
 const columns = [
  { key: 'accessMode', label: 'Access', render: row => row.accessMode === 'READ_ONLY' ? 'View only' : 'Read & write' },
  { key: 'name', label: 'Admin' },
  { key: 'username', label: 'Login username' },
  {
   key: 'allowedModules',
   label: 'Modules',
   className: 'admin-accounts-modules',
   render: row => (row.allowedModules || []).map(module => adminModules.find(item => item[0] === module)?.[1] || module).join(', '),
  },
  { key: 'allowedLocations', label: 'Locations', render: row => (row.allowedLocations || []).map(locationLabel).join(', ') },
  { key: 'isActive', label: 'Status', render: row => row.isActive ? 'Active' : 'Disabled' },
  { key: 'actions', label: 'Actions', render: row => (
   <div className="admin-accounts-actions">
    <Button variant="secondary" disabled={busy} onClick={() => {
     setEditing(row.username);
     setForm({...emptyForm, ...row, password: ''});
     setError('');
     setMessage('');
    }}>Edit permissions</Button>
    <Button variant="secondary" disabled={busy} onClick={() => changeActive(row)}>
     {row.isActive ? 'Disable access' : 'Enable access'}
    </Button>
   </div>
  ) },
 ];
 return <div className="scoped-admin-page">
 <header><h1>Admin Management</h1><p>Create admin accounts and manage their module and location access.</p></header>
 <Card><CardHeader title={editing?`Edit admin · ${editing}`:'Create restricted admin'} /><CardContent><p>The main admin keeps full access. These admins receive access only to selected modules and outlet locations.</p><form onSubmit={save} className="scoped-admin-form">
 <div className="scoped-admin-fields">
 <Input label="Admin name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} disabled={busy} />
 <Input label="Admin login username" value={form.username} onChange={e=>setForm({...form,username:e.target.value})} disabled={busy || Boolean(editing)} />
 {!editing && <Input label="Admin password (minimum 8 characters)" type="password" autoComplete="new-password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} disabled={busy} />}
 <Select label="Admin access" value={form.accessMode} onChange={e=>setForm({...form,accessMode:e.target.value})} disabled={busy} options={[{value:'READ_ONLY',label:'View only'},{value:'READ_WRITE',label:'Read & write'}]} />
 </div>
 <p className="scoped-admin-hint">{form.accessMode==='READ_ONLY'?'Can view selected modules and reports. Cannot create, edit, approve, dispatch or delete.':'Can view and make changes within the selected modules and locations.'}</p>
 <fieldset className="scoped-admin-options" disabled={busy}><legend>Allowed modules</legend><div className="scoped-admin-options-grid">{adminModules.map(([id,label])=><label key={id}><input type="checkbox" checked={form.allowedModules.includes(id)} onChange={()=>toggle('allowedModules',id)} /> <span>{label}</span></label>)}</div></fieldset>
 <fieldset className="scoped-admin-options" disabled={busy}><legend>Allowed locations</legend><p className="scoped-admin-hint">Assign city/region names to outlets first in Outlets → Assign location.</p><div className="scoped-admin-options-grid">{locations.map(location=><label key={location}><input type="checkbox" checked={form.allowedLocations.includes(location)} onChange={()=>toggle('allowedLocations',location)} /> <span>{locationLabel(location)}</span></label>)}</div></fieldset>
 <div className="scoped-admin-fields">
 <Select label="Attendance outlet" value={attendanceOutlet} disabled={busy}
   options={[{value:'',label:'No attendance linked'},...outlets.filter(outlet=>form.allowedLocations.includes(outlet.locationName?.trim() || '__UNASSIGNED__')).map(outlet=>({value:outlet.outletId,label:`${outlet.outletName || outlet.outletId} (${outlet.outletId})`}))]}
   onChange={event=>{setEmployees([]);setForm({...form,attendanceEmployee:event.target.value ? {outletId:event.target.value,empId:''} : null});}} />
 {attendanceOutlet && <Select label="Employee record for attendance" value={form.attendanceEmployee.empId || ''} disabled={busy}
   options={[{value:'',label:'Choose the admin’s employee record'},...employees.map(employee=>({value:employee.empId,label:`${employee.name || employee.employeeName || employee.empId}`}))]}
   onChange={event=>setForm({...form,attendanceEmployee:{outletId:attendanceOutlet,empId:event.target.value}})} />}
 </div>
 {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
 <div className="scoped-admin-form-actions"><Button type="submit" disabled={busy}>{busy?'Saving…':editing?'Save admin permissions':'Create admin login'}</Button>{editing && <Button type="button" variant="secondary" onClick={()=>{setEditing('');setForm(emptyForm);}}>Cancel edit</Button>}</div>
 </form></CardContent></Card>
 <Card><CardHeader title="Restricted admin accounts" /><CardContent><Table className="admin-accounts-table" columns={columns} data={admins} emptyStateMessage="No restricted admins created yet." /></CardContent></Card>
 </div>;
}

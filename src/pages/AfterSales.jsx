import ProductCode from '../components/ProductCode';
import ProductListBlocks from '../components/ProductListBlocks';
import GroupedProductPicker from '../components/GroupedProductPicker';
import {productionOption} from '../utils/productHierarchy';
import React, {useCallback, useContext, useEffect, useMemo, useState} from 'react';
import api from '../api/axios';
import {AuthContext} from '../context/AuthContext';
import {Card, CardHeader, CardContent} from '../components/ui/Card';
import {Button} from '../components/ui/Button';
import {Input, Select} from '../components/ui/Input';
import {Modal} from '../components/ui/Modal';
import ProductMrp from '../components/ProductMrp';
import './AfterSales.css';

const label=value=>String(value || '').toLowerCase().replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const message=err=>{const data=err.response?.data;return typeof data==='string'?data:Array.isArray(data)?data.join(' '):data?.error || data?.detail || 'Unable to save. Refresh and try again.';};
const currency=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(value || 0));
const empty={caseType:'REFURBISHMENT',saleId:'',unitNumber:'1',godownId:'',reason:'',inspectionNotes:'',customerName:'',customerPhone:'',customerAddress:'',originalDispatchDate:''};
export default function AfterSales({godownMode=false, factoryMode=false}) {
 const {role}=useContext(AuthContext);const admin=['MANAGER','FACTORY_MANAGER'].includes(role);
 const [directFactory,setDirectFactory]=useState(false);
 const [records,setRecords]=useState([]),[godowns,setGodowns]=useState([]),[sales,setSales]=useState([]),[products,setProducts]=useState([]);
 const [error,setError]=useState(''),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[search,setSearch]=useState('');
 const [creating,setCreating]=useState(false),[form,setForm]=useState(empty),[selectedId,setSelectedId]=useState(''),[action,setAction]=useState(''),[details,setDetails]=useState({});
 const [movementNotes,setMovementNotes]=useState('');
 const [requestId,setRequestId]=useState(()=>crypto.randomUUID());
 const load=useCallback(async()=>{setLoading(true);setError('');try {const data=await api.get('/after-sales');setRecords(data.cases || []);setGodowns(data.godowns || []);setDirectFactory(Boolean(data.directFactory));}catch(err){setError(message(err));}finally{setLoading(false);}},[]);
 useEffect(()=>{load();},[load]);
 useEffect(()=>{api.get('/products').then(data=>setProducts(data.products || [])).catch(err=>setError(message(err)));if(!admin && !godownMode)api.get('/after-sales/sales').then(data=>setSales(data.sales || [])).catch(err=>setError(message(err)));},[admin,godownMode]);
 const selected=records.find(r=>r.caseId===selectedId);
 const sale=sales.find(r=>r.saleId===form.saleId);
 const filtered=useMemo(()=>records.filter(r=>(!factoryMode || ['TO_FACTORY','AT_FACTORY','WORK_COMPLETE','REFURB_TO_GODOWN','FACTORY_ORDERED','NEW_TO_GODOWN','TO_OUTLET'].includes(r.status)) && [r.caseId,r.customerName,r.customerPhone,r.productName,r.replacementProductName,r.billNo,r.label,r.status].join(' ').toLowerCase().includes(search.toLowerCase())),[records,search,factoryMode]);
 const change=(field,value)=>{setForm(f=>({...f,[field]:value}));setRequestId(crypto.randomUUID());};
 const changeDetails=(field,value)=>{setDetails(f=>({...f,[field]:value}));setRequestId(crypto.randomUUID());};
 const submit=async()=>{setSaving(true);setError('');try {
   if(creating){await api.post('/after-sales',{...form,unitNumber:Number(form.unitNumber),requestId});setCreating(false);setForm(empty);}
   else {await api.post(`/after-sales/${selectedId}/action`,{...details,action,requestId});setAction('');}
   setRequestId(crypto.randomUUID());await load();
 }catch(err){setError(message(err));}finally{setSaving(false);}};
 const recordMovement=async value=>{setSaving(true);setError('');try{await api.post(`/after-sales/${selectedId}/action`,{action:value,notes:movementNotes,requestId});setMovementNotes('');setAction('');setRequestId(crypto.randomUUID());await load();}catch(err){setError(message(err));}finally{setSaving(false);}};
 const needsDetails=value=>['APPROVE','SET_REPLACEMENT_AMOUNTS','RECORD_PAYMENT','RECORD_REFUND','COMPLETE_REFURBISHMENT'].includes(value) || (['DISPATCH_REPLACEMENT_FROM_STOCK','ORDER_REPLACEMENT'].includes(value) && !selected?.originalDispatchDate);
 const openAction=value=>{setAction(value);setDetails({notes:movementNotes,refurbishmentMode:'',eligibilityBasis:'DISPATCH',originalDispatchDate:'',replacementProductId:'',originalCreditAmount:'',replacementPrice:'',amount:'',paymentMethod:'CASH',transactionReference:''});setRequestId(crypto.randomUUID());setError('');};
 return <div className="after-sales">
  <Card><CardHeader title={factoryMode?'After-sales factory work':'After-sales · Refurbishment & Replacement'} action={<Button variant="secondary" onClick={load} disabled={loading || saving}>Refresh</Button>}/><CardContent>
   <p>NIM outlet refurbishment: Outlet → Factory → Outlet → Customer.</p>
   <p>NIM outlet replacement: send the original bed directly to Factory for Inventory receipt. Factory sends the replacement to the outlet.</p>
   {!directFactory && <p>Other outlets use their assigned Godown for handovers.</p>}
   <p>Service beds are tracked separately from available stock. Each case represents one sold bed.</p>
   <Input label="Search cases by customer, product, invoice or status" value={search} onChange={e=>setSearch(e.target.value)}/>
   {!admin && !godownMode && <Button onClick={()=>{setForm({...empty,caseType:'REFURBISHMENT',godownId:''});setCreating(true);setError('');setRequestId(crypto.randomUUID());}}>Inspect bed / Create after-sales case</Button>}
  </CardContent></Card>
  {error && <p role="alert" className="after-sales-error">{error}</p>}
  {loading?<p>Loading after-sales cases…</p>:filtered.length===0?<p>No after-sales cases found.</p>:<div className="after-sales-list"><ProductListBlocks items={filtered} renderItem={r=><Card key={r.caseId}><CardContent>
    <span className="after-sales-tag">{r.label} bed</span><h3>{r.productName}<ProductCode item={r}/></h3><ProductMrp item={{productId:r.productId}}/>
    {r.replacementProductName && <p><strong>{r.replacementProductName}</strong> replaces <strong>{r.productName}<ProductCode item={r}/></strong> · Quantity: 1{r.replacementOrderId && <><br/>Order: {r.replacementOrderId}</>}</p>}
    <p>{r.customerName} · {r.customerPhone}</p><p>{label(r.status)} · {r.outletId} → {r.directFactory ? 'Factory' : r.godownId}</p>
    {r.caseType==='REPLACEMENT' && <p>Original bed: {label(r.returnStatus)}</p>}
    <Button variant="secondary" onClick={()=>{setSelectedId(r.caseId);setAction('');setMovementNotes('');setRequestId(crypto.randomUUID());setError('');}}>View case / Record movement</Button>
  </CardContent></Card>}/></div>}
  <Modal isOpen={creating || Boolean(selected)} onClose={()=>{if(!saving){setCreating(false);setSelectedId('');setAction('');}}} title={creating?'Submit after-sales inspection':`${selected?.label || ''} · Case details`}>
   {error && <p role="alert" className="after-sales-error">{error}</p>}
   {creating?<div className="after-sales-form">
    <Select label="Service type" options={['REFURBISHMENT','REPLACEMENT'].map(value=>({value,label:label(value)}))} value={form.caseType} onChange={e=>change('caseType',e.target.value)}/>
    <GroupedProductPicker codeKeypad searchAll placeholder="Search product code, name, customer, or invoice…" label="Original sold product / customer / invoice" value={form.saleId} onChange={value=>{change('saleId',value);change('unitNumber','1');}} options={[{value:'',label:'Choose the original sale'},...sales.map(r=>({...productionOption(r),productId:r.productId,value:r.saleId,label:`${r.customerName || 'Customer details needed'} · ${r.productName} · ${r.billNo || r.saleReferenceId} · ${r.saleDate}`}))]}/>
    {sale && <p>{sale.customerName} · {sale.customerPhone}<br/>{sale.customerAddress}<br/>{sale.productName}<ProductCode item={sale}/> · Sold quantity: {sale.quantity}</p>}
    {sale && ['customerName','customerPhone','customerAddress'].filter(field=>!sale[field]).map(field=><Input key={field} label={label(field.replace(/([A-Z])/g,' $1'))} value={form[field]} onChange={e=>change(field,e.target.value)}/>)}
    <Input label="Sold unit number (one case per bed)" type="number" min="1" max={sale?.quantity || 1} step="1" value={form.unitNumber} onChange={e=>change('unitNumber',e.target.value)}/>
    {!godownMode && !directFactory && <Select label="Assigned godown" options={[{value:'',label:'Choose godown'},...godowns]} value={form.godownId} onChange={e=>change('godownId',e.target.value)}/>}
    {form.caseType==='REPLACEMENT' && <><GroupedProductPicker codeKeypad searchAll placeholder="Search by product code or name…" label="New product B replacing the original product A" value={form.replacementProductId || ''} onChange={value=>change('replacementProductId',value)} options={products.map(productionOption)}/>{sale && form.replacementProductId && <p><strong>{products.find(p=>(p.product_id || p.productId)===form.replacementProductId)?.product_name}</strong> replaces <strong>{sale.productName}<ProductCode item={sale}/></strong> · Quantity: 1</p>}</>}
    {form.caseType==='REPLACEMENT' && sale && !sale.dispatchDate && <Input label="Verified original dispatch date" type="date" value={form.originalDispatchDate} onChange={e=>change('originalDispatchDate',e.target.value)}/>}
    <Input label="Customer request / reason" value={form.reason} onChange={e=>change('reason',e.target.value)}/>
    <Input label="Inspection findings and inspecting officer" value={form.inspectionNotes} onChange={e=>change('inspectionNotes',e.target.value)}/>
    <Button disabled={saving || !sale || (!directFactory && !form.godownId) || !form.reason.trim() || !form.inspectionNotes.trim() || (form.caseType==='REPLACEMENT' && !form.replacementProductId)} onClick={submit}>{saving?'Saving…':'Record inspected bed collected at outlet'}</Button>
   </div>:selected && <div className="after-sales-form">
    <strong>{selected.label} bed · {selected.productName}<ProductCode item={selected}/></strong><ProductMrp item={{productId:selected.productId}}/>
    <p>Case: {selected.caseId}<br/>Original sale: {selected.billNo || selected.saleReferenceId} · {selected.saleDate}<br/>Sold unit: {selected.unitNumber}</p>
    <p>{selected.customerName} · {selected.customerPhone}<br/>{selected.customerAddress}</p>
    <p>Outlet: {selected.outletId} · {selected.directFactory ? 'Direct to Factory' : `Godown: ${selected.godownId}`}<br/>Status: {label(selected.status)}<br/>Reason: {selected.reason}<br/>Inspection: {selected.inspectionNotes}</p>
    {selected.caseType==='REFURBISHMENT' && <p>Factory can repair this bed or supply a new bed of the same product. Return route: {selected.directFactory ? 'Factory → Outlet → Customer' : 'Factory → Godown → Outlet → Customer'}.</p>}
    {selected.replacementProductName && <p><strong>{selected.replacementProductName}</strong> replaces <strong>{selected.productName}<ProductCode item={selected}/></strong> · Quantity: 1{selected.replacementOrderId && <><br/>Replacement order: {selected.replacementOrderId}</>}<ProductMrp item={{productId:selected.replacementProductId}}/><br/>Eligible until: {selected.eligibilityDeadline}<br/>Price adjustment: {selected.priceHandling?label(selected.priceHandling):'Awaiting agreed amounts'}<br/>Returned bed: {label(selected.returnStatus)}</p>}
    {selected.caseType==='REFURBISHMENT' && ['REQUESTED','AT_OUTLET'].includes(selected.status) && <p>{selected.directFactory ? 'Record Send To Factory when the bed leaves the outlet.' : 'Record Send To Godown when the bed leaves the outlet.'}</p>}
    {selected.caseType==='REFURBISHMENT' && selected.history.some(event=>event.action==='COMPLETE_REFURBISHMENT') && ['REPAIR_SAME_BED','SUPPLY_NEW_SAME_PRODUCT'].includes(selected.refurbishmentMode) && <p>Factory work recorded: {selected.refurbishmentMode==='REPAIR_SAME_BED'?'Same bed repaired':'New bed supplied — same product'}</p>}
    {selected.caseType==='REPLACEMENT' && selected.adjustmentDirection && <section className="after-sales-form" aria-label="Replacement payment and refund details">
      <h4>Replacement payment / refund</h4>
      <p>Agreed credit for original bed: <strong>{currency(selected.originalCreditAmount)}</strong><br/>New bed price: <strong>{currency(selected.replacementPrice)}</strong></p>
      <p>{selected.adjustmentDirection==='PAYMENT'?'Customer pays extra':selected.adjustmentDirection==='REFUND'?'Refund to customer':'No price difference'}: <strong>{currency(selected.adjustmentAmount)}</strong><br/>Recorded: {currency(selected.adjustmentSettled)}<br/>Remaining {selected.adjustmentDirection==='REFUND'?'refund':'payment'}: <strong>{currency(selected.adjustmentBalance)}</strong><br/>Status: {label(selected.adjustmentStatus)}</p>
      <p>These are replacement adjustments linked to the original sale. Recording a refund logs money already returned; it does not transfer money through a bank.</p>
      {selected.adjustmentHistory?.length>0 && <><h4>Payment / refund history</h4><ol className="after-sales-history">{selected.adjustmentHistory.map(entry=><li key={entry.transactionId}><strong>{label(entry.direction)} · {currency(entry.amount)} · {label(entry.paymentMethod)}</strong><br/>{new Date(entry.recordedAt).toLocaleString()} · {entry.recordedBy}<br/>Reference: {entry.transactionReference || 'Cash'}<br/>{entry.notes}</li>)}</ol></>}
    </section>}
    {selected.caseType==='REPLACEMENT' && <>
      <p>Original bed route: {selected.directFactory ? 'Outlet → Factory Inventory Credit Note' : 'Outlet → Godown → Inventory Credit Note'}.<br/>Replacement delivery: {selected.directFactory ? 'Factory → Outlet → Customer' : 'Godown → Outlet → Customer'}.</p>
      {selected.status==='AT_GODOWN' && <p>Available godown stock for Product B: <strong>{selected.godownAvailableQty ?? 'Refresh to check'}</strong>{selected.replacementApproval!=='APPROVED' && <><br/>Six-month eligibility will be verified from the original dispatch date before supply.</>}</p>}
      {selected.replacementSource && <p>Replacement supplied from: <strong>{label(selected.replacementSource)}</strong></p>}
    </>}
    {(selected.availableActions || []).length>0 && <Input label="Comments (optional)" value={movementNotes} maxLength={2000} onChange={e=>{setMovementNotes(e.target.value);if(action)changeDetails('notes',e.target.value);setRequestId(crypto.randomUUID());}}/>}
    <div className="after-sales-actions">{(selected.availableActions || []).map(value=><Button key={value} variant={action===value?'primary':'secondary'} disabled={saving} onClick={()=>needsDetails(value)?openAction(value):recordMovement(value)}>{label(value)}</Button>)}</div>
    {action && <div className="after-sales-form"><h4>{label(action)}</h4>
      {action==='APPROVE' && selected.caseType==='REPLACEMENT' && <>
       {!selected.replacementProductId && <GroupedProductPicker codeKeypad searchAll placeholder="Search by product code or name…" label="Replacement product" value={details.replacementProductId} onChange={value=>changeDetails('replacementProductId',value)} options={products.map(productionOption)}/>}
       <p>Replacement eligibility: six months from the original dispatch date{selected.originalDispatchDate ? ` (${selected.originalDispatchDate})` : ''}.</p>
       {!selected.originalDispatchDate && <Input label="Verified original dispatch date (only if missing from the original sale)" type="date" value={details.originalDispatchDate} onChange={e=>changeDetails('originalDispatchDate',e.target.value)}/>}

      </>}
      {['APPROVE','SET_REPLACEMENT_AMOUNTS'].includes(action) && selected.caseType==='REPLACEMENT' && <>
       <Input label="Agreed return credit for Product A (₹)" type="number" min="0" step="0.01" value={details.originalCreditAmount} onChange={e=>changeDetails('originalCreditAmount',e.target.value)}/>
       <Input label="Agreed price of replacement Product B (₹)" type="number" min="0" step="0.01" value={details.replacementPrice} onChange={e=>changeDetails('replacementPrice',e.target.value)}/>
       {details.originalCreditAmount!=='' && details.replacementPrice!=='' && <p>{Number(details.replacementPrice)>Number(details.originalCreditAmount)?'Customer pays extra':Number(details.replacementPrice)<Number(details.originalCreditAmount)?'Refund due to customer':'No payment or refund due'}: <strong>{currency(Math.abs(Number(details.replacementPrice)-Number(details.originalCreditAmount)))}</strong></p>}
      </>}
      {['RECORD_PAYMENT','RECORD_REFUND'].includes(action) && <>
       <p>Record {action==='RECORD_PAYMENT'?'payment already received':'refund already paid'}. Remaining: {currency(selected.adjustmentBalance)}</p>
       <Input label={action==='RECORD_PAYMENT'?'Amount received (₹)':'Amount refunded (₹)'} type="number" min="0.01" step="0.01" max={selected.adjustmentBalance} value={details.amount} onChange={e=>changeDetails('amount',e.target.value)}/>
       <Select label="Payment / refund method" value={details.paymentMethod} onChange={e=>changeDetails('paymentMethod',e.target.value)} options={['CASH','UPI','CARD','BANK'].map(value=>({value,label:label(value)}))}/>
       <Input label="Transaction reference / receipt number" value={details.transactionReference} onChange={e=>changeDetails('transactionReference',e.target.value)}/>
      </>}
      {['DISPATCH_REPLACEMENT_FROM_STOCK','ORDER_REPLACEMENT'].includes(action) && !selected.originalDispatchDate && <Input label="Verified original dispatch date (only if missing from the original sale)" type="date" value={details.originalDispatchDate} onChange={e=>changeDetails('originalDispatchDate',e.target.value)}/>}
      {action==='COMPLETE_REFURBISHMENT' && <Select label="Factory work completed" value={details.refurbishmentMode} onChange={e=>changeDetails('refurbishmentMode',e.target.value)} options={[{value:'',label:'Choose the work completed'},{value:'REPAIR_SAME_BED',label:'Repaired the same bed'},{value:'SUPPLY_NEW_SAME_PRODUCT',label:'Supplied a new bed of the same product'}]}/>}
      <Button onClick={submit} disabled={saving}>{saving?'Saving…':`Confirm ${label(action)}`}</Button>
    </div>}
    <h4>Case history</h4><ol className="after-sales-history">{selected.history.map((event,i)=><li key={i}><strong>{label(event.action)}</strong><br/>{new Date(event.at).toLocaleString()} · {event.by}<br/>{event.notes}</li>)}</ol>
   </div>}
  </Modal>
 </div>;
}

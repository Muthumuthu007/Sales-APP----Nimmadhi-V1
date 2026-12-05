import React,{useContext,useEffect,useState} from 'react';
import api from '../api/axios';
import {businessDate} from '../utils/businessDate';
import {mappedMrp} from '../utils/productMrp';
import {ProductMrpContext} from '../context/ProductMrpContext';
import {Card,CardHeader,CardContent} from '../components/ui/Card';
import ReportPeriodPicker from '../components/ReportPeriodPicker';
import {reportPeriodRange} from '../utils/reportPeriods';
import {Button} from '../components/ui/Button';
import GroupedStockTable from '../components/GroupedStockTable';
const money=value=>value==null?'Not mapped':Number(value).toLocaleString('en-IN',{style:'currency',currency:'INR'});
const quantities = [
 ['openingQty','Opening'], ['receivedQty','Purchased / Received'], ['closingQty','Closing'],
 ['consumptionQty','Consumption'], ['soldQty','Sold'], ['transferOutQty','Transferred / Returned Out'],
 ['balanceAdjustmentQty','Balance Adjustment'],
];
const signedQuantity = value => value > 0 ? `+${value}` : value;
export default function StockMovementReport({outletId,catalogue,onBack,period='daily'}){
 const [day,setDay]=useState(()=>period==='monthly'?businessDate().slice(0,7):businessDate()),[snapshot,setSnapshot]=useState({key:'',rows:[],error:''}),[reload,setReload]=useState(0);
 const {prices}=useContext(ProductMrpContext);
 const range=reportPeriodRange(period,day),start=range?.start,end=range?.end,invalid=!range;
 const requestKey=`${outletId}:${day}:${reload}`;
 const loading=snapshot.key!==requestKey,rows=loading?[]:snapshot.rows,error=loading?'':snapshot.error;
 useEffect(()=>{if(!start || !end)return;let active=true;api.get('/reports/stock-movement',{params:{outletId,startDate:start,endDate:end}}).then(data=>{if(active)setSnapshot({key:requestKey,rows:data.products || [],error:''});}).catch(err=>{if(active)setSnapshot({key:requestKey,rows:[],error:err.response?.data?.error || 'Unable to load stock movement report.'});});return()=>{active=false;};},[outletId,start,end,requestKey]);
 const products=new Map(catalogue.map(p=>[String(p.value),p]));
 const data=rows.map(row=>{const product=products.get(String(row.product_id));const mrp=mappedMrp({...product,...row},prices);return {...row,referenceMrp:mrp,openingValue:mrp==null?null:Number(row.openingQty || 0)*mrp,closingValue:mrp==null?null:Number(row.closingQty || 0)*mrp};});
 const totals=Object.fromEntries(quantities.map(([field])=>[field,data.reduce((sum,row)=>sum+Number(row[field] || 0),0)]));
 const columns=[{key:'productName',label:'Product'},{key:'referenceMrp',label:'Reference MRP',render:row=>money(row.referenceMrp)},...quantities.map(([key,label])=>({key,label,render:row=>key==='balanceAdjustmentQty'?signedQuantity(row[key] ?? 0):Number(row[key] ?? 0)})),{key:'openingValue',label:'Opening MRP Value',render:row=>money(row.openingValue)},{key:'closingValue',label:'Closing MRP Value',render:row=>money(row.closingValue)}];
 const download=()=>{
  const csvCell=value=>'"'+String(value ?? '').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
  const lines=[['Report period',period],['From',start],['To',end],['Valuation','Current reference MRP; not historical costing'],columns.map(col=>col.label),...data.map(row=>columns.map(col=>row[col.key] ?? 'Not mapped'))];
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(line=>line.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`stock-movement-${period}-${outletId}-${start}-${end}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 };
 return <Card><CardHeader title={`${period[0].toUpperCase()+period.slice(1)} Stock Movement Report`} action={onBack&&<Button variant="secondary" onClick={onBack}>Back to reports</Button>}/><CardContent>
 <div style={{display:'flex',alignItems:'end',gap:'1rem',flexWrap:'wrap'}}><ReportPeriodPicker period={period} anchor={day} onChange={setDay}/><Button variant="secondary" disabled={invalid || loading} onClick={()=>setReload(v=>v+1)}>Refresh report</Button><Button disabled={invalid || loading || Boolean(error) || !data.length} onClick={download}>Download CSV</Button></div>
 <p><strong>Consumption</strong> = Opening + Purchased − Closing. This report uses received stock, including returns in, as Purchased.</p>
 <p><strong>Balance Adjustment</strong> = Closing − (Opening + Purchased − Sold − Transferred Out). Positive values increase the saved balance. Consumption + Balance Adjustment = Sold + Transferred Out.</p>
 <p>MRP values use the current product MRP as a reference, including for past dates; they are not historical costing. Products without an MRP show “Not mapped”.</p>
 {invalid?<p role="alert">Choose a valid report period.</p>:loading?<p role="status">Loading stock report…</p>:error?<p role="alert">{error}</p>:<>
 <div style={{display:'flex',flexWrap:'wrap',gap:'1.25rem',padding:'1rem 0'}}>{quantities.map(([field,label])=><div key={field}><span>{label}</span><br/><strong>{field==='balanceAdjustmentQty'?signedQuantity(totals[field]):totals[field]}</strong></div>)}</div>
 <GroupedStockTable catalogue={catalogue} columns={columns} data={data} emptyStateMessage="No stock records on or before this date."/>
 </>}
 </CardContent></Card>;
}

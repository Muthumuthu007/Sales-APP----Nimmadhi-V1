import React, {useEffect, useRef, useState} from 'react';
import api from '../api/axios';
import GroupedProductPicker from './GroupedProductPicker';
import {productionOption} from '../utils/productHierarchy';
import {Card, CardContent, CardHeader} from './ui/Card';
import {Input} from './ui/Input';
import {Button} from './ui/Button';

const PILLOWS_GROUP_ID = '62d5c1a8-dee0-45ca-96d7-59f1c3c7ffa2';

export default function GodownQuantityStock({direction, onSaved, refreshKey}) {
 const dealerReceipt = direction === 'IN';
 const [supplier, setSupplier] = useState('');
 const [products,setProducts]=useState([]),[stock,setStock]=useState([]),[product,setProduct]=useState(''),[quantity,setQuantity]=useState('1'),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [loadAttempt,setLoadAttempt]=useState(0),[loadError,setLoadError]=useState(''),[stockReady,setStockReady]=useState(false);
 const requestId=useRef(null);
 useEffect(()=>{
  let alive=true;
  setLoading(true);setLoadError('');setStockReady(false);
  Promise.allSettled([api.get('/products'),api.get('/godown/quantity-stock')]).then(([catalogue,inventory])=>{
   if(!alive)return;
   const failures=[];
   if(catalogue.status==='fulfilled')setProducts((catalogue.value.products||[]).map(productionOption));
   else failures.push('Unable to load the product catalogue.');
   if(inventory.status==='fulfilled'){setStock(inventory.value.stock||[]);setStockReady(true);}
   else failures.push('Unable to load godown stock. Stock changes are unavailable until it reloads.');
   setLoadError(failures.join(' '));setLoading(false);
  });
  return()=>{alive=false;};
 },[loadAttempt, refreshKey]);
 const availableIds=new Set(stock.filter(row=>Number(row.availableQty)>0).map(row=>String(row.productId)));
 const visibleProducts=direction==='OUT' ? (stockReady ? products.filter(option=>availableIds.has(String(option.value))) : []) : products.filter(option => option.groupId === PILLOWS_GROUP_ID
   || option.groupAncestors?.some(group => group.id === PILLOWS_GROUP_ID));
 const selected=stock.find(row=>row.productId===product);
 const available=Number(selected?.availableQty||0);
 const change=(setter,value)=>{requestId.current=null;setter(value);setNotice('');};
 const submit=async event=>{event.preventDefault();setError('');setNotice('');if(!stockReady){setError('Reload godown stock before saving.');return;}const count=Number(quantity);if(!product||!Number.isSafeInteger(count)||count<1){setError('Select a product and enter a positive whole quantity.');return;}if(direction==='OUT'&&count>available&&!requestId.current){setError('Quantity exceeds available stock.');return;}setBusy(true);requestId.current ||= crypto.randomUUID();try{const result=await api.post('/godown/quantity-stock',{productId:product,quantity:count,direction,requestId:requestId.current,...(dealerReceipt ? {source: 'THIRD_PARTY_DEALER', supplier} : {})});setStock(rows=>[...rows.filter(row=>row.productId!==product),{...selected,...result}]);requestId.current=null;setNotice(`Stock updated. Available quantity: ${result.availableQty}.`);setQuantity('1');setSupplier('');if(direction==='OUT'&&Number(result.availableQty)<=0)setProduct('');onSaved?.();}catch(err){setError(err.response?.data?.error||'Unable to save. Retry to check or complete this movement safely.');try{const inventory=await api.get('/godown/quantity-stock');setStock(inventory.stock||[]);}catch{/* Keep the original error visible. */}}finally{setBusy(false);}};
 return <Card><CardHeader title={direction==='IN'?'Third-party pillow stock in':'Sales Out'}/><CardContent><p>{direction==='IN'?'Receive pillows from a dealer into this godown’s available stock.':'Remove products from godown stock. No bill or payment is created.'}</p>{loadError&&<div role="alert"><p>{loadError}</p><Button type="button" variant="secondary" disabled={busy||loading} onClick={()=>setLoadAttempt(value=>value+1)}>Retry loading</Button></div>}{loading&&<p role="status">Loading products and stock…</p>}{direction==='OUT'&&stockReady&&!loading&&!loadError&&!visibleProducts.length&&<p role="status">No products are currently available for Sales Out.</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<form onSubmit={submit} style={{display:'grid',gap:'1rem',maxWidth:'760px'}}><GroupedProductPicker options={visibleProducts} value={visibleProducts.some(option=>option.value===product)?product:''} onChange={value=>change(setProduct,value)} disabled={busy||loading}/>{product&&stockReady&&<p>Available: <strong>{available}</strong> · Reserved: {Number(selected?.reservedQty||0)}</p>}<Input label="Quantity" type="number" min="1" step="1" value={quantity} disabled={busy||loading} onChange={event=>change(setQuantity,event.target.value)}/>{dealerReceipt && <Input label="Supplier / reference (optional)" maxLength={150} value={supplier} disabled={busy||loading} onChange={event=>change(setSupplier,event.target.value)} />}<Button type="submit" disabled={busy||loading||!stockReady||!product||(direction==='OUT'&&!availableIds.has(String(product))&&!requestId.current)}>{busy?'Saving…':direction==='IN'?'Confirm product in':'Confirm sales out'}</Button></form></CardContent></Card>;
}

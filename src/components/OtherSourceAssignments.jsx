import React from 'react';
import ProductCode from './ProductCode';
import { outletLabel } from '../utils/outlets';

export default function OtherSourceAssignments({items=[], source, outlets=[], godowns=[]}) {
 if (!items.length) return null;
 const sourceLabel = (id) => {
  const godownName = godowns.find(godown => godown.godownId === id)?.godownName;
  return godownName ? `${godownName} (${id})` : outletLabel(id, outlets);
 };
 return <div className="order-contents-column">
  <strong>Assigned to {source}</strong>
  <ul>
   {items.map(item=><li key={item.lineId || item.productId}>
    {item.productName || item.productId}<ProductCode item={item}/> × {item.quantity}
    {item.isFree && ' · Complimentary'}
    {source==='Godown' && item.sourceLocationId && ` · ${sourceLabel(item.sourceLocationId)}`}
    {' · '}{item.dispatchedQty || 0} dispatched
   </li>)}
  </ul>
 </div>;
}

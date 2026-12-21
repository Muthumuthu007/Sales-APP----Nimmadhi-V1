import React from 'react';
import ProductCode from './ProductCode';

export default function OtherSourceAssignments({items=[], source}) {
 if (!items.length) return null;
 return <div className="order-contents-column">
  <strong>Assigned to {source}</strong>
  <ul>
   {items.map(item=><li key={item.lineId || item.productId}>
    {item.productName || item.productId}<ProductCode item={item}/> × {item.quantity}
    {item.isFree && ' · Complimentary'}
    {source==='Godown' && item.sourceLocationId && ` · ${item.sourceLocationId}`}
    {' · '}{item.dispatchedQty || 0} dispatched
   </li>)}
  </ul>
 </div>;
}

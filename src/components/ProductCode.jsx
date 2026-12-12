import React, {useContext} from 'react';
import {ProductMrpContext} from '../context/ProductMrpContext';

export function useProductCode(item, productId) {
 const {productCodes}=useContext(ProductMrpContext);
 const id=productId ?? item?.productId ?? item?.product_id ?? item?.value;
 return item?.productCode || item?.product_code || productCodes?.get(String(id));
}

export default function ProductCode({item, productId}) {
 const code=useProductCode(item,productId);
 return code ? <small title="Product code" style={{marginInlineStart:'.4em',whiteSpace:'nowrap',fontWeight:600}}>({code})</small> : null;
}

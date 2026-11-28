export function saleEditAccess(invoice,now=Date.now()) {
 if(!invoice?.canEdit)return {allowed:false,reason:invoice?.editBlockedReason || 'This sale is view only.'};
 const deadline=Date.parse(invoice.editExpiresAt);
 if(!Number.isFinite(deadline))return {allowed:false,reason:'The original recording time is unavailable. Refresh this record.'};
 return now<deadline?{allowed:true,reason:''}:{allowed:false,reason:'The 24-hour edit window has closed. This sale is now view only.'};
}

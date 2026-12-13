import React, {useEffect, useRef, useState} from 'react';
import {MessageSquare, Plus, Send} from 'lucide-react';
import {Link} from 'react-router-dom';
import api from '../api/axios';
import {VoiceCapture} from '../components/VoiceOrder';
import {Button} from '../components/ui/Button';
import './AskSales.css';

const reportLinks = {
 'Sales Record':'/sales-record',
 'Stock Movement Report':'/outlets/overview',
 'Dispatch History':'/dispatch',
};
const examples = [
 'What were the sales for NIM001 this month?',
 'Show the closing stock for NIM001 today.',
 'How many units were dispatched to NIM001 this week?',
];
const labels = {
 invoices:'Invoices', quantity:'Units sold', totalAmount:'Sales total', taxableAmount:'Taxable sales',
 productCount:'Products', openingQty:'Opening stock', receivedQty:'Received', soldQty:'Sold',
 transferOutQty:'Transferred out', closingQty:'Closing stock', consumptionQty:'Consumption',
 balanceAdjustmentQty:'Balance adjustment', productFilter:'Product filter',
 dispatchRecords:'Dispatch records', dispatchedQuantity:'Units dispatched',
};

export default function AskSales() {
 const [draft,setDraft]=useState('');
 const [messages,setMessages]=useState([]);
 const [pending,setPending]=useState(false);
 const work=useRef(null);
 const thread=useRef(null);
 const input=useRef(null);
 useEffect(()=>()=>work.current?.abort(),[]);
 useEffect(()=>{
  const conversation=thread.current;
  if(conversation) conversation.scrollTop=conversation.scrollHeight;
 },[messages]);

 async function send(prompt, retry=false) {
  if(!prompt || work.current) return;
  const controller=new AbortController();
  work.current=controller;
  setPending(true);
  if(!retry) setDraft('');
  const history=messages.filter(message=>message.role==='user' && !message.failed);
  const turn=retry ? messages.at(-1).turn : (messages.at(-1)?.turn ?? 0)+1;
  setMessages(current=>[...(retry ? current.slice(0,-2) : current),{role:'user',text:prompt,turn},
   {role:'assistant',pending:true,turn}]);
  try {
   const response=await api.post('/manager/ask-sales',{
    question:prompt,previousQuestions:history.slice(-3).map(message=>message.text),
   },{timeout:30000,signal:controller.signal});
   if(!controller.signal.aborted) setMessages(current=>[...current.slice(0,-1),{
    role:'assistant',text:response.answer,sources:response.sources,turn,
   }]);
  } catch(failure) {
   if(!controller.signal.aborted) setMessages(current=>[
    ...current.slice(0,-2),{role:'user',text:prompt,failed:true,turn},
    {role:'assistant',text:failure.response?.data?.error || failure.response?.data?.detail || 'Unable to load a report. Try again.',
     retry:prompt,turn},
   ]);
  } finally {
   if(work.current===controller) work.current=null;
   if(!controller.signal.aborted) setPending(false);
  }
 }

 return <section className="ask-sales" aria-labelledby="ask-sales-title">
  <header className="ask-sales-header">
   <MessageSquare aria-hidden="true" size={25}/><h1 id="ask-sales-title">Ask Sales</h1>
   <Button type="button" variant="secondary" disabled={pending || !messages.length} onClick={()=>{
    setMessages([]);setDraft('');input.current?.focus();
   }}><Plus size={16} aria-hidden="true"/> New chat</Button>
  </header>
  <div ref={thread} className="ask-sales-history" role="log" aria-label="Conversation" aria-live="polite">
   {!messages.length && <div className="ask-sales-empty">
    <p>Ask about sales, stock movement, or dispatch for an outlet.</p>
    <div className="ask-sales-examples">
     {examples.map(example=><button key={example} type="button" onClick={()=>{
      setDraft(example);input.current?.focus();
     }}>{example}</button>)}
    </div>
   </div>}
   {messages.map((message,index)=><article
    key={`${message.turn}-${message.role}`}
    className={`ask-sales-message ask-sales-message--${message.role}`}
   >
    <span className="ask-sales-sender">{message.role==='user'?'You':'Ask Sales'}</span>
    <p className="ask-sales-message-text">{message.pending?'Looking up your report…':message.text}</p>
    {(message.sources || []).map((source,sourceIndex)=><details key={sourceIndex}>
     <summary>{source.report} · {source.outletId} · {source.startDate} to {source.endDate}</summary>
     <dl>{Object.entries(source.figures || {}).map(([key,value])=><React.Fragment key={key}>
      <dt>{labels[key] || key}</dt><dd>{['totalAmount','taxableAmount'].includes(key) ? '₹' : ''}{value}</dd>
     </React.Fragment>)}</dl>
     {reportLinks[source.report] && <Link to={reportLinks[source.report]}>Open report area</Link>}
    </details>)}
    {message.retry && index===messages.length-1 &&
     <Button type="button" variant="secondary" disabled={pending} onClick={()=>send(message.retry,true)}>Retry</Button>}
   </article>)}
  </div>
  <form className="ask-sales-form" onSubmit={event=>{event.preventDefault();void send(draft.trim());}}>
   <textarea ref={input} aria-label="Message Ask Sales" placeholder="Message Ask Sales…" value={draft}
    onChange={event=>setDraft(event.target.value)} maxLength={800} rows={2}
    onKeyDown={event=>{
     if(event.key==='Enter' && !event.shiftKey && !event.nativeEvent.isComposing){
      event.preventDefault();
      void send(draft.trim());
     }
    }}/>
   <div className="ask-sales-actions">
    <VoiceCapture fixedLanguage="en-IN" onTranscript={value=>{setDraft(value.slice(0,800));input.current?.focus();}} disabled={pending}/>
    <Button type="submit" disabled={pending || !draft.trim()}><Send size={16} aria-hidden="true"/> Send</Button>
   </div>
  </form>
 </section>;
}

import React, {useEffect, useRef, useState} from 'react';
import {MessageSquare, Send} from 'lucide-react';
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
 const [question,setQuestion]=useState('');
 const [messages,setMessages]=useState([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const work=useRef(null);
 useEffect(()=>()=>work.current?.abort(),[]);
 async function submit(event) {
  event.preventDefault();
  const prompt=question.trim();
  if (!prompt || work.current) return;
  const controller=new AbortController();
  work.current=controller;
  setBusy(true);
  setError('');
  try {
   const answer=await api.post('/manager/ask-sales',{
    question:prompt,previousQuestions:messages.slice(-3).map(item=>item.question),
   },{timeout:30000,signal:controller.signal});
   if (controller.signal.aborted) return;
   setMessages(current=>[...current,{question:prompt,...answer}]);
   setQuestion('');
  } catch (failure) {
   if (!controller.signal.aborted) setError(failure.response?.data?.error || failure.response?.data?.detail || 'Unable to ask Sales. Please try again.');
  } finally {
   if (work.current===controller) work.current=null;
   if (!controller.signal.aborted) setBusy(false);
  }
 }

 return <main className="ask-sales">
  <header><MessageSquare aria-hidden="true" size={25}/><h1>Ask Sales</h1></header>
  <p>Ask about sales, stock movement, or dispatch for an outlet.</p>
  {!messages.length && <div className="ask-sales-examples">
   {examples.map(example=><button key={example} type="button" disabled={busy} onClick={()=>setQuestion(example)}>{example}</button>)}
  </div>}
  {!!messages.length && <div className="ask-sales-history" aria-live="polite" aria-label="Conversation">
   {messages.map((message,index)=><article key={index}>
    <p className="ask-sales-question">{message.question}</p>
    <p className="ask-sales-answer">{message.answer}</p>
    {(message.sources || []).map((source,sourceIndex)=><details key={sourceIndex}>
     <summary>{source.report} · {source.outletId} · {source.startDate} to {source.endDate}</summary>
     <dl>{Object.entries(source.figures || {}).map(([key,value])=><React.Fragment key={key}>
      <dt>{labels[key] || key}</dt><dd>{['totalAmount','taxableAmount'].includes(key) ? '₹' : ''}{value}</dd>
     </React.Fragment>)}</dl>
     {reportLinks[source.report] && <Link to={reportLinks[source.report]}>Open report area</Link>}
    </details>)}
   </article>)}
  </div>}
  <form className="ask-sales-form" onSubmit={submit}>
   <label htmlFor="ask-sales-question">Your question</label>
   <textarea id="ask-sales-question" value={question} onChange={event=>setQuestion(event.target.value)} disabled={busy} maxLength={800} rows={3}/>
   <div className="ask-sales-actions">
    <VoiceCapture fixedLanguage="en-IN" onTranscript={value=>setQuestion(value.slice(0,800))} disabled={busy}/>
    <Button type="submit" disabled={busy || !question.trim()}><Send size={16} aria-hidden="true"/> Ask</Button>
   </div>
   {busy && <p role="status">Looking up your report…</p>}
   {error && <p role="alert">{error}</p>}
  </form>
 </main>;
}

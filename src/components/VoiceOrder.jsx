import React, {useEffect, useRef, useState} from 'react';
import {Mic, Square} from 'lucide-react';
import api from '../api/axios';
import {matchVoiceOrder} from '../utils/voiceOrder';
import {Button} from './ui/Button';

function release(capture) {
 clearTimeout(capture.timer);
 capture.input?.disconnect();
 capture.processor?.disconnect();
 capture.stream?.getTracks().forEach(track => track.stop());
 if (capture.context && capture.context.state !== 'closed') void capture.context.close();
}

function waitForResult(signal) {
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(new DOMException('Recording canceled','AbortError'));return;}
  const stop=()=>{
   clearTimeout(timer);
   reject(new DOMException('Recording canceled','AbortError'));
  };
  const timer=setTimeout(()=>{
   signal.removeEventListener('abort',stop);
   resolve();
  },1800);
  signal.addEventListener('abort',stop,{once:true});
 });
}

export function VoiceCapture({onTranscript, onStart, disabled, example, fixedLanguage, transcribingLabel='Transcribing…'}) {
 const [selectedLanguage,setLanguage]=useState('ta-IN');
 const language=fixedLanguage || selectedLanguage;
 const [status,setStatus]=useState('idle');
 const [error,setError]=useState('');
 const session=useRef(null);
 const request=useRef(null);
 const mounted=useRef(false);
 useEffect(()=>{
  mounted.current=true;
  return ()=>{
   mounted.current=false;
   if(session.current) release(session.current);
   session.current=null;
   request.current?.abort();
  };
 },[]);

 async function stop() {
  const capture=session.current;
  if (!capture?.context) return;
  session.current=null;
  const sampleRate=capture.context.sampleRate;
  release(capture);
  const controller=new AbortController();
  request.current=controller;
  setStatus('transcribing');
  const payload=new FormData();
  payload.append('audio',new Blob(capture.chunks,{type:'application/octet-stream'}),'command.pcm');
  payload.append('sampleRate',String(sampleRate));
  payload.append('language',capture.language);
  try {
   const {ticket}=await api.post('/outlet/voice-order/transcribe',payload,{
    headers:{'Content-Type':undefined},signal:controller.signal,timeout:12000,
   });
   if (!ticket) throw new Error('Invalid recording ticket');
   for(let attempt=0;attempt<35;attempt++){
    await waitForResult(controller.signal);
    const result=await api.get('/outlet/voice-order/result',{
     params:{ticket},signal:controller.signal,timeout:12000,
    });
    if (typeof result.transcript==='string') {
     if (!controller.signal.aborted) onTranscript(result.transcript);
     return;
    }
   }
   if (!controller.signal.aborted) setError('Transcription is taking too long. Please retry or enter the order manually.');
  } catch (failure) {
   if (!controller.signal.aborted) setError(failure.response?.data?.error || 'Unable to transcribe. You can type instead.');
  } finally {
   if (!controller.signal.aborted) setStatus('idle');
   if (request.current===controller) request.current=null;
  }
 }

 async function start() {
  if (session.current || status!=='idle') return;
  onStart?.();
  setError('');
  const Audio=window.AudioContext || window.webkitAudioContext;
  if (!Audio || !navigator.mediaDevices?.getUserMedia) {
   setError('This browser cannot record audio. Enter the code and quantity manually.');
   return;
  }
  const capture={chunks:[],language};
  session.current=capture;
  setStatus('opening');
  try {
   capture.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
   if (!mounted.current || session.current!==capture) { release(capture); return; }
   capture.context=new Audio({sampleRate:16000});
   await capture.context.resume();
   if (!mounted.current || session.current!==capture) { release(capture); return; }
   capture.input=capture.context.createMediaStreamSource(capture.stream);
   capture.processor=capture.context.createScriptProcessor(2048,1,1);
   capture.processor.onaudioprocess=event=>{
    const input=event.inputBuffer.getChannelData(0);
    const pcm=new DataView(new ArrayBuffer(input.length*2));
    for(let i=0;i<input.length;i++){
     const sample=Math.min(1,Math.max(-1,input[i]));
     pcm.setInt16(i*2,sample<0?sample*32768:sample*32767,true);
    }
    capture.chunks.push(pcm.buffer);
   };
   capture.input.connect(capture.processor);
   capture.processor.connect(capture.context.destination);
   capture.timer=setTimeout(()=>void stop(),11000);
   setStatus('recording');
  } catch {
   release(capture);
   if (session.current!==capture || !mounted.current) return;
   session.current=null;
   setStatus('idle');
   setError('Could not open the microphone. Check its connection or browser permission.');
  }
 }

 return <>
  <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
   {!fixedLanguage && <label>Language <select value={language} onChange={event=>setLanguage(event.target.value)} disabled={status!=='idle' || disabled}>
    <option value="ta-IN">தமிழ்</option><option value="en-IN">English</option>
   </select></label>}
   {status==='recording' ? <Button type="button" onClick={stop}><Square size={16}/> Stop recording</Button>
    : <Button type="button" variant="secondary" disabled={disabled || status!=='idle'} onClick={start}><Mic size={16}/> Start recording</Button>}
  </div>
  {example && <small>{language==='ta-IN' ? example.ta : example.en}</small>}
  {status!=='idle' && <span role="status">{{opening:'Waiting for microphone…',recording:'Recording…',transcribing:transcribingLabel}[status]}</span>}
  {error && <span role="alert">{error}</span>}
 </>;
}

export default function VoiceOrder({options, onAdd, disabled}) {
 const [transcript,setTranscript]=useState('');
 const suggestion=transcript ? matchVoiceOrder(transcript,options) : null;

 return <section style={{display:'grid',gap:8,border:'1px solid var(--color-border)',borderRadius:10,padding:12}} aria-label="Speak order">
  <strong>Speak order</strong>
  <VoiceCapture onTranscript={setTranscript} onStart={()=>setTranscript('')} disabled={disabled}
   transcribingLabel="Reading order…"
   example={{ta:'பொருள் குறியீடு பூஜ்ஜியம் பூஜ்ஜியம் ஒன்று, எண்ணிக்கை பத்து.',en:'Product code zero zero one, quantity ten.'}} />
  {transcript && <div><strong>Heard</strong> <span>{transcript}</span></div>}
  {suggestion?.error && <span role="alert">{suggestion.error}</span>}
  {suggestion?.product && <div style={{display:'grid',gap:8}}>
   <strong>{suggestion.product.label} ({suggestion.code}) · Quantity {suggestion.quantity}</strong>
   <Button type="button" variant="secondary" disabled={disabled} onClick={()=>{
    onAdd(suggestion.product.value,suggestion.quantity);
    setTranscript('');
   }}>Add to order draft</Button>
  </div>}
 </section>;
}

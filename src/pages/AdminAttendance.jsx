import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import api from '../api/axios';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import './EmployeeAttendance.css';

const endpoint = '/manager/my-attendance';
const options = { ignoreLocationScope: true };

export default function AdminAttendance() {
  const [record, setRecord] = useState(null);
  const [stream, setStream] = useState(null);
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const mountedRef = useRef(false);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setStream(null);
  };

  useEffect(() => {
    mountedRef.current = true;
    api.get(endpoint, options).then(data => {
      if (mountedRef.current) setRecord(data);
    }).catch(() => {
      if (mountedRef.current) setError('Unable to load today’s attendance. You can still submit a selfie.');
    }).finally(() => {
      if (mountedRef.current) setBusy(false);
    });
    return () => {
      mountedRef.current = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (stream && videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  async function openCamera() {
    setError('');
    setBusy(true);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (!mountedRef.current) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = media;
      setPhoto('');
      setStream(media);
    } catch {
      if (mountedRef.current) setError('Allow camera access to take an attendance selfie.');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) {
      setError('Wait for the camera preview to load.');
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    setPhoto(canvas.toDataURL('image/jpeg', 0.8));
    setError('');
    stopCamera();
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      setRecord(await api.post(endpoint, { photo: photo.split(',')[1] }, options));
      setPhoto('');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to save attendance. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="employee-attendance">
      <header className="employee-attendance-heading">
        <div><h2>My Attendance</h2><p>Take a selfie to mark yourself present for today.</p></div>
      </header>
      <Card className="employee-attendance-card">
        <CardContent>
          {error && <p role="alert" className="employee-attendance-error">{error}</p>}
          {record?.present ? (
            <p role="status"><strong>Present</strong> · {record.date}</p>
          ) : stream || photo ? (
            <div className="employee-attendance-capture">
              {stream ? <video ref={videoRef} autoPlay playsInline muted /> : <img src={photo} alt="Attendance selfie preview" style={{ display: 'block', maxWidth: '100%' }} />}
              <div className="employee-attendance-capture-actions">
                {stream ? <Button onClick={capture}><Camera size={17} />Take selfie</Button> : <Button onClick={submit} disabled={busy}>Submit selfie</Button>}
                <Button variant="secondary" disabled={busy} onClick={() => { stopCamera(); setPhoto(''); }}>Cancel</Button>
              </div>
            </div>
          ) : (
            <Button onClick={openCamera} disabled={busy}><Camera size={17} />{busy ? 'Please wait…' : 'Open camera'}</Button>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

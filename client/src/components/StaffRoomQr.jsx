import { useState } from 'react';
import { staffRoomQrUrl } from '../api/staff.js';
import Banner from './Banner.jsx';
import Modal from './Modal.jsx';
import { PageLoading } from './Spinner.jsx';

export default function StaffRoomQr({ room, onClose }) {
  const [imageStatus, setImageStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  function retry() {
    setImageStatus('loading');
    setAttempt((value) => value + 1);
  }

  return (
    <Modal
      open
      title={`${room.name} check-in QR`}
      onClose={onClose}
      footer={
        <button type="button" className="btn" disabled={imageStatus !== 'ready'} onClick={() => window.print()}>
          Print QR
        </button>
      }
    >
      <div className="staff-qr-sheet">
        {imageStatus === 'loading' && <PageLoading label="Loading QR code…" />}
        {imageStatus === 'error' && (
          <Banner
            variant="danger"
            title="Couldn’t load the QR code"
            action={<button type="button" className="btn small" onClick={retry}>Try again</button>}
          />
        )}
        <img
          key={attempt}
          hidden={imageStatus !== 'ready'}
          src={staffRoomQrUrl(room.id)}
          alt={`Check-in QR code for ${room.name}`}
          width="360"
          height="360"
          onLoad={() => setImageStatus('ready')}
          onError={() => setImageStatus('error')}
        />
        <p>Check-in code <code>{room.checkinCode}</code></p>
      </div>
    </Modal>
  );
}

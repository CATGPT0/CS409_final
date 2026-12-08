import { useEffect, useState } from 'react';
import { listStaffRooms, rotateStaffRoomCode } from '../api/staff.js';
import { Banner, ConfirmDialog, EmptyState, PageLoading, StatusTag } from '../components';
import StaffRoomQr from '../components/StaffRoomQr.jsx';
import StaffStats from '../components/StaffStats.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Staff() {
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [qrRoom, setQrRoom] = useState(null);
  const [roomToRotate, setRoomToRotate] = useState(null);
  const [rotationError, setRotationError] = useState(null);
  const toast = useToast();

  useEffect(() => {
    const controller = new AbortController();
    listStaffRooms({ signal: controller.signal })
      .then(({ rooms }) => {
        if (!controller.signal.aborted) setResult({ rooms });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ error });
      });
    return () => controller.abort();
  }, [reloadKey]);

  function retry() {
    setResult(null);
    setReloadKey((key) => key + 1);
  }

  function confirmRotation(room) {
    setRotationError(null);
    setRoomToRotate(room);
  }

  async function rotateCode() {
    setRotationError(null);
    try {
      const { room } = await rotateStaffRoomCode(roomToRotate.id);
      setResult(({ rooms }) => ({ rooms: rooms.map((item) => item.id === room.id ? room : item) }));
      setRoomToRotate(null);
      toast.success(`Check-in code updated for ${room.name}.`);
    } catch (error) {
      setRotationError(error);
    }
  }

  return (
    <>
      <h1>Staff dashboard</h1>
      <StaffStats />
      <section aria-labelledby="staff-rooms-heading">
        <div className="section-head">
          <h2 id="staff-rooms-heading">Rooms</h2>
        </div>

        {!result ? (
          <PageLoading label="Loading rooms…" />
        ) : result.error ? (
          <Banner
            variant="danger"
            title="Couldn’t load rooms"
            action={<button type="button" className="btn small" onClick={retry}>Try again</button>}
          >
            {result.error.message}
          </Banner>
        ) : result.rooms.length === 0 ? (
          <EmptyState title="No rooms to display" />
        ) : (
          <ul className="cards staff-rooms">
            {result.rooms.map((room) => (
              <li key={room.id} className="panel staff-room">
                <div className="row staff-room-header">
                  <h3>{room.name}</h3>
                  <StatusTag variant={room.active ? 'success' : 'neutral'}>
                    {room.active ? 'Active' : 'Inactive'}
                  </StatusTag>
                </div>
                <p className="meta staff-room-location">{room.building} · Floor {room.floor}</p>
                <dl className="staff-room-details">
                  <dt>Capacity</dt>
                  <dd>{room.capacity} seats</dd>
                  <dt>Equipment</dt>
                  <dd>{room.features.join(', ') || 'None listed'}</dd>
                  <dt>Check-in code</dt>
                  <dd><code>{room.checkinCode}</code></dd>
                </dl>
                <div className="actions staff-room-actions">
                  <button type="button" className="btn small" onClick={() => setQrRoom(room)}>View QR</button>
                  <button type="button" className="btn small ghost" onClick={() => confirmRotation(room)}>Rotate code</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {qrRoom && <StaffRoomQr room={qrRoom} onClose={() => setQrRoom(null)} />}
      {roomToRotate && (
        <ConfirmDialog
          open
          title={`Rotate check-in code for ${roomToRotate.name}?`}
          message="The current code and any printed QR codes for this room will stop working immediately."
          confirmLabel="Rotate code"
          danger
          onConfirm={rotateCode}
          onCancel={() => setRoomToRotate(null)}
        >
          {rotationError && <Banner variant="danger">{rotationError.message}</Banner>}
        </ConfirmDialog>
      )}
    </>
  );
}

import React, { useEffect, useState } from 'react';

export function OfflineShell() {
  const [message, setMessage] = useState(
    import.meta.env.PROD
      ? 'Preparing the offline interface…'
      : 'Development mode: build and serve with Node to verify offline reopening.'
  );
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const connection = () => setOnline(navigator.onLine);
    addEventListener('online', connection);
    addEventListener('offline', connection);
    return () => {
      removeEventListener('online', connection);
      removeEventListener('offline', connection);
    };
  }, []);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (!('serviceWorker' in navigator)) {
      setMessage(
        'Offline interface unavailable: use a supported browser on HTTPS or localhost.'
      );
      return;
    }
    let disposed = false,
      registration;
    const update = () => {
      if (disposed) return;
      setMessage(
        registration?.waiting
          ? 'Update downloaded. Close every Fieldnotes tab and reopen to use it.'
          : navigator.serviceWorker.controller
            ? 'Ready for offline reopening on this device.'
            : 'Preparing the offline interface…'
      );
    };
    navigator.serviceWorker.addEventListener('controllerchange', update);
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((value) => {
        registration = value;
        update();
        const watch = (worker) =>
          worker?.addEventListener('statechange', () => {
            if (disposed) return;
            if (worker.state === 'redundant' && !navigator.serviceWorker.controller)
              setMessage(
                'Offline setup failed. Keep a connection, reload and try again.'
              );
            else update();
          });
        watch(value.installing);
        value.addEventListener('updatefound', () => watch(value.installing));
      })
      .catch(() => {
        if (!disposed)
          setMessage('Offline setup failed. Keep a connection, reload and try again.');
      });
    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener('controllerchange', update);
    };
  }, []);
  return (
    <section className="panel" aria-labelledby="offline-interface-title">
      <h2 id="offline-interface-title">Offline interface</h2>
      <p role="status">{message}</p>
      <p>
        {online
          ? 'Browser reports a connection; the server may still be unavailable.'
          : 'Browser reports offline. Server requests need a connection.'}
      </p>
      <p className="hint">
        Wait for readiness before testing offline. Reopening the interface does not
        verify your login. Your browser may offer Install or Add to Home Screen; the
        menu differs by browser.
      </p>
    </section>
  );
}

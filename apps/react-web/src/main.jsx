import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';

function App() {
  const [connection,setConnection] = useState({state:'checking'});
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health',{signal:controller.signal,cache:'no-store'})
      .then(async response => {
        if(!response.ok) throw new Error('The API did not answer successfully.');
        const data = await response.json();
        if(data.backend !== 'node-express' || data.contractVersion !== '1') throw new Error('Unexpected backend contract.');
        setConnection({state:'connected',backend:data.backend});
      })
      .catch(error => {if(error.name !== 'AbortError') setConnection({state:'error'});});
    return () => controller.abort();
  },[]);
  return <main>
    <p className="eyebrow">FIELDNOTES / NODE + REACT</p>
    <h1>Offline forms, built step by step.</h1>
    <p className="intro">This is the working source foundation for the new coding tutorial. Authentication, saved forms and offline sync are the next implementation steps.</p>
    <section aria-labelledby="connection-title">
      <h2 id="connection-title">Backend connection</h2>
      <p role="status">{connection.state === 'connected' ? 'Connected to the Node.js API.' : connection.state === 'error' ? 'Could not reach the Node.js API. Start the API and reload.' : 'Checking the Node.js API…'}</p>
      <p>React renders this page. Its request to <code>/api/health</code> is answered by the separate Express server.</p>
    </section>
    <aside><strong>Foundation only</strong><p>No login, offline persistence or upload behaviour is claimed yet. This screen confirms that the two real applications communicate.</p></aside>
  </main>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './components/AuthContext';
import { isConfigured, loadConfig } from './lib/config';
import './index.css';

function SetupNotice({ message }) {
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="max-w-lg rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-100">
        <h1 className="text-xl font-bold text-slate-900">Tripora needs configuration</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <p className="mt-3 text-sm text-slate-600">Run <code className="rounded bg-slate-100 px-1">terraform apply</code> (it publishes <code className="rounded bg-slate-100 px-1">config.json</code> to the website bucket), or for local development copy the values from <code className="rounded bg-slate-100 px-1">terraform output</code> into <code className="rounded bg-slate-100 px-1">frontend/public/config.json</code>.</p>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));

loadConfig()
  .then(() => {
    if (!isConfigured()) throw new Error('config.json is missing an API URL or Cognito ID.');
    root.render(
      <React.StrictMode>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </React.StrictMode>,
    );
  })
  .catch((e) => root.render(<SetupNotice message={e.message} />));

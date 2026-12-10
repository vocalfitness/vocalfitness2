import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import BACKEND_URL from '../lib/backend';
import { SurveyPicker } from '../components/groupClass/SurveyPicker';

export default function GroupSurveyPage() {
  const { token } = useParams();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const url = `${BACKEND_URL}/api/group-survey/${token}`;
  useEffect(() => { axios.get(url).then((r) => setD(r.data)).catch(() => setErr('Questo link non è valido. Scrivici su WhatsApp al +39 351 576 5749.')); }, [url]);
  return (
    <div className="min-h-screen bg-slate-50 px-5 py-10" data-testid="group-survey-page">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-bold uppercase tracking-widest text-blue-600">Speak Right 101</p>
        {!d && !err && <Loader2 className="mt-10 h-8 w-8 animate-spin text-blue-600" />}
        {err && <p className="mt-6 rounded-2xl bg-rose-50 p-5 text-base text-rose-700" data-testid="group-survey-error">{err}</p>}
        {d && (
          <>
            <h1 className="mt-3 text-4xl font-black text-slate-900 sm:text-5xl">Ciao {d.name}, quando puoi esserci?</h1>
            <p className="mt-3 text-lg text-slate-600">Sondaggio orari della <b>{d.class_name}</b>.</p>
            <div className="mt-8 rounded-3xl bg-white p-5 shadow-sm sm:p-8">
              {d.open ? <SurveyPicker slots={d.slots} chosen={d.chosen} onSave={(ids) => axios.post(url, { slot_ids: ids })} />
                : <p className="text-base text-slate-700" data-testid="group-survey-closed">Il sondaggio è chiuso: il calendario è già stato fissato. Lo trovi nella pagina «La mia classe» del portale.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export const FAIL = 'Qualcosa non ha funzionato. Riprova.';
export const SLOW = "Sto ancora preparando l'analisi…";

const transient = (e) => !e.response || e.response.status >= 500;

export const studentMessage = (e) => {
  const status = e?.response?.status;
  const detail = e?.response?.data?.detail;
  if (status === 401) return 'Accedi di nuovo per continuare.';
  if ([400, 403, 404, 409, 429].includes(status) && typeof detail === 'string') return detail;
  return FAIL;
};

export const withRetry = async (fn, onRetry, tries = 3) => {
  for (let i = 0; ; i += 1) {
    try {
      return (await fn()).data;
    } catch (e) {
      if (i >= tries - 1 || !transient(e)) throw e;
      if (onRetry) onRetry();
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
};

import React, { useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import api from '../../utils/api';

/**
 * Opens a vendor document (NIRA ID, government patent, passport).
 *
 * These files are intentionally NOT served statically — they sit behind
 * GET /api/documents/preview, which authenticates the caller and verifies a
 * vendor may only read their own paperwork. A plain <a href> therefore cannot
 * work: it sends no Authorization header, which is why the old links returned
 * "Route not found".
 *
 * We fetch the file as a blob with the session token attached, then hand the
 * browser an object URL. The popup is opened synchronously on click so the user
 * gesture isn't lost to the await (which would trip popup blockers).
 */
const SecureDocumentLink = ({ path, vendorId, label, className = '' }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!path) return null;

  const fileName = String(path).split('/').pop() || 'Document';

  const open = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    const win = window.open('', '_blank', 'noopener,noreferrer');

    try {
      const response = await api.get('/documents/preview', {
        params: { path, ...(vendorId ? { vendorId } : {}) },
        responseType: 'blob',
      });

      const blobUrl = URL.createObjectURL(response.data);
      if (win) {
        win.location.href = blobUrl;
      } else {
        // Popup blocked — fall back to a download.
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      // Give the tab time to load before releasing the object URL.
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      if (win) win.close();
      // With responseType 'blob' an error body arrives as a Blob, so read it.
      let message = 'Could not open this document.';
      const data = err.response?.data;
      if (data instanceof Blob) {
        try {
          const parsed = JSON.parse(await data.text());
          message = parsed.message || message;
        } catch { /* keep the default */ }
      } else if (data?.message) {
        message = data.message;
      }
      if (err.response?.status === 404) message = 'This document file is missing from the server.';
      if (err.response?.status === 403) message = 'You are not allowed to view this document.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={open}
        disabled={loading}
        className={`inline-flex items-center gap-2 font-bold text-primary hover:underline disabled:opacity-60 ${className}`}
      >
        {loading ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
        {loading ? 'Opening…' : `${label || 'View'} ${fileName}`}
      </button>
      {error && <span className="text-xs font-semibold text-rose-600">{error}</span>}
    </span>
  );
};

export default SecureDocumentLink;

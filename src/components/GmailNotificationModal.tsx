import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Mail, X } from 'lucide-react';
import type { EmailNotificationDraft } from '../utils/bookstoreLogic';
import {
  googleSignIn,
  logoutGmail,
  sendGmailNotification,
} from '../services/gmailService';

interface GmailNotificationModalProps {
  draft: EmailNotificationDraft | null;
  gmailConnectedEmail: string | null;
  gmailTokenAvailable: boolean;
  onGmailConnected: (email: string | null) => void;
  onGmailDisconnected: () => void;
  onClose: () => void;
}

export function GmailNotificationModal({
  draft,
  gmailConnectedEmail,
  gmailTokenAvailable,
  onGmailConnected,
  onGmailDisconnected,
  onClose,
}: GmailNotificationModalProps) {
  const [connecting, setConnecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentMessageId, setSentMessageId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSentMessageId(null);
    setErrorMsg(null);
    setConnecting(false);
    setSending(false);
  }, [draft]);

  if (!draft) return null;

  async function handleGoogleConnect() {
    setErrorMsg(null);
    setConnecting(true);
    try {
      const { user } = await googleSignIn();
      onGmailConnected(user.email ?? null);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('popup-closed-by-user') || message.includes('cancelled-popup-request')) {
        setErrorMsg('Se cerró la ventana de Google antes de completar la autorización.');
      } else {
        setErrorMsg(message || 'No se pudo conectar la cuenta de Google para enviar por Gmail.');
      }
    } finally {
      setConnecting(false);
    }
  }

  async function handleDisconnect() {
    setErrorMsg(null);
    try {
      await logoutGmail();
    } finally {
      onGmailDisconnected();
    }
  }

  async function handleConfirmSend() {
    if (!draft) return;
    setErrorMsg(null);
    setSending(true);
    try {
      const result = await sendGmailNotification({
        to: draft.to,
        subject: draft.subject,
        body: draft.body,
      });
      setSentMessageId(result.id || 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'GMAIL_AUTH_REQUIRED' || msg === 'GMAIL_AUTH_EXPIRED') {
        onGmailDisconnected();
        setErrorMsg('La autorización de Gmail venció o es necesaria. Conectá tu cuenta de Google nuevamente.');
      } else {
        setErrorMsg(msg || 'No se pudo enviar el correo por Gmail.');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={draft.title}
    >
      <div className="relative w-full max-w-lg rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ventana de notificación Gmail"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFECE5] hover:text-[#141413]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-3 pr-8">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D4E2D9] bg-[#F2F6F3] text-[#1B4332]">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-[#141413]">
              {draft.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#57534E]">{draft.description}</p>
          </div>
        </div>

        {sentMessageId ? (
          <div className="mt-5 space-y-4 rounded-xl border border-[#D4E2D9] bg-white p-5">
            <div className="flex items-center gap-2 text-[#1B4332]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-semibold">
                Notificación enviada por Gmail
              </p>
            </div>
            <p className="text-xs leading-relaxed text-[#57534E]">
              El mensaje se envió correctamente a <span className="font-mono font-medium text-[#141413]">{draft.to}</span>.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#143326]"
              >
                Aceptar
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="space-y-2 rounded-xl border border-[#E7E5E0] bg-white p-4 text-xs">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-2">
                <span className="font-medium text-[#57534E]">Para:</span>
                <span className="font-mono text-[#141413]">{draft.to}</span>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-b border-[#E7E5E0] pb-2">
                <span className="font-medium text-[#57534E]">Asunto:</span>
                <span className="text-right font-medium text-[#141413]">{draft.subject}</span>
              </div>
              <div>
                <p className="font-medium text-[#57534E]">Vista previa del mensaje:</p>
                <pre className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] p-3 font-sans text-xs leading-relaxed text-[#292524]">
                  {draft.body}
                </pre>
              </div>
            </div>

            {!gmailTokenAvailable ? (
              <div className="space-y-3 rounded-xl border border-[#E7E5E0] bg-white p-4">
                <p className="text-xs leading-relaxed text-[#57534E]">
                  Conectá tu cuenta de Google para autorizar el envío de esta notificación desde Gmail.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleGoogleConnect}
                    disabled={connecting}
                    className="gsi-material-button"
                  >
                    <div className="gsi-material-button-state" />
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          aria-hidden="true"
                          className="block h-full w-full"
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">
                        {connecting ? 'Conectando...' : 'Sign in with Google'}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                  >
                    Omitir por ahora
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-[#D4E2D9] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#57534E]">
                    Cuenta Gmail conectada:{' '}
                    <span className="font-mono font-medium text-[#141413]">
                      {gmailConnectedEmail ?? 'Google'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="text-xs font-medium text-[#57534E] underline hover:text-[#141413]"
                  >
                    Cambiar cuenta
                  </button>
                </div>
                <p className="text-xs font-medium text-[#141413]">
                  ¿Confirmás enviar este correo por Gmail a <span className="font-mono">{draft.to}</span>?
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={sending}
                    className="rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSend}
                    disabled={sending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-60"
                  >
                    {sending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    {sending ? 'Enviando...' : 'Confirmar y enviar a Gmail'}
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

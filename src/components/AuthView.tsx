import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, ShieldCheck, UserCheck } from 'lucide-react';
import type { AuthStatus, AuthUser, UserRole } from '../types/bookstore';
import {
  formatAdminUsernameFromName,
  validateAdminLoginInput,
  validateAdminRegisterInput,
  validateLoginInput,
  validateRegisterInput,
} from '../utils/bookstoreLogic';

interface AuthViewProps {
  authStatus: AuthStatus;
  initialMode?: 'login' | 'register';
  initialRole?: UserRole;
  onAuthSuccess: (token: string, user: AuthUser, options?: { isNewRegistration?: boolean }) => void;
}

export function AuthView({
  authStatus,
  initialMode = 'login',
  initialRole = 'user',
  onAuthSuccess,
}: AuthViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<UserRole>(initialRole);

  const [nombre, setNombre] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isFirstRunAdminPasscodeSetup =
    authMode === 'register' && role === 'admin' && !authStatus.hasDesignatedPasscode;

  const needsPasswordConfirm =
    authMode === 'register' && (role === 'user' || isFirstRunAdminPasscodeSetup);

  function switchAuthMode(next: 'login' | 'register') {
    setAuthMode(next);
    setErrorMsg(null);
  }

  function switchRole(next: UserRole) {
    setRole(next);
    setErrorMsg(null);
  }

  function handleNameChange(value: string) {
    setNombre(value);
    if (authMode === 'register' && role === 'admin' && !usernameEdited) {
      setAdminUsername(formatAdminUsernameFromName(value));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (authMode === 'login') {
      if (role === 'admin') {
        const cleanUsername = adminUsername.trim().toLowerCase();
        const errors = validateAdminLoginInput({ username: cleanUsername, password });
        if (errors.length > 0) {
          setErrorMsg(errors[0]);
          return;
        }

        setSubmitting(true);
        try {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: cleanUsername,
              password,
              expected_role: 'admin',
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setErrorMsg(data.error || 'No se pudo iniciar sesión.');
            return;
          }
          onAuthSuccess(data.token, data.user);
        } catch {
          setErrorMsg('Error de conexión con el servidor.');
        } finally {
          setSubmitting(false);
        }
        return;
      }

      const errors = validateLoginInput({ email, password });
      if (errors.length > 0) {
        setErrorMsg(errors[0]);
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            expected_role: 'user',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'No se pudo iniciar sesión.');
          return;
        }
        onAuthSuccess(data.token, data.user);
      } catch {
        setErrorMsg('Error de conexión con el servidor.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (role === 'admin') {
      const cleanUsername = adminUsername.trim().toLowerCase();
      const errors = validateAdminRegisterInput({
        nombre_completo: nombre,
        username: cleanUsername,
        password,
        confirmPassword: isFirstRunAdminPasscodeSetup ? confirmPassword : undefined,
      });
      if (errors.length > 0) {
        setErrorMsg(errors[0]);
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch('/api/auth/register-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre_completo: nombre.trim(),
            username: cleanUsername,
            password,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'No se pudo registrar la cuenta.');
          return;
        }
        onAuthSuccess(data.token, data.user);
      } catch {
        setErrorMsg('Error de conexión con el servidor.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const errors = validateRegisterInput({
      nombre_completo: nombre,
      email,
      password,
      confirmPassword,
    });
    if (errors.length > 0) {
      setErrorMsg(errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_completo: nombre.trim(),
          email: email.trim().toLowerCase(),
          telefono: telefono.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo completar el registro.');
        return;
      }
      onAuthSuccess(data.token, data.user, { isNewRegistration: true });
    } catch {
      setErrorMsg('Error de conexión con el servidor.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <section className="rounded-xl border border-[#E7E5E0] bg-white p-6 sm:p-8">
        <div
          className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFECE5] p-1"
          role="tablist"
          aria-label="Modo de acceso"
        >
          <button
            type="button"
            role="tab"
            aria-selected={authMode === 'login'}
            onClick={() => switchAuthMode('login')}
            className={`rounded-md py-2 text-sm font-medium ${
              authMode === 'login'
                ? 'bg-white text-[#141413] shadow-xs'
                : 'text-[#57534E] hover:text-[#141413]'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authMode === 'register'}
            onClick={() => switchAuthMode('register')}
            className={`rounded-md py-2 text-sm font-medium ${
              authMode === 'register'
                ? 'bg-white text-[#141413] shadow-xs'
                : 'text-[#57534E] hover:text-[#141413]'
            }`}
          >
            Registrarse
          </button>
        </div>

        <div
          className="mt-4 grid grid-cols-2 gap-3"
          role="group"
          aria-label="Seleccionar rol de cuenta"
        >
          <button
            type="button"
            onClick={() => switchRole('user')}
            aria-pressed={role === 'user'}
            className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${
              role === 'user'
                ? 'border-[#1B4332] bg-[#F2F6F3] text-[#1B4332]'
                : 'border-[#D6D3CD] bg-[#FAF9F6] text-[#57534E] hover:text-[#141413]'
            }`}
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Usuario</span>
          </button>
          <button
            type="button"
            onClick={() => switchRole('admin')}
            aria-pressed={role === 'admin'}
            className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${
              role === 'admin'
                ? 'border-[#1B4332] bg-[#F2F6F3] text-[#1B4332]'
                : 'border-[#D6D3CD] bg-[#FAF9F6] text-[#57534E] hover:text-[#141413]'
            }`}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Administrador</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {authMode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#57534E]">
                {role === 'admin' ? 'Nombre del empleado' : 'Nombre completo'}
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={nombre}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder={role === 'admin' ? 'Ej. Valeria Montalvo' : 'Ej. Lucas Herrera'}
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          )}

          {role === 'admin' ? (
            <div>
              <label htmlFor="auth-admin-username" className="block text-xs font-medium text-[#57534E]">
                Usuario (empleado_admin)
              </label>
              <input
                id="auth-admin-username"
                type="text"
                required
                autoComplete="username"
                value={adminUsername}
                onChange={(e) => {
                  setUsernameEdited(true);
                  setAdminUsername(e.target.value.toLowerCase().replace(/\s+/g, '_'));
                }}
                placeholder="ej. valeria_admin"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 font-mono text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#57534E]">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="lector@ejemplo.edu"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          )}

          {authMode === 'register' && role === 'user' && (
            <div>
              <label htmlFor="auth-phone" className="block text-xs font-medium text-[#57534E]">
                Teléfono (opcional)
              </label>
              <input
                id="auth-phone"
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="+54 11 ..."
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#57534E]">
              {role === 'admin' ? 'Contraseña designada' : 'Contraseña'}
            </label>
            <div className="relative mt-1">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] py-2 pl-3 pr-10 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#141413]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {needsPasswordConfirm && (
            <div>
              <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-[#57534E]">
                Confirmar contraseña
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-sm text-[#141413] focus:border-[#1B4332] focus:outline-none"
              />
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#143326] disabled:opacity-55"
          >
            {submitting
              ? 'Procesando...'
              : authMode === 'login'
                ? 'Iniciar sesión'
                : 'Registrarse'}
          </button>
        </form>
      </section>
    </div>
  );
}

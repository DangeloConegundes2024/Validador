import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RotateCcw,
} from 'lucide-react';
import { UserProfile } from '../types/domain';
import { getInitials, getRoleLabel, getRoleShortLabel } from '../utils/formatters';
import { EvidenceImage } from './EvidenceImage';
import { OriginStudioBadge, OriginStudioMark, ValidadorMark } from './OriginStudioMark';
import { PrivacyNoticeModal } from './PrivacyNoticeModal';
import { PWAInstallButton } from './PWAInstallButton';

export type AuthMode =
  | 'login'
  | 'forgot'
  | 'reset_sent'
  | 'reset'
  | 'recovery_password'
  | 'reset_done';

interface LoginViewProps {
  quickUsers: UserProfile[];
  isSupabaseMode?: boolean;
  initialMode?: AuthMode;
  initialError?: string | null;
  onSignInCredentials: (email: string, password: string) => Promise<void>;
  onRequestPasswordReset: (
    email: string,
  ) => Promise<{ maskedEmail: string; demoCode: string }>;
  onConfirmPasswordReset: (
    email: string,
    code: string,
    newPassword: string,
  ) => Promise<void>;
  onUpdateRecoveryPassword?: (newPassword: string) => Promise<void>;
  onQuickSelect: (userId: string) => Promise<void>;
  onResetDemoData: () => void;
}

export function LoginView({
  quickUsers,
  isSupabaseMode = false,
  initialMode = 'login',
  initialError = null,
  onSignInCredentials,
  onRequestPasswordReset,
  onConfirmPasswordReset,
  onUpdateRecoveryPassword,
  onQuickSelect,
  onResetDemoData,
}: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [maskedEmail, setMaskedEmail] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [showQuickAccess, setShowQuickAccess] = useState(true);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);

  const switchMode = (next: AuthMode) => {
    setError(null);
    setMode(next);
  };

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onSignInCredentials(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await onRequestPasswordReset(email);
      setMaskedEmail(result.maskedEmail);
      setDemoCodeHint(result.demoCode);
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setMode('reset');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível iniciar a recuperação.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryPasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('A confirmação de senha não coincide com a nova senha.');
      return;
    }
    if (!onUpdateRecoveryPassword) return;
    setLoading(true);
    try {
      await onUpdateRecoveryPassword(newPassword);
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMode('reset_done');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível atualizar a senha.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmResetSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('A confirmação de senha não coincide com a nova senha.');
      return;
    }
    setLoading(true);
    try {
      await onConfirmPasswordReset(email, resetCode, newPassword);
      setPassword('');
      setMode('reset_done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickClick = async (userId: string) => {
    setError(null);
    setLoading(true);
    try {
      await onQuickSelect(userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível trocar de perfil.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Studio Brand Panel */}
      <aside className="origin-grid-bg relative flex flex-col justify-between bg-[#172B45] px-5 py-6 text-white sm:px-8 sm:py-8 lg:col-span-5 lg:px-12 lg:py-11">
        <div className="pointer-events-none absolute top-0 right-0 left-0 flex h-1">
          <div className="flex-1 bg-[#C62828]" />
          <div className="w-24 bg-[#D4AF37]" />
        </div>
        <div className="space-y-6 lg:space-y-10">
          {/* Origin Studio + Product Brand */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <ValidadorMark variant="light" className="h-8 w-8 shrink-0" />
              <span className="truncate text-[18px] font-bold tracking-tight text-white">
                Validador
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <OriginStudioMark variant="light" className="h-4 w-4 shrink-0" />
              <span className="text-[11px] font-bold tracking-[0.06em] text-white">
                ORIGIN
              </span>
              <span className="text-[11px] font-semibold tracking-[0.08em] text-[#00C2A8]">
                STUDIO
              </span>
            </div>
          </div>

          <div className="space-y-3 lg:space-y-4">
            <div className="h-0.5 w-12 rounded-full bg-[#C62828]" aria-hidden="true" />
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-balance sm:text-3xl lg:text-[34px]">
              Validação de Reparos
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-slate-200 lg:text-[15px]">
              Controle de reparos em telecomunicações para Home Connect, garantindo um atendimento padronizado e de excelência para a satisfação de cada cliente.
            </p>
          </div>
        </div>

        {/* Desktop Visual Preview */}
        <div className="mt-10 hidden space-y-6 lg:block">
          <div className="overflow-hidden rounded-xl border border-[#345578] bg-[#12233A]">
            <div className="relative aspect-[16/9]">
              <EvidenceImage
                src="/src/assets/images/modem_installed_unbranded_1798545979152.jpg"
                alt="Exemplo de modem GPON instalado com acabamento interno limpo"
                fallbackLabel="Evidência de campo"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172B45]/95 via-[#172B45]/30 to-transparent" />
              <div className="absolute right-4 bottom-3.5 left-4">
                <p className="font-mono text-xs font-medium text-[#D4AF37] tabular-nums">
                  SA 84521094 · 5 evidências verificadas
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  Modem, velocidade, acabamento e potências ópticas
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[#345578]/70 pt-5">
            <OriginStudioBadge theme="dark" showTagline />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPrivacyOpen(true)}
                className="text-xs font-medium text-slate-300 underline-offset-2 hover:text-white hover:underline whitespace-nowrap"
              >
                Privacidade e LGPD
              </button>
              {!isSupabaseMode && (
                <span className="text-xs text-slate-300">Fase 1 · Local</span>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Area */}
      <main className="flex flex-col justify-center px-4 py-8 sm:px-8 sm:py-12 lg:col-span-7 lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-[460px] space-y-7">
          {/* Card Container */}
          <div className="overflow-hidden rounded-xl border border-slate-200 border-t-[3px] border-t-[#C62828] bg-white p-5 shadow-xs sm:p-8">
            {mode === 'login' && (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                    Entrar na plataforma
                  </h2>
                  <p className="text-sm text-slate-600">
                    Acesse com seu e-mail corporativo e senha cadastrados.
                  </p>
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      E-mail
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="seu.nome@fieldops.com.br"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3.5 pl-10 text-base text-[#0F172A] placeholder:text-slate-400 transition-colors focus:border-[#2563EB] sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="login-password"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Senha
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8] whitespace-nowrap"
                      >
                        Esqueci a senha
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Digite sua senha"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-11 pl-10 text-base text-[#0F172A] placeholder:text-slate-400 transition-colors focus:border-[#2563EB] sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                        className="absolute top-1/2 right-2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {loading ? 'Validando acesso...' : 'Entrar'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}

            {mode === 'forgot' && (
              <div className="space-y-6">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar ao login
                </button>

                <div className="space-y-1">
                  <h2 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                    Recuperar senha
                  </h2>
                  <p className="text-sm text-slate-600">
                    Informe o e-mail cadastrado para receber o código de verificação e definir uma nova senha.
                  </p>
                </div>

                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="forgot-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      E-mail cadastrado
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="forgot-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="seu.nome@empresa.com.br"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3.5 pl-10 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] sm:text-sm"
                      />
                    </div>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {loading ? 'Enviando código...' : 'Enviar código de recuperação'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}

            {mode === 'reset_sent' && (
              <div className="space-y-5">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Alterar e-mail
                </button>

                <div className="space-y-2">
                  <CheckCircle2 className="h-9 w-9 text-emerald-700" strokeWidth={1.9} />
                  <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Verifique seu e-mail
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Enviamos um link de redefinição para{' '}
                    <strong className="font-semibold text-[#0F172A]">{maskedEmail}</strong>.
                    Abra o e-mail e clique em{' '}
                    <strong className="font-semibold text-[#0F172A]">Redefinir senha</strong>{' '}
                    para escolher uma nova senha.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    Não encontrou? Confira a pasta de spam ou lixo eletrônico.
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    Voltar ao login
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="inline-flex h-9 w-full items-center justify-center text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
                  >
                    Recebi um código numérico
                  </button>
                </div>
              </div>
            )}

            {mode === 'recovery_password' && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Definir nova senha
                  </h2>
                  <p className="text-sm text-slate-600">
                    Link validado com sucesso. Escolha uma nova senha para acessar a plataforma.
                  </p>
                </div>

                <form onSubmit={handleRecoveryPasswordSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="rec-new-password"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Nova senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="rec-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mín. 8 caracteres (Aa + número)"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-11 pl-10 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ocultar senha' : 'Ver senha'}
                        className="absolute top-1/2 right-2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="rec-confirm-password"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Confirmar nova senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="rec-confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repita a nova senha"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3.5 pl-10 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
                      />
                    </div>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {loading ? 'Salvando senha...' : 'Salvar nova senha'}
                  </button>
                </form>
              </div>
            )}

            {mode === 'reset' && (
              <div className="space-y-6">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-[#0F172A]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Alterar e-mail
                </button>

                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Definir nova senha
                  </h2>
                  <p className="text-sm text-slate-600">
                    Código enviado para{' '}
                    <strong className="font-semibold text-[#0F172A]">{maskedEmail}</strong>.
                  </p>
                  {demoCodeHint ? (
                    <p className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-950">
                      Modo demonstração local: use o código{' '}
                      <strong className="font-mono font-semibold tabular-nums">
                        {demoCodeHint}
                      </strong>
                      .
                    </p>
                  ) : (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Verifique sua caixa de entrada (ou spam) e digite o código recebido por e-mail.
                    </p>
                  )}
                </div>

                <form onSubmit={handleConfirmResetSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="reset-code"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Código de verificação
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reset-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="Digite o código recebido"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3.5 pl-10 font-mono text-base tracking-widest text-[#0F172A] tabular-nums placeholder:font-sans placeholder:text-sm placeholder:tracking-normal focus:border-[#2563EB]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="new-password"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Nova senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mín. 8 caracteres (Aa + número)"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-11 pl-10 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ocultar senha' : 'Ver senha'}
                        className="absolute top-1/2 right-2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="confirm-password"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Confirmar nova senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repita a nova senha"
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3.5 pl-10 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
                      />
                    </div>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {loading ? 'Salvando senha...' : 'Redefinir senha'}
                  </button>
                </form>
              </div>
            )}

            {mode === 'reset_done' && (
              <div className="space-y-5 py-2 text-center">
                <CheckCircle2
                  className="mx-auto h-10 w-10 text-emerald-700"
                  strokeWidth={1.9}
                />
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    Senha atualizada
                  </h2>
                  <p className="text-sm text-slate-600">
                    Sua nova senha foi salva. Agora você já pode entrar com{' '}
                    {email ? (
                      <strong className="font-semibold text-[#0F172A] break-all">
                        {email}
                      </strong>
                    ) : (
                      'seu e-mail cadastrado'
                    )}
                    .
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  Ir para o login
                </button>
              </div>
            )}
          </div>

          <PWAInstallButton variant="light" />

          {/* Quick Demo Access Drawer */}
          {!isSupabaseMode && quickUsers.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <button
                type="button"
                onClick={() => setShowQuickAccess((prev) => !prev)}
                className="flex flex-1 items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800"
              >
                <span>
                  Acesso rápido de teste{' '}
                  <span className="font-normal text-slate-500">
                    (senha padrão: <span className="font-mono">123456</span>)
                  </span>
                </span>
                {showQuickAccess ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
            </div>

            {showQuickAccess && (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {quickUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(user.email);
                        setPassword('123456');
                        switchMode('login');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-700">
                        {getInitials(user.full_name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#0F172A]">
                          {user.full_name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {getRoleLabel(user.role)} ·{' '}
                          {user.team_name || getRoleShortLabel(user.role)}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleQuickClick(user.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-blue-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      Entrar
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between gap-2 bg-slate-50/70 px-4 py-2.5">
                  <span className="text-[11px] text-slate-500">
                    Toque no nome para preencher e-mail e senha.
                  </span>
                  <button
                    type="button"
                    onClick={onResetDemoData}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#0F172A] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restaurar
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Mobile Origin Studio Attribution & LGPD */}
          <div className="flex flex-col items-center gap-2 pt-1 lg:hidden">
            <OriginStudioBadge theme="light" />
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="text-xs font-medium text-[#64748B] underline-offset-2 hover:text-[#0F172A] hover:underline"
            >
              Privacidade e LGPD
            </button>
          </div>
        </div>
      </main>
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}

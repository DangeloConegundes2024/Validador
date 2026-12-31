import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppRoute, AppShell } from './components/AppShell';
import { AuthMode, LoginView } from './components/LoginView';
import { MasksCatalogView } from './components/MasksCatalogView';
import { SaConsultationView } from './components/SaConsultationView';
import { TechnicianFormView } from './components/TechnicianFormView';
import { Toast, ToastMessage } from './components/Toast';
import { UsersManagementView } from './components/UsersManagementView';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  authService,
  isUsingSupabase,
  masksService,
  resetMockData,
  serviceOrdersService,
  usersService,
} from './services/repositories';
import {
  ClosingMask,
  CreateMaskInput,
  CreateServiceOrderInput,
  CreateUserInput,
  ServiceOrder,
  UpdateMaskInput,
  UpdateUserInput,
  UserProfile,
  getEffectivePermissions,
} from './types/domain';

function defaultRouteForRole(role: UserProfile['role']): AppRoute {
  return role === 'technician' ? 'submit' : 'consultation';
}

function isRouteAllowed(user: UserProfile, route: AppRoute): boolean {
  const perms = getEffectivePermissions(user);
  if (route === 'consultation' || route === 'masks') return true;
  if (route === 'submit') return perms.can_submit_atv;
  if (route === 'users') return user.role !== 'technician';
  return false;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [quickUsers, setQuickUsers] = useState<UserProfile[]>([]);
  const [activeRoute, setActiveRoute] = useState<AppRoute>('consultation');
  const [consultationSaSeed, setConsultationSaSeed] = useState('');

  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [masks, setMasks] = useState<ClosingMask[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [supervisors, setSupervisors] = useState<UserProfile[]>([]);
  const [orderCountsByUser, setOrderCountsByUser] = useState<Record<string, number>>({});
  const [orderCountsByMask, setOrderCountsByMask] = useState<Record<string, number>>({});

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<AuthMode>('login');
  const [authInitialError, setAuthInitialError] = useState<string | null>(null);

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const refreshQuickUsers = useCallback(async () => {
    const list = await authService.listQuickLoginUsers();
    setQuickUsers(list);
  }, []);

  const loadWorkspaceData = useCallback(async (user: UserProfile) => {
    const [ordersList, masksList, supervisorsList] = await Promise.all([
      serviceOrdersService.listOrders(user),
      masksService.listMasks(),
      usersService.listSupervisors(user),
    ]);

    setOrders(ordersList);
    setMasks(masksList);
    setSupervisors(supervisorsList);

    const maskCountEntries = await Promise.all(
      masksList.map(async (mask) => [mask.id, await masksService.countOrdersByMask(mask.id)] as const),
    );
    setOrderCountsByMask(Object.fromEntries(maskCountEntries));

    if (user.role !== 'technician') {
      const usersList = await usersService.listUsers(user);
      setUsers(usersList);
      const userCountEntries = await Promise.all(
        usersList.map(async (u) => [u.id, await usersService.countOrdersByUser(user, u.id)] as const),
      );
      setOrderCountsByUser(Object.fromEntries(userCountEntries));
    } else {
      setUsers([]);
      setOrderCountsByUser({});
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const urlError = authService.consumeRecoveryUrlError();
    if (urlError) {
      setAuthInitialMode('forgot');
      setAuthInitialError(urlError);
    }

    const unsubscribeRecovery = authService.onPasswordRecovery(() => {
      if (!mounted) return;
      setCurrentUser(null);
      setAuthInitialMode('recovery_password');
      setAuthInitialError(null);
      setBooting(false);
    });

    (async () => {
      try {
        const [sessionUser, availableUsers] = await Promise.all([
          authService.getCurrentUser(),
          authService.listQuickLoginUsers(),
        ]);
        if (!mounted) return;
        setQuickUsers(availableUsers);
        if (sessionUser) {
          setCurrentUser(sessionUser);
          setActiveRoute(defaultRouteForRole(sessionUser.role));
          await loadWorkspaceData(sessionUser);
        }
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
      unsubscribeRecovery();
    };
  }, [loadWorkspaceData]);

  const activeMasks = useMemo(
    () => masks.filter((mask) => mask.is_active).sort((a, b) => a.sort_order - b.sort_order),
    [masks],
  );

  const handleSignInCredentials = async (email: string, password: string) => {
    const user = await authService.signInWithCredentials(email, password);
    setCurrentUser(user);
    setConsultationSaSeed('');
    setActiveRoute(defaultRouteForRole(user.role));
    await refreshQuickUsers();
    await loadWorkspaceData(user);
    notify('success', `Bem-vindo(a), ${user.full_name}.`);
  };

  const handleRequestPasswordReset = async (email: string) => {
    return authService.requestPasswordReset(email);
  };

  const handleConfirmPasswordReset = async (
    email: string,
    code: string,
    newPassword: string,
  ) => {
    await authService.confirmPasswordReset(email, code, newPassword);
    notify('success', 'Senha redefinida com sucesso.');
  };

  const handleUpdateRecoveryPassword = async (newPassword: string) => {
    await authService.updatePasswordFromRecovery(newPassword);
    setAuthInitialMode('login');
    setAuthInitialError(null);
    notify('success', 'Senha atualizada com sucesso. Faça login com a nova senha.');
  };

  const handleSwitchProfile = async (userId: string) => {
    try {
      const user = await authService.switchProfile(userId);
      setCurrentUser(user);
      setConsultationSaSeed('');
      setActiveRoute(defaultRouteForRole(user.role));
      await loadWorkspaceData(user);
      notify('success', `Perfil alterado para ${user.full_name}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao trocar perfil.');
    }
  };

  const handleSignOut = async () => {
    await authService.signOut();
    setCurrentUser(null);
    setOrders([]);
    setUsers([]);
    setConsultationSaSeed('');
  };

  const handleExecuteReset = async () => {
    setConfirmResetOpen(false);
    if (isUsingSupabase) return;
    resetMockData();
    const list = await authService.listQuickLoginUsers();
    setQuickUsers(list);
    if (currentUser) {
      const stillExists = list.find((u) => u.id === currentUser.id);
      if (stillExists) {
        setCurrentUser(stillExists);
        setConsultationSaSeed('');
        await loadWorkspaceData(stillExists);
      } else {
        await authService.signOut();
        setCurrentUser(null);
      }
    }
    notify('success', 'Base de demonstração restaurada para os dados iniciais.');
  };

  const handleNavigate = (route: AppRoute) => {
    if (!currentUser) return;
    if (!isRouteAllowed(currentUser, route)) {
      notify('error', 'Seu perfil não tem permissão para acessar esta área.');
      return;
    }
    if (route !== 'consultation') {
      setConsultationSaSeed('');
    }
    setActiveRoute(route);
  };

  const handleCreateOrder = async (input: CreateServiceOrderInput): Promise<ServiceOrder> => {
    if (!currentUser) throw new Error('Sessão expirada.');
    const created = await serviceOrdersService.createOrder(currentUser, input);
    await loadWorkspaceData(currentUser);
    notify('success', `ATV da SA ${created.sa_number} registrada com sucesso.`);
    return created;
  };

  const handleValidateOrder = async (
    orderId: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string,
  ) => {
    if (!currentUser) return;
    const updated = await serviceOrdersService.validateOrder(currentUser, {
      order_id: orderId,
      status,
      rejection_reason: rejectionReason,
    });
    await loadWorkspaceData(currentUser);
    notify(
      'success',
      status === 'approved'
        ? `SA ${updated.sa_number} aprovada com sucesso.`
        : `SA ${updated.sa_number} reprovada e motivo registrado.`,
    );
  };

  const handleCreateUser = async (input: CreateUserInput) => {
    if (!currentUser) return;
    const created = await usersService.createUser(currentUser, input);
    await refreshQuickUsers();
    await loadWorkspaceData(currentUser);
    notify('success', `${created.full_name} cadastrado(a) com sucesso.`);
  };

  const handleUpdateUser = async (userId: string, input: UpdateUserInput) => {
    if (!currentUser) return;
    const updated = await usersService.updateUser(currentUser, userId, input);
    const nextCurrentUser = userId === currentUser.id ? updated : currentUser;
    if (userId === currentUser.id) {
      setCurrentUser(updated);
    }
    await refreshQuickUsers();
    await loadWorkspaceData(nextCurrentUser);
    notify('success', `Cadastro de ${updated.full_name} atualizado.`);
  };

  const handleCreateMask = async (input: CreateMaskInput) => {
    if (!currentUser) return;
    const created = await masksService.createMask(currentUser, input);
    await loadWorkspaceData(currentUser);
    notify('success', `Máscara ${created.code} adicionada ao catálogo.`);
  };

  const handleUpdateMask = async (maskId: string, input: UpdateMaskInput) => {
    if (!currentUser) return;
    const updated = await masksService.updateMask(currentUser, maskId, input);
    await loadWorkspaceData(currentUser);
    notify('success', `Máscara ${updated.code} atualizada.`);
  };

  const handleReorderMask = async (maskId: string, direction: 'up' | 'down') => {
    if (!currentUser) return;
    await masksService.reorderMask(currentUser, maskId, direction);
    await loadWorkspaceData(currentUser);
  };

  const handleOpenSaCard = (saNumber: string) => {
    setConsultationSaSeed(saNumber);
    setActiveRoute('consultation');
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm font-medium text-slate-600">
        Carregando plataforma...
      </div>
    );
  }

  const resetModal = !isUsingSupabase && confirmResetOpen && (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl animate-enter">
        <h2 className="text-base font-bold text-slate-900">
          Restaurar dados iniciais?
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Todas as ATVs, usuários e alterações de catálogo salvas localmente neste navegador serão substituídas pelos dados originais de demonstração.
        </p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(false)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleExecuteReset}
            className="h-10 rounded-lg bg-[#C62828] px-4 text-sm font-semibold text-white hover:bg-[#E53935]"
          >
            Restaurar dados
          </button>
        </div>
      </div>
    </div>
  );

  if (!currentUser) {
    return (
      <>
        <LoginView
          key={`${authInitialMode}-${authInitialError ?? ''}`}
          quickUsers={quickUsers}
          isSupabaseMode={isUsingSupabase}
          initialMode={authInitialMode}
          initialError={authInitialError}
          onSignInCredentials={handleSignInCredentials}
          onRequestPasswordReset={handleRequestPasswordReset}
          onConfirmPasswordReset={handleConfirmPasswordReset}
          onUpdateRecoveryPassword={handleUpdateRecoveryPassword}
          onQuickSelect={handleSwitchProfile}
          onResetDemoData={() => setConfirmResetOpen(true)}
        />
        {resetModal}
        <OfflineIndicator />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const currentPerms = getEffectivePermissions(currentUser);

  const pageMeta: Record<AppRoute, { title: string; description: string }> = {
    consultation: {
      title:
        currentUser.role === 'technician'
          ? 'Meu Histórico de ATVs'
          : 'Validação de Reparos por SA',
      description:
        currentUser.role === 'admin_lord' || currentPerms.can_view_all_orders
          ? currentPerms.can_validate_all_orders
            ? 'Visão global de todas as equipes. Consulte e valide ATVs pendentes conforme a hierarquia.'
            : 'Visão global de consulta habilitada. Você aprova apenas ATVs pendentes da sua equipe conforme a hierarquia.'
          : currentUser.role === 'technician'
            ? 'Consulte o status de validação das ATVs enviadas por você.'
            : `Equipe restrita (${currentUser.team_name || currentUser.full_name}). Consulte e valide apenas ATVs pendentes dos seus técnicos.`,
    },
    submit: {
      title: 'Encerramento de ATV',
      description:
        'Preencha os 15 campos obrigatórios (incluindo nome e sobrenome separados) e anexe as 5 evidências fotográficas.',
    },
    users: {
      title:
        currentUser.role === 'admin_lord' || currentPerms.can_manage_all_users
          ? 'Gestão de Usuários e Permissões'
          : 'Gestão da Minha Equipe',
      description:
        currentUser.role === 'admin_lord'
          ? 'Acesso total: cadastre coordenadores, supervisores ou técnicos e libere funções conforme necessário.'
          : currentPerms.can_manage_all_users
            ? 'Você possui permissão para gerenciar usuários de todas as equipes.'
            : `Cadastre, edite ou inative técnicos vinculados a ${currentUser.full_name}.`,
    },
    masks: {
      title: 'Catálogo de Máscaras de Encerramento',
      description: currentPerms.can_manage_masks
        ? 'Gerencie códigos, rótulos, ordem e ativação sem alterar cards históricos.'
        : 'Consulta das máscaras ativas utilizadas no encerramento padrão de reparos.',
    },
  };

  const currentMeta = pageMeta[activeRoute];

  return (
    <>
      <AppShell
        currentUser={currentUser}
        quickUsers={quickUsers}
        isSupabaseMode={isUsingSupabase}
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        onSwitchProfile={handleSwitchProfile}
        onSignOut={handleSignOut}
        onResetDemoData={() => setConfirmResetOpen(true)}
        pageTitle={currentMeta.title}
        pageDescription={currentMeta.description}
      >
        {activeRoute === 'consultation' && (
          <SaConsultationView
            key={`${currentUser.id}-${consultationSaSeed}`}
            currentUser={currentUser}
            orders={orders}
            users={users}
            initialSearchSa={consultationSaSeed}
            onValidate={handleValidateOrder}
            onNavigateToSubmit={
              currentPerms.can_submit_atv
                ? () => handleNavigate('submit')
                : undefined
            }
          />
        )}

        {activeRoute === 'submit' && (
          <TechnicianFormView
            key={currentUser.id}
            currentUser={currentUser}
            activeMasks={activeMasks}
            isSupabaseMode={isUsingSupabase}
            onSubmitOrder={handleCreateOrder}
            onOpenSaCard={handleOpenSaCard}
          />
        )}

        {activeRoute === 'users' && (
          <UsersManagementView
            currentUser={currentUser}
            users={users}
            supervisors={supervisors}
            orderCountsByUser={orderCountsByUser}
            isSupabaseMode={isUsingSupabase}
            onCreateUser={handleCreateUser}
            onUpdateUser={handleUpdateUser}
          />
        )}

        {activeRoute === 'masks' && (
          <MasksCatalogView
            currentUser={currentUser}
            masks={masks}
            orderCountsByMask={orderCountsByMask}
            onCreateMask={handleCreateMask}
            onUpdateMask={handleUpdateMask}
            onReorderMask={handleReorderMask}
          />
        )}
      </AppShell>

      {resetModal}
      <OfflineIndicator />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { LogIn, LogOut, Menu, Moon, ShoppingBag, Store, Sun, X } from 'lucide-react';
import type {
  AdminView,
  AppMode,
  AuthStatus,
  AuthUser,
  Autor,
  CartItem,
  Categoria,
  Cliente,
  ClientView,
  ConsultaIA,
  Libro,
  MovimientoStock,
  PedidoCliente,
  TableRowCounts,
  Venta,
} from './types/bookstore';
import {
  AUTH_TOKEN_STORAGE_KEY,
  buildPurchaseNotificationEmail,
  buildRegistrationNotificationEmail,
  calculateCartTotals,
  CART_STORAGE_KEY,
  getNextTheme,
  parseAppDeepLink,
  rehydrateCartEntries,
  resolveInitialTheme,
  serializeCartEntries,
  THEME_STORAGE_KEY,
  type EmailNotificationDraft,
  type ThemeMode,
} from './utils/bookstoreLogic';
import { initGmailAuth } from './services/gmailService';
import { AuthView } from './components/AuthView';
import { StockControlView } from './components/StockControlView';
import { SalesHistoryView } from './components/SalesHistoryView';
import { AdminAnalyticsAiView } from './components/AdminAnalyticsAiView';
import { AiRecommenderView } from './components/AiRecommenderView';
import { CustomerStorefrontView } from './components/CustomerStorefrontView';
import { CustomerRequestView } from './components/CustomerRequestView';
import { CustomerOrdersView } from './components/CustomerOrdersView';
import { CartDrawer } from './components/CartDrawer';
import { GmailNotificationModal } from './components/GmailNotificationModal';

const ADMIN_NAV_ITEMS: Array<{ id: AdminView; label: string }> = [
  { id: 'stock', label: 'Control de Stock' },
  { id: 'sales', label: 'Historial de Ventas' },
  { id: 'ai', label: 'Consultas IA' },
];

const CLIENT_NAV_ITEMS: Array<{ id: ClientView; label: string }> = [
  { id: 'catalog', label: 'Catálogo' },
  { id: 'request', label: 'Pedir artículo' },
  { id: 'ai', label: 'Asistente IA' },
  { id: 'my-orders', label: 'Mis pedidos' },
];

export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    hasAdmin: false,
    hasDesignatedPasscode: false,
    requiresEnvOverrideNotice: false,
    user: null,
  });
  const [publicCatalogPreview, setPublicCatalogPreview] = useState(true);

  const [mode, setMode] = useState<AppMode>('client');
  const [adminView, setAdminView] = useState<AdminView>('stock');
  const [clientView, setClientView] = useState<ClientView>('catalog');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      const prefersDark =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      return resolveInitialTheme(stored, prefersDark);
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // Ignore storage restrictions
      }
    }
  }, [theme]);

  const [books, setBooks] = useState<Libro[]>([]);
  const [authors, setAuthors] = useState<Autor[]>([]);
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [clients, setClients] = useState<Cliente[]>([]);
  const [, setCounts] = useState<TableRowCounts | null>(null);
  const [sales, setSales] = useState<Venta[]>([]);
  const [movements, setMovements] = useState<MovimientoStock[]>([]);
  const [orders, setOrders] = useState<PedidoCliente[]>([]);
  const [aiHistory, setAiHistory] = useState<ConsultaIA[]>([]);
  const [aiStats, setAiStats] = useState({
    totalConsultas: 0,
    latenciaPromedioMs: 0,
    totalRecomendaciones: 0,
    aceptadas: 0,
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [prefilledRequestBook, setPrefilledRequestBook] = useState<Libro | null>(null);
  const [lastCustomerEmail, setLastCustomerEmail] = useState('');

  const [gmailConnectedEmail, setGmailConnectedEmail] = useState<string | null>(null);
  const [gmailTokenAvailable, setGmailTokenAvailable] = useState(false);
  const [pendingGmailDraft, setPendingGmailDraft] = useState<EmailNotificationDraft | null>(null);

  const [initialDeepLink] = useState(() =>
    typeof window !== 'undefined'
      ? parseAppDeepLink(window.location.search)
      : { articulo: null, ordenId: null }
  );
  const [deepLinkedSku, setDeepLinkedSku] = useState<string | null>(initialDeepLink.articulo);
  const [deepLinkedOrderId, setDeepLinkedOrderId] = useState<number | null>(
    initialDeepLink.ordenId
  );

  const refreshData = useCallback(
    async (tokenOverride?: string | null, userOverride?: AuthUser | null) => {
      const activeToken = tokenOverride !== undefined ? tokenOverride : authToken;
      const activeUser = userOverride !== undefined ? userOverride : authUser;
      const headers: Record<string, string> = activeToken
        ? { Authorization: `Bearer ${activeToken}` }
        : {};

      try {
        const statusRes = await fetch('/api/auth/status', { headers });
        if (!statusRes.ok) {
          throw new Error('Error al verificar la sesión de la librería.');
        }
        const statusJson = (await statusRes.json()) as AuthStatus;
        setAuthStatus(statusJson);

        const resolvedUser =
          userOverride !== undefined ? userOverride : (statusJson.user ?? null);

        if (activeToken && !resolvedUser) {
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
            } catch {
              // Ignore storage restrictions
            }
          }
          setAuthToken(null);
          setAuthUser(null);
        } else if (resolvedUser && resolvedUser.id !== authUser?.id) {
          setAuthUser(resolvedUser);
          setLastCustomerEmail(resolvedUser.email);
          if (resolvedUser.rol === 'admin') {
            setMode('admin');
            setAdminView(deepLinkedOrderId ? 'sales' : 'stock');
          } else {
            setMode('client');
            if (deepLinkedOrderId) setClientView('my-orders');
          }
        }

        const isAdminSession = resolvedUser?.rol === 'admin';
        const booksUrl = isAdminSession ? '/api/books?includeInactive=1' : '/api/books';
        const [booksRes, metaRes] = await Promise.all([
          fetch(booksUrl, isAdminSession ? { headers } : undefined),
          fetch('/api/meta', { headers }),
        ]);

        if (!booksRes.ok || !metaRes.ok) {
          throw new Error('Error al cargar los datos de la librería.');
        }

        const [booksJson, metaJson] = await Promise.all([
          booksRes.json(),
          metaRes.json(),
        ]);

        setBooks(booksJson.books ?? []);
        setAuthors(metaJson.autores ?? []);
        setCategories(metaJson.categorias ?? []);
        setClients(metaJson.clientes ?? []);
        setCounts(metaJson.counts ?? null);

        if (activeToken && resolvedUser) {
          if (resolvedUser.rol === 'admin') {
            const [salesRes, movRes, ordersRes, aiRes] = await Promise.all([
              fetch('/api/sales', { headers }),
              fetch('/api/stock/movements', { headers }),
              fetch('/api/orders', { headers }),
              fetch('/api/ai/history', { headers }),
            ]);
            if (salesRes.ok) {
              const sJson = await salesRes.json();
              setSales(sJson.sales ?? []);
            }
            if (movRes.ok) {
              const mJson = await movRes.json();
              setMovements(mJson.movements ?? []);
            }
            if (ordersRes.ok) {
              const oJson = await ordersRes.json();
              setOrders(oJson.orders ?? []);
            }
            if (aiRes.ok) {
              const aJson = await aiRes.json();
              setAiHistory(aJson.history ?? []);
              if (aJson.stats) setAiStats(aJson.stats);
            }
          } else {
            const [salesRes, ordersRes, aiRes] = await Promise.all([
              fetch('/api/sales', { headers }),
              fetch('/api/orders', { headers }),
              fetch('/api/ai/history', { headers }),
            ]);
            if (salesRes.ok) {
              const sJson = await salesRes.json();
              setSales(sJson.sales ?? []);
            }
            if (ordersRes.ok) {
              const oJson = await ordersRes.json();
              setOrders(oJson.orders ?? []);
            }
            if (aiRes.ok) {
              const aJson = await aiRes.json();
              setAiHistory(aJson.history ?? []);
              if (aJson.stats) setAiStats(aJson.stats);
            }
            setMovements([]);
          }
        } else {
          setSales([]);
          setMovements([]);
          setOrders([]);
          setAiHistory([]);
        }

        setLoadError(null);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Error de carga inicial.');
      } finally {
        setLoading(false);
      }
    },
    [authToken, authUser, deepLinkedOrderId]
  );

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Rehydrate cart once catalog loads, and keep localStorage synced on changes
  useEffect(() => {
    if (cartHydrated || books.length === 0) return;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(CART_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setCartItems(rehydrateCartEntries(parsed, books));
        }
      } catch {
        // Ignore corrupted stored cart
      }
    }
    setCartHydrated(true);
  }, [books, cartHydrated]);

  useEffect(() => {
    if (!cartHydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(serializeCartEntries(cartItems))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems, cartHydrated]);

  useEffect(() => {
    const unsubscribe = initGmailAuth(
      (gUser, token) => {
        setGmailConnectedEmail(gUser.email ?? null);
        setGmailTokenAvailable(Boolean(token));
      },
      () => {
        setGmailConnectedEmail(null);
        setGmailTokenAvailable(false);
      }
    );
    return () => unsubscribe();
  }, []);

  function handleAuthSuccess(
    token: string,
    user: AuthUser,
    options?: { isNewRegistration?: boolean }
  ) {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      } catch {
        // Ignore storage restrictions
      }
    }
    setAuthToken(token);
    setAuthUser(user);
    setPublicCatalogPreview(false);
    setMobileMenuOpen(false);
    setLastCustomerEmail(user.email);
    if (user.rol === 'admin') {
      setMode('admin');
      setAdminView(deepLinkedOrderId ? 'sales' : 'stock');
    } else {
      setMode('client');
      setClientView(deepLinkedOrderId ? 'my-orders' : 'catalog');
      if (options?.isNewRegistration && user.email) {
        setPendingGmailDraft(buildRegistrationNotificationEmail(user));
      }
    }
    refreshData(token, user);
  }

  async function handleLogout() {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore network errors during logout
      }
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(CART_STORAGE_KEY);
      } catch {
        // Ignore storage restrictions
      }
    }
    setAuthToken(null);
    setAuthUser(null);
    setPublicCatalogPreview(false);
    setMobileMenuOpen(false);
    setCartOpen(false);
    setCartItems([]);
    setSales([]);
    setMovements([]);
    setOrders([]);
    setAiHistory([]);
    setClients([]);
    setLastCustomerEmail('');
    setPendingGmailDraft(null);
    setMode('client');
    setClientView('catalog');
    refreshData(null, null);
  }

  function handleAddToCart(libro: Libro, consultaIaId?: number) {
    setCartItems((prev) => {
      const existing = prev.find((item) => item.libro.id === libro.id);
      if (existing) {
        const nextQty = Math.min(libro.stock, existing.cantidad + 1);
        return prev.map((item) =>
          item.libro.id === libro.id
            ? { ...item, cantidad: nextQty, consultaIaId: consultaIaId ?? item.consultaIaId }
            : item
        );
      }
      return [...prev, { libro, cantidad: 1, consultaIaId }];
    });
    setCartOpen(true);
  }

  function handleUpdateQty(libroId: number, delta: number) {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.libro.id !== libroId) return item;
          const nextQty = item.cantidad + delta;
          if (nextQty <= 0) return null;
          return { ...item, cantidad: Math.min(item.libro.stock, nextQty) };
        })
        .filter((x): x is CartItem => x !== null)
    );
  }

  function handleRemoveItem(libroId: number) {
    setCartItems((prev) => prev.filter((item) => item.libro.id !== libroId));
  }

  function handleCheckoutSuccess(sale: Venta) {
    setCartItems([]);
    if (sale?.cliente_email) {
      setLastCustomerEmail(sale.cliente_email);
      setPendingGmailDraft(buildPurchaseNotificationEmail(sale));
    }
    refreshData();
  }

  function handleOpenPurchaseEmail(sale: Venta) {
    if (sale?.cliente_email) {
      setPendingGmailDraft(buildPurchaseNotificationEmail(sale));
    }
  }

  function handleSwitchAdminPreviewMode(nextMode: AppMode) {
    if (authUser?.rol !== 'admin') return;
    setMode(nextMode);
    setMobileMenuOpen(false);
    if (nextMode === 'client') {
      setClientView('catalog');
    } else {
      setAdminView('stock');
    }
  }

  function handleRequestOutOfStockBook(libro: Libro) {
    if (!authUser) {
      setPublicCatalogPreview(false);
      return;
    }
    setPrefilledRequestBook(libro);
    setClientView('request');
  }

  const cartTotals = calculateCartTotals(cartItems);
  const isAdminAuthenticated = authUser?.rol === 'admin';
  const showClientStorefront = Boolean(authUser)
    ? isAdminAuthenticated
      ? mode === 'client'
      : true
    : publicCatalogPreview;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF9F6] text-[#141413] flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="border-b border-[#E7E5E0] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 px-3 py-3 sm:gap-6 sm:px-6 sm:py-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (!authUser) {
                setPublicCatalogPreview(false);
              } else if (isAdminAuthenticated && mode === 'admin') {
                setAdminView('stock');
              } else {
                setClientView('catalog');
              }
            }}
            className="font-display text-base font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0 text-left sm:text-xl"
          >
            Nota al Pie
          </button>

          {/* Zone 2: Role-Scoped Navigation Links */}
          <nav className="hidden items-center gap-6 md:flex" aria-label="Navegación principal">
            {!authUser ? (
              <button
                type="button"
                onClick={() => {
                  setPublicCatalogPreview(true);
                  setClientView('catalog');
                }}
                aria-current={publicCatalogPreview ? 'page' : undefined}
                className={`border-b-2 py-1 text-sm font-medium whitespace-nowrap shrink-0 ${
                  publicCatalogPreview
                    ? 'border-[#1B4332] text-[#141413]'
                    : 'border-transparent text-[#57534E] hover:text-[#141413]'
                }`}
              >
                Catálogo público
              </button>
            ) : isAdminAuthenticated && mode === 'admin' ? (
              ADMIN_NAV_ITEMS.map((item) => {
                const isActive = adminView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAdminView(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`border-b-2 py-1 text-sm font-medium whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-[#1B4332] text-[#141413]'
                        : 'border-transparent text-[#57534E] hover:text-[#141413]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })
            ) : (
              CLIENT_NAV_ITEMS.map((item) => {
                const isActive = clientView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setClientView(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`border-b-2 py-1 text-sm font-medium whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-[#1B4332] text-[#141413]'
                        : 'border-transparent text-[#57534E] hover:text-[#141413]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })
            )}
          </nav>

          {/* Zone 3: Theme Toggle + Primary Action + Session Control + Mobile Menu Trigger */}
          <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setTheme((prev) => getNextTheme(prev))}
              aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
              className="inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white p-0 text-xs font-medium text-[#141413] transition-colors hover:bg-[#EFECE5] whitespace-nowrap shrink-0 sm:h-auto sm:w-auto sm:px-3 sm:py-2"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">
                {theme === 'dark' ? 'Claro' : 'Oscuro'}
              </span>
            </button>

            {!authUser ? (
              <div className="flex items-center gap-2">
                {cartTotals.itemCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1B4332] bg-white px-2.5 text-xs font-medium text-[#1B4332] transition-colors hover:bg-[#F2F6F3] whitespace-nowrap shrink-0 sm:h-auto sm:gap-2 sm:px-3.5 sm:py-2"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bolsa</span>
                    <span className="font-mono tabular-nums">({cartTotals.itemCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPublicCatalogPreview(false);
                    setMobileMenuOpen(false);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 text-xs font-medium text-white transition-colors hover:bg-[#143326] whitespace-nowrap shrink-0 sm:h-auto sm:gap-2 sm:px-4 sm:py-2"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Iniciar sesión</span>
                </button>
              </div>
            ) : (
              <>
                {isAdminAuthenticated && mode === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => handleSwitchAdminPreviewMode('client')}
                    aria-label="Cambiar a Lado Usuario"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1B4332] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#143326] whitespace-nowrap shrink-0 sm:h-auto sm:gap-2 sm:px-4 sm:py-2"
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sm:hidden">Usuario</span>
                    <span className="hidden sm:inline">Lado Usuario</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1B4332] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#143326] whitespace-nowrap shrink-0 sm:h-auto sm:gap-2 sm:px-4 sm:py-2"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bolsa</span>
                    <span className="font-mono tabular-nums">({cartTotals.itemCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Cerrar sesión"
                  className="inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white p-0 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0 sm:h-auto sm:w-auto sm:px-3 sm:py-2"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Salir</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={mobileMenuOpen}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D6D3CD] bg-white text-[#141413] md:hidden sm:h-10 sm:w-10"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="border-t border-[#E7E5E0] bg-white px-6 py-3 md:hidden" aria-label="Menú móvil">
            <div className="flex flex-col gap-1">
              {!authUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setPublicCatalogPreview(true);
                    setClientView('catalog');
                    setMobileMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                    publicCatalogPreview ? 'bg-[#F2F6F3] text-[#1B4332]' : 'text-[#57534E]'
                  }`}
                >
                  Catálogo público
                </button>
              ) : isAdminAuthenticated && mode === 'admin' ? (
                ADMIN_NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAdminView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                      adminView === item.id
                        ? 'bg-[#F2F6F3] text-[#1B4332]'
                        : 'text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#141413]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))
              ) : (
                CLIENT_NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setClientView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${
                      clientView === item.id
                        ? 'bg-[#F2F6F3] text-[#1B4332]'
                        : 'text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#141413]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {loading ? (
          <div className="space-y-6" aria-busy="true" aria-label="Cargando librería">
            <div className="h-44 animate-pulse rounded-xl bg-[#EFECE5]" />
            <div className="h-96 animate-pulse rounded-xl bg-[#EFECE5]" />
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center">
            <p className="text-sm font-medium text-[#991B1B]">{loadError}</p>
            <button
              type="button"
              onClick={() => refreshData()}
              className="mt-4 rounded-lg bg-[#141413] px-4 py-2 text-xs font-medium text-white"
            >
              Reintentar conexión
            </button>
          </div>
        ) : !authUser && !showClientStorefront ? (
          <AuthView
            authStatus={authStatus}
            onAuthSuccess={handleAuthSuccess}
          />
        ) : isAdminAuthenticated && mode === 'admin' ? (
          <>
            {adminView === 'stock' && authToken && (
              <StockControlView
                authToken={authToken}
                books={books}
                authors={authors}
                categories={categories}
                movements={movements}
                initialQuery={deepLinkedSku ?? ''}
                onSimulateQrScan={(scannedBook) => {
                  setDeepLinkedSku(scannedBook.isbn);
                  setMode('client');
                  setClientView('catalog');
                  if (typeof window !== 'undefined') {
                    window.history.replaceState(
                      null,
                      '',
                      `/?articulo=${encodeURIComponent(scannedBook.isbn)}`
                    );
                  }
                }}
                onRefresh={() => refreshData()}
              />
            )}
            {adminView === 'sales' && authToken && (
              <SalesHistoryView
                authToken={authToken}
                sales={sales}
                orders={orders}
                initialQuery={deepLinkedOrderId ? String(deepLinkedOrderId) : ''}
                onRefresh={() => refreshData()}
              />
            )}
            {adminView === 'ai' && authToken && (
              <AdminAnalyticsAiView
                authToken={authToken}
                history={aiHistory}
                stats={aiStats}
              />
            )}
          </>
        ) : (
          <>
            {clientView === 'catalog' && (
              <CustomerStorefrontView
                books={books}
                categories={categories}
                deepLinkedSku={deepLinkedSku}
                onClearDeepLink={() => {
                  setDeepLinkedSku(null);
                  if (typeof window !== 'undefined' && window.location.search) {
                    window.history.replaceState(null, '', window.location.pathname);
                  }
                }}
                onAddToCart={(libro) => handleAddToCart(libro)}
                onRequestBook={handleRequestOutOfStockBook}
                onNavigateClient={(view) => {
                  if (!authUser && view !== 'catalog') {
                    setPublicCatalogPreview(false);
                    return;
                  }
                  setClientView(view);
                }}
              />
            )}
            {clientView === 'request' && (
              <CustomerRequestView
                authToken={authToken}
                authUser={authUser}
                books={books}
                prefilledBook={prefilledRequestBook}
                defaultEmail={lastCustomerEmail}
                onRequireAuth={() => setPublicCatalogPreview(false)}
                onOrderCreated={(email) => {
                  setLastCustomerEmail(email);
                  refreshData();
                }}
                onNavigateClient={setClientView}
              />
            )}
            {clientView === 'ai' && (
              <AiRecommenderView
                authToken={authToken}
                clients={clients}
                history={aiHistory}
                stats={aiStats}
                showAuditLog={false}
                onAddRecommendedToCart={(libro, consultaId) => handleAddToCart(libro, consultaId)}
                onConsultationCreated={() => refreshData()}
              />
            )}
            {clientView === 'my-orders' && (
              <CustomerOrdersView
                authToken={authToken}
                authUser={authUser}
                initialEmail={lastCustomerEmail}
                onSendPurchaseEmail={handleOpenPurchaseEmail}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E7E5E0] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-6 py-6 text-xs text-[#57534E] sm:flex-row sm:items-center">
          <p>
            Nota al Pie
            {!authUser
              ? ''
              : isAdminAuthenticated && mode === 'admin'
                ? ` · Sesión Admin (${authUser.username ? `${authUser.username} · ${authUser.nombre_completo}` : authUser.nombre_completo})`
                : ` · Sesión ${authUser.rol === 'admin' ? `Admin (${authUser.username ?? authUser.nombre_completo}) vista lector` : `Usuario (${authUser.nombre_completo})`}`}
          </p>
          <div className="flex flex-wrap items-center gap-5">
            {!authUser ? (
              <button
                type="button"
                onClick={() => setPublicCatalogPreview((v) => !v)}
                className="font-medium text-[#1B4332] hover:underline"
              >
                {publicCatalogPreview ? 'Iniciar sesión' : 'Explorar catálogo público'}
              </button>
            ) : isAdminAuthenticated && mode === 'admin' ? (
              <button
                type="button"
                onClick={() => handleSwitchAdminPreviewMode('client')}
                className="font-medium text-[#1B4332] hover:underline"
              >
                Ir al Lado Usuario
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setClientView('request')}
                  className="hover:text-[#141413] hover:underline"
                >
                  Pedir artículo
                </button>
                <button
                  type="button"
                  onClick={() => setClientView('my-orders')}
                  className="hover:text-[#141413] hover:underline"
                >
                  Mis pedidos
                </button>
                {isAdminAuthenticated && (
                  <button
                    type="button"
                    onClick={() => handleSwitchAdminPreviewMode('admin')}
                    className="font-medium text-[#1B4332] hover:underline"
                  >
                    Volver a Gestión Admin
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        items={cartItems}
        authToken={authToken}
        authUser={authUser}
        onRequireAuth={() => setPublicCatalogPreview(false)}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onCheckoutSuccess={handleCheckoutSuccess}
        onSendPurchaseEmail={handleOpenPurchaseEmail}
      />

      <GmailNotificationModal
        draft={pendingGmailDraft}
        gmailConnectedEmail={gmailConnectedEmail}
        gmailTokenAvailable={gmailTokenAvailable}
        onGmailConnected={(email) => {
          setGmailConnectedEmail(email);
          setGmailTokenAvailable(true);
        }}
        onGmailDisconnected={() => {
          setGmailConnectedEmail(null);
          setGmailTokenAvailable(false);
        }}
        onClose={() => setPendingGmailDraft(null)}
      />
    </div>
  );
}

import React, { useEffect, useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useLocation } from 'react-router-dom';
import api from '../lib/axios';
import { SearchIcon } from './common/SearchIcon';
import { Menu, X } from 'lucide-react';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, logActivity } = useAuth();
  const location = useLocation();
  const [hasNewOrderNotification, setHasNewOrderNotification] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    setIsSidebarOpen(false);
    if (user && logActivity) {
      logActivity(`Visited ${location.pathname}`);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (user?.role !== 'seller' && user?.role !== 'reseller') return;

    const checkNewOrders = async () => {
      try {
        const res = await api.get('/seller/orders');
        const orders = res.data.orders ?? [];
        const currentCount = orders.length;

        const lastSeen = localStorage.getItem('seller_last_seen_order_count');
        const lastSeenCount = lastSeen ? parseInt(lastSeen, 10) : null;

        const isViewingOrders =
          location.pathname === '/seller/orders' ||
          location.pathname.startsWith('/seller/orders/') ||
          location.pathname === '/reseller/orders' ||
          location.pathname.startsWith('/reseller/orders/');

        if (isViewingOrders) {
          localStorage.setItem('seller_last_seen_order_count', String(currentCount));
          setHasNewOrderNotification(false);
        } else {
          if (lastSeenCount !== null && currentCount > lastSeenCount) {
            setHasNewOrderNotification(true);
          } else if (lastSeenCount === null) {
            localStorage.setItem('seller_last_seen_order_count', String(currentCount));
          }
        }
      } catch (err) {
        console.error('Failed to check seller orders:', err);
      }
    };

    prevPathRef.current = location.pathname;
    checkNewOrders();

    const interval = setInterval(() => checkNewOrders(), 15000);
    return () => clearInterval(interval);
  }, [location.pathname, user]);

  const basePath = user?.role === 'customer' ? '/customer' : user ? `/${user.role}` : '/';
  const dashboardPath = user?.role === 'admin' ? '/admin/dashboard' : `${basePath}/dashboard`;
  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(`${path}/`);
  const isAdmin = user?.role === 'admin';

  const closeSidebar = () => setIsSidebarOpen(false);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 print:bg-white text-slate-900">
      {/* Mobile Top Header Bar */}
      <div
        className="sticky top-0 z-30 flex items-center justify-between px-4 py-3 text-white shadow-md md:hidden print:hidden"
        style={{ background: 'linear-gradient(90deg, #357938 0%, #47994A 60%, #727542 100%)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition shrink-0 cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white p-1 shadow-xs shrink-0 overflow-hidden">
            <img src="/logo.png" alt="PoultryLink Logo" className="h-full w-full object-contain" />
          </div>
          <div className="truncate">
            <p className="text-base font-bold text-white leading-tight truncate">
              Poultry<span className="text-[#E27638]">Link</span>
            </p>
            <p className="text-[11px] text-emerald-100 capitalize truncate">{user?.role || 'Partner'} Portal</p>
          </div>
        </div>
        <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-white truncate max-w-[120px]">
          {user?.fullname?.split(' ')[0] || 'Account'}
        </span>
      </div>

      {/* Mobile Backdrop Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs transition-opacity md:hidden print:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <div className="flex min-h-screen w-full max-w-full">
        {/* Sidebar: Slide-over drawer on mobile (< md), permanently visible on desktop (md:flex) */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-emerald-900/30 text-white px-5 py-6 shadow-xl md:shadow-sm flex flex-col justify-between h-screen overflow-y-auto shrink-0 transition-transform duration-300 ease-in-out print:hidden ${
            isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } md:translate-x-0 md:sticky md:top-0 md:z-30 md:flex`}
          style={{ background: 'linear-gradient(180deg, #357938 0%, #47994A 41%, #5D8B48 68%, #727542 84%, #87623D 100%)' }}
        >
          <div>
            <div className="mb-8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white p-1 shadow-sm shrink-0 overflow-hidden">
                  <img src="/logo.png" alt="PoultryLink Logo" className="h-full w-full object-contain" />
                </div>
                <div className="truncate">
                  <p className="text-lg font-semibold text-white leading-tight">
                    Poultry<span className="text-brand">Link</span>
                  </p>
                  <p className="text-xs text-emerald-100 font-medium">Modern ag marketplace</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSidebar}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition md:hidden shrink-0 cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="space-y-1">
              <Link
                to={dashboardPath}
                onClick={closeSidebar}
                className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                  isActive(dashboardPath)
                    ? 'bg-white/20 text-white font-semibold shadow-sm'
                    : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                }`}
              >
                Dashboard
              </Link>
              {user?.role === 'rider' && (
                <Link
                  to="/rider/application"
                  onClick={closeSidebar}
                  className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                    isActive('/rider/application')
                      ? 'bg-white/20 text-white font-semibold shadow-sm'
                      : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  Application & Documents
                </Link>
              )}
              {(user?.role === 'seller' || user?.role === 'reseller') && (
                <>
                  {user.status !== 'verified' && (
                    <Link
                      to="/seller/verification"
                      onClick={closeSidebar}
                      className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                        isActive('/seller/verification')
                          ? 'bg-white/20 text-white font-semibold shadow-sm'
                          : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      Account Verification
                    </Link>
                  )}
                  <Link
                    to="/seller/shop"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/seller/shop')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Shop Configuration
                  </Link>
                  {user.status === 'verified' && (
                    <>
                      <Link
                        to="/seller/listings"
                        onClick={closeSidebar}
                        className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                          isActive('/seller/listings')
                            ? 'bg-white/20 text-white font-semibold shadow-sm'
                            : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        My Listings
                      </Link>
                      <Link
                        to="/seller/orders"
                        onClick={() => {
                          setHasNewOrderNotification(false);
                          closeSidebar();
                        }}
                        className={`relative flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium transition ${
                          isActive('/seller/orders')
                            ? 'bg-white/20 text-white font-semibold shadow-sm'
                            : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span>Orders</span>
                        {hasNewOrderNotification && (
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white"></span>
                        )}
                      </Link>
                      <Link
                        to="/seller/sales-report"
                        onClick={closeSidebar}
                        className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                          isActive('/seller/sales-report')
                            ? 'bg-white/20 text-white font-semibold shadow-sm'
                            : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        Sales Report
                      </Link>
                    </>
                  )}
                </>
              )}
              {isAdmin && (
                <>
                  <Link
                    to="/admin/users"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/users')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    User Management
                  </Link>
                  <Link
                    to="/admin/permits"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/permits')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Permits Verifications
                  </Link>
                  <Link
                    to="/admin/riders"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/riders')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Rider Approvals
                  </Link>
                  <Link
                    to="/admin/market"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/market')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Market Monitoring
                  </Link>
                  <Link
                    to="/admin/reports"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/reports')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Reports
                  </Link>
                  <Link
                    to="/admin/logs"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/logs')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    Audit Logs
                  </Link>
                  <Link
                    to="/admin/settings"
                    onClick={closeSidebar}
                    className={`block rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      isActive('/admin/settings')
                        ? 'bg-white/20 text-white font-semibold shadow-sm'
                        : 'text-emerald-50 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    System Settings
                  </Link>
                </>
              )}
            </nav>
          </div>

          <div className="mt-8">
            <div className="rounded-3xl bg-white/15 p-4 text-sm text-white">
              <p className="font-semibold text-white/90">Current role</p>
              <p className="mt-1 capitalize text-emerald-100">{user?.role}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                closeSidebar();
                logout();
              }}
              className="mt-4 w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20 cursor-pointer"
            >
              Logout
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full max-w-full px-4 py-4 sm:px-6 sm:py-6 print:p-0 print:m-0 print:w-full">
          <header className="mb-6 flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between print:hidden">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm text-slate-500">Hello,</p>
              <p className="text-lg sm:text-xl font-semibold text-slate-900 truncate">{user?.fullname}</p>
            </div>
            <div className="flex w-full sm:flex-1 items-center gap-3 rounded-2xl sm:rounded-3xl border border-slate-200 bg-slate-50 px-4 py-2.5 sm:py-3 sm:max-w-md lg:max-w-2xl">
              <input
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400 min-w-0"
                placeholder="Search tools..."
                onChange={() => {}}
              />
              <SearchIcon className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
          </header>

          <main className="w-full max-w-full overflow-x-hidden">{children}</main>
        </div>
      </div>
    </div>
  );
};

export default Layout;

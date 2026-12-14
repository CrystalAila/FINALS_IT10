import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLocation } from 'react-router-dom';
import AdminSidebar from '../components/admin/AdminSidebar';
import { Menu } from 'lucide-react';

interface AdminLayoutProps {
  children: React.ReactNode;
  searchTerm?: string;
  onSearchChange?: (term: string) => void;
  searchPlaceholder?: string;
}

const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const { user, logout, logActivity } = useAuth();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    setIsSidebarOpen(false);
    if (user && logActivity) {
      logActivity(`Admin visited ${location.pathname}`);
    }
  }, [location.pathname]);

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
            aria-label="Open admin navigation menu"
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
            <p className="text-[11px] text-emerald-100 truncate">Admin Panel</p>
          </div>
        </div>
        <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-white truncate max-w-[120px]">
          {user?.fullname?.split(' ')[0] || 'Admin'}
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
        <AdminSidebar user={user} logout={logout} isOpen={isSidebarOpen} onClose={closeSidebar} />

        <div className="flex-1 min-w-0 w-full max-w-full px-4 py-4 sm:px-6 sm:py-6 print:p-0 print:m-0 print:w-full">
          <main className="w-full max-w-full overflow-x-hidden">{children}</main>
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;

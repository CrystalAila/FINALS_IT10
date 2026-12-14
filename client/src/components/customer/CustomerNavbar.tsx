import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import Logo from './Logo';
import api from '../../lib/axios';

export default function CustomerNavbar() {
  const { user, logout } = useAuth();
  const { itemCount, hasUnreadCart, markCartAsRead } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hasStatusNotification, setHasStatusNotification] = useState<boolean>(
    () => localStorage.getItem('customer_orders_has_unread') === 'true',
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  // Clear cart notification when viewing cart page
  useEffect(() => {
    if (location.pathname === '/customer/cart') {
      markCartAsRead();
    }
  }, [location.pathname, markCartAsRead]);

  // Clear orders notification immediately when visiting orders pages
  useEffect(() => {
    if (location.pathname === '/customer/orders' || location.pathname.startsWith('/customer/orders/')) {
      setHasStatusNotification(false);
      localStorage.setItem('customer_orders_has_unread', 'false');
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;

    const checkOrderStatusChanges = async () => {
      try {
        const res = await api.get('/orders');
        const orders = res.data.orders ?? [];

        const storedMapStr = localStorage.getItem('customer_order_status_map');
        const storedMap: Record<number, string> = storedMapStr ? JSON.parse(storedMapStr) : {};

        let hasChange = false;
        const currentMap: Record<number, string> = {};

        orders.forEach((order: any) => {
          currentMap[order.id] = order.status;
          if (storedMap[order.id] && storedMap[order.id] !== order.status) {
            hasChange = true;
          }
        });

        const isViewingOrders =
          location.pathname === '/customer/orders' ||
          location.pathname.startsWith('/customer/orders/');

        if (isViewingOrders) {
          localStorage.setItem('customer_order_status_map', JSON.stringify(currentMap));
          localStorage.setItem('customer_orders_has_unread', 'false');
          setHasStatusNotification(false);
        } else if (hasChange) {
          setHasStatusNotification(true);
          localStorage.setItem('customer_orders_has_unread', 'true');
        } else {
          const newMap = { ...storedMap, ...currentMap };
          localStorage.setItem('customer_order_status_map', JSON.stringify(newMap));
        }
      } catch (err) {
        console.error('Failed to check order statuses:', err);
      }
    };

    checkOrderStatusChanges();

    const interval = setInterval(checkOrderStatusChanges, 15000);
    return () => clearInterval(interval);
  }, [location.pathname, user]);

  return (
    <header className="sticky top-0 z-40 w-full max-w-full border-b border-green-100 bg-white/95 shadow-nav backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
        <div className="shrink-0">
          <Logo />
        </div>

        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
          {/* My Orders */}
          <Link
            to="/customer/orders"
            className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm font-medium transition ${
              location.pathname === '/customer/orders' || location.pathname.startsWith('/customer/orders/')
                ? 'bg-green-50 text-[#D96B27] font-semibold'
                : 'text-gray-600 hover:bg-green-50 hover:text-[#D96B27]'
            }`}
            title="My Orders"
          >
            <span>Orders</span>
            {hasStatusNotification && (
              <span className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white"></span>
            )}
          </Link>

          {/* Cart */}
          <Link
            to="/customer/cart"
            className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm font-medium transition ${
              location.pathname === '/customer/cart'
                ? 'bg-green-50 text-[#D96B27] font-semibold'
                : 'text-gray-600 hover:bg-green-50 hover:text-[#D96B27]'
            }`}
            title="Cart"
          >
            <span>Cart</span>
            {itemCount > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D96B27] px-1 text-[10px] font-bold text-white">
                {itemCount}
              </span>
            )}
            {hasUnreadCart && itemCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white"></span>
            )}
          </Link>

          {/* User Profile */}
          <Link
            to="/customer/profile"
            className={`hidden sm:inline-flex items-center rounded-full px-3.5 py-2 text-sm font-medium transition ${
              location.pathname === '/customer/profile'
                ? 'bg-green-50 text-[#D96B27] font-semibold'
                : 'text-gray-600 hover:bg-green-50 hover:text-[#D96B27]'
            }`}
            title="Profile"
          >
            <span className="truncate max-w-[110px]">{user?.fullname?.split(' ')[0]}</span>
          </Link>

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            className="hidden sm:inline-flex items-center rounded-full px-3.5 py-2 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-red-600 cursor-pointer"
            title="Logout"
          >
            Logout
          </button>

          {/* Hamburger Menu Toggle Button */}
          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="inline-flex sm:hidden h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-gray-700 transition hover:bg-gray-100 shrink-0 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {isMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {isMenuOpen && (
        <div className="border-t border-green-50 bg-white px-4 py-2 shadow-lg sm:hidden">
          <div className="flex flex-col space-y-1 py-2">
            <Link
              to="/customer/profile"
              onClick={() => setIsMenuOpen(false)}
              className="flex items-center rounded-xl px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-green-50 hover:text-brand"
            >
              <span>Profile ({user?.fullname})</span>
            </Link>
            <Link
              to="/customer/addresses"
              onClick={() => setIsMenuOpen(false)}
              className="flex items-center rounded-xl px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-green-50 hover:text-brand"
            >
              <span>Saved Addresses</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                handleLogout();
              }}
              className="flex w-full items-center rounded-xl px-4 py-2.5 text-left text-sm font-medium text-red-600 transition hover:bg-red-50 cursor-pointer"
            >
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

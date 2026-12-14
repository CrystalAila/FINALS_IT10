import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { CustomerLocationProvider } from './context/CustomerLocationContext';
import AppRouter from './AppRouter';

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <CartProvider>
          <CustomerLocationProvider>
            <div className="min-h-screen w-full max-w-full overflow-x-hidden">
              <AppRouter />
            </div>
          </CustomerLocationProvider>
        </CartProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;

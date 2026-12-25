import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { HeaderProvider } from '../context/HeaderContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const AppLayout = () => {
  const { user } = useAuth();
  const doctorMobileSpacing = user?.role === 'doctor';

  return (
    <HeaderProvider>
      <div className="min-h-screen bg-orange-50/70">
        <div className="flex">
          <Sidebar />
          <div className="min-w-0 flex-1">
            <Navbar />
            <main className={`mx-auto w-full min-w-0 max-w-[1920px] p-3 sm:p-4 lg:p-6 xl:p-8 ${doctorMobileSpacing ? 'pb-24 sm:pb-24 md:pb-6 xl:pb-8' : ''}`}>
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    </HeaderProvider>
  );
};

export default AppLayout;

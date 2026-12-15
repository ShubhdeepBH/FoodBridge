import React, { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import AboutPage from './pages/AboutPage';
import AvailableDonationsPage from './pages/AvailableDonationsPage';
import DonorDashboardPage from './pages/DonorDashboardPage';
import LoginPage from './pages/LoginPage';
import MyRequestsPage from './pages/MyRequestsPage';
import NgoDashboardPage from './pages/NgoDashboardPage';
import RegisterPage from './pages/RegisterPage';
import { isStandaloneViteServer, resolveInitialPage } from './utils/navigation';
import './App.css';

function ActivePageSwitch({ currentPage, onNavigate }) {
  switch (currentPage) {
    case 'login':
      return <LoginPage onNavigate={onNavigate} />;
    case 'register':
      return <RegisterPage onNavigate={onNavigate} />;
    case 'donor-dashboard':
      return <DonorDashboardPage onNavigate={onNavigate} />;
    case 'ngo-dashboard':
      return <NgoDashboardPage onNavigate={onNavigate} />;
    case 'available-donations':
      return <AvailableDonationsPage onNavigate={onNavigate} />;
    case 'my-requests':
      return <MyRequestsPage onNavigate={onNavigate} />;
    case 'about':
    default:
      return <AboutPage onNavigate={onNavigate} />;
  }
}

export default function App({ initialPage }) {
  const [currentPage, setCurrentPage] = useState(() => initialPage || resolveInitialPage('about'));
  const useSpaCallback = isStandaloneViteServer();

  useEffect(() => {
    if (!useSpaCallback || typeof window === 'undefined') return undefined;
    const onHashChange = () => {
      setCurrentPage(resolveInitialPage('about'));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [useSpaCallback]);

  return (
    <AuthProvider>
      <ActivePageSwitch
        currentPage={currentPage}
        onNavigate={useSpaCallback ? setCurrentPage : undefined}
      />
    </AuthProvider>
  );
}

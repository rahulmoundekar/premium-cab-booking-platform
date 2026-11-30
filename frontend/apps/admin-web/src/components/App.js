import React from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import {
  Box,
  CircularProgress,
  Typography,
} from '@mui/material';
import { SnackbarProvider } from './Snackbar';

import Layout from './Layout';
import Documentation from './Documentation/Documentation';
import Error from '../pages/error';
import Login from '../pages/login';

import {
  hasOperationsAccess,
  useUserState,
} from '../context/UserContext';
import { setNavigator } from '../router/navigation';

export default function App() {
  const { currentUser, loadingInit } = useUserState();
  const isAuth = hasOperationsAccess(currentUser);
  const routerBase = import.meta.env.BASE_URL || '/';

  return (
    <SnackbarProvider>
      <BrowserRouter basename={routerBase}>
        <RouterNavigatorSync />
        {loadingInit ? (
          <Box
            role="status"
            sx={{
              minHeight: '100vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            <CircularProgress />
            <Typography color="text.secondary">Checking operations session…</Typography>
          </Box>
        ) : (
          <Routes>
            <Route path="/" element={<Navigate to="/app/dashboard" replace />} />
            <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
            <Route path="/403" element={<Error code={403} />} />
            <Route path="/500" element={<Error code={500} />} />
            <Route path="/documentation/*" element={<Documentation />} />
            <Route
              path="/app/*"
              element={isAuth ? <Layout /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/login"
              element={isAuth ? <Navigate to="/app/dashboard" replace /> : <Login />}
            />
            <Route path="*" element={<Error />} />
          </Routes>
        )}
      </BrowserRouter>
    </SnackbarProvider>
  );
}

function RouterNavigatorSync() {
  const navigate = useNavigate();

  React.useEffect(() => {
    setNavigator(navigate);
    return () => setNavigator(null);
  }, [navigate]);

  return null;
}

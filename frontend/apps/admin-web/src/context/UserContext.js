import React from 'react';
import { apiGet, apiWrite, apiErrorMessage } from '../api/client';

export const OPERATIONS_ROLES = [
  'ADMIN',
  'SUPER_ADMIN',
  'FLEET_MANAGER',
  'DISPATCHER',
];

export function hasOperationsAccess(user) {
  return Array.isArray(user?.roles)
    && user.roles.some((role) => OPERATIONS_ROLES.includes(role));
}

const UserStateContext = React.createContext(null);
const UserDispatchContext = React.createContext(null);

function userReducer(state, action) {
  switch (action.type) {
    case 'INIT_COMPLETE':
      return {
        ...state,
        currentUser: action.currentUser,
        loadingInit: false,
      };
    case 'LOGIN_STARTED':
      return {
        ...state,
        isFetching: true,
        errorMessage: '',
      };
    case 'LOGIN_SUCCESS':
      return {
        ...state,
        currentUser: action.currentUser,
        isFetching: false,
        loadingInit: false,
        errorMessage: '',
      };
    case 'LOGIN_FAILED':
      return {
        ...state,
        currentUser: null,
        isFetching: false,
        loadingInit: false,
        errorMessage: action.message,
      };
    case 'SIGN_OUT_SUCCESS':
      return {
        ...state,
        currentUser: null,
        isFetching: false,
        loadingInit: false,
        errorMessage: '',
      };
    default:
      return state;
  }
}

export function UserProvider({ children }) {
  const [state, dispatch] = React.useReducer(userReducer, {
    currentUser: null,
    isFetching: false,
    loadingInit: true,
    errorMessage: '',
  });

  React.useEffect(() => {
    let active = true;
    apiGet('/auth/me')
      .then((user) => {
        if (active) {
          dispatch({
            type: 'INIT_COMPLETE',
            currentUser: hasOperationsAccess(user) ? user : null,
          });
        }
      })
      .catch(() => {
        if (active) {
          dispatch({ type: 'INIT_COMPLETE', currentUser: null });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const exposedState = {
    ...state,
    isAuthenticated: () => hasOperationsAccess(state.currentUser),
  };

  return (
    <UserStateContext.Provider value={exposedState}>
      <UserDispatchContext.Provider value={dispatch}>
        {children}
      </UserDispatchContext.Provider>
    </UserStateContext.Provider>
  );
}

export function useUserState() {
  const context = React.useContext(UserStateContext);
  if (context === null) {
    throw new Error('useUserState must be used within a UserProvider');
  }
  return context;
}

export function useUserDispatch() {
  const context = React.useContext(UserDispatchContext);
  if (context === null) {
    throw new Error('useUserDispatch must be used within a UserProvider');
  }
  return context;
}

export async function loginUser(dispatch, email, password) {
  dispatch({ type: 'LOGIN_STARTED' });
  try {
    const user = await apiWrite('/auth/login', 'POST', {
      email: email.trim(),
      password,
    });

    if (!hasOperationsAccess(user)) {
      try {
        await apiWrite('/auth/logout', 'POST');
      } catch {
        // The login is rejected locally even if the cleanup request fails.
      }
      throw new Error('This account is not assigned an operations role.');
    }

    dispatch({ type: 'LOGIN_SUCCESS', currentUser: user });
    return { success: true };
  } catch (error) {
    const message = apiErrorMessage(error);
    dispatch({ type: 'LOGIN_FAILED', message });
    return { success: false, message };
  }
}

export async function signOut(dispatch, navigate) {
  try {
    await apiWrite('/auth/logout', 'POST');
  } catch {
    // Always clear local operations state; the server session may already be expired.
  } finally {
    dispatch({ type: 'SIGN_OUT_SUCCESS' });
    navigate('/login', { replace: true });
  }
}

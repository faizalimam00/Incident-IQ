import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

// Read any existing session once, synchronously, so there is no flash of the
// unauthenticated state and no setState-in-effect on mount.
const readStoredUser = () => {
    try {
        const storedUser = localStorage.getItem('user');
        const token = localStorage.getItem('access_token');
        return storedUser && token ? JSON.parse(storedUser) : null;
    } catch {
        return null;
    }
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(readStoredUser);
    // Session is resolved synchronously above; kept for API compatibility.
    const loading = false;

    const login = (userData, token) => {
        localStorage.setItem('user', JSON.stringify(userData));
        localStorage.setItem('access_token', token);
        setUser(userData);
    };

    const logout = () => {
        // Clear sensitive client state on sign-out.
        localStorage.removeItem('user');
        localStorage.removeItem('access_token');
        setUser(null);
    };

    const isAuthenticated = () => !!user && !!localStorage.getItem('access_token');

    const hasRole = (role) => user?.role === role;

    const value = { user, login, logout, isAuthenticated, hasRole, loading };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

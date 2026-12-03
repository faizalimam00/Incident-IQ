import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000');

// Create axios instance with base configuration
const axiosInstance = axios.create({
    baseURL: `${API_BASE_URL.replace(/\/$/, '')}/api`,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor to add auth token
axiosInstance.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('access_token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response interceptor: on an expired/invalid session, clear sensitive state
// and send the user to login (remembering where they were), without looping.
axiosInstance.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 || error.response?.status === 403) {
            localStorage.removeItem('access_token');
            localStorage.removeItem('user');
            const { pathname, search } = window.location;
            if (!pathname.startsWith('/login')) {
                const from = encodeURIComponent(pathname + search);
                window.location.href = `/login?expired=1&from=${from}`;
            }
        }
        return Promise.reject(error);
    }
);

export default axiosInstance;

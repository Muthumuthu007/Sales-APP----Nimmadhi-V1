import {isReadOnlyAdmin,isAdminReadRequest,savedAdminAccess} from '../auth/adminAccess.js';
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env?.VITE_SALES_API_URL || 'https://du1y1zjjif5t6.cloudfront.net/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor
api.interceptors.request.use(
  (config) => {
    if (config.url?.replace(/\/$/, '') === '/login') {
      if (config.headers.delete) config.headers.delete('Authorization');
      else { delete config.headers.Authorization; delete config.headers.authorization; }
      return config;
    }
    const access = savedAdminAccess(sessionStorage);
    const ownAttendance = config.method === 'post' && config.url === '/manager/my-attendance';
    const ownProfile = config.method === 'patch' && config.url === '/manager/my-profile/details';
    if(!ownAttendance && !ownProfile && isReadOnlyAdmin(access) && !isAdminReadRequest(config.method,config.url)) {
      const message='This admin account is view only. You cannot create, edit, approve, dispatch or delete records.';
      return Promise.reject(Object.assign(new Error(message),{response:{status:403,data:{error:message,detail:message}},config}));
    }
    const token = sessionStorage.getItem('token');
    const location = sessionStorage.getItem('managerLocationFilter');
    if (!config.ignoreLocationScope && sessionStorage.getItem('role') === 'MANAGER' && location && (config.method === 'get' || config.url?.endsWith('/list'))) {
      config.params = {...config.params, locationName: location};
    }
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const isLoginRequest = error.config?.url?.replace(/\/$/, '') === '/login';

    if (error.response && error.response.status === 401 && !isLoginRequest) {
      console.warn('Unauthorized - clearing this tab session and redirecting to login');
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('role');
      sessionStorage.removeItem('adminAccess');
      sessionStorage.removeItem('username');
      sessionStorage.removeItem('outletId');
      sessionStorage.removeItem('outletName');
      sessionStorage.removeItem('empId');
      sessionStorage.removeItem('empName');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

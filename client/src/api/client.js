import axios from "axios";

const api = axios.create({ baseURL: "https://field-force-backend.onrender.com/api" });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ff_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // A failed sign-in also returns 401; let the login form show its own error instead of reloading.
    const isLoginRequest = err.config?.url?.includes("/auth/login");
    if (err.response?.status === 401 && !isLoginRequest) {
      localStorage.removeItem("ff_token");
      localStorage.removeItem("ff_user");
      localStorage.removeItem("ff_last_seen");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

export default api;

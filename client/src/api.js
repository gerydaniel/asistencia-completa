import axios from 'axios';

const api = axios.create({
    baseURL: 'http://localhost:5000/api',
});

export const registrarAsistencia = async (formData) => {
    return await api.post('/asistencia', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
};

export const obtenerPersona = async (cedula) => {
    return await api.get(`/personas/${cedula}`);
};

export const registrarPersona = async (data) => {
    return await api.post('/personas', data);
};

export const enrolarPersona = async (formData) => {
    return await api.post('/enrolar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
};

// Updated: Advanced reporting with filters
export const obtenerReportes = async (params = {}) => {
    return await api.get('/reportes', { params });
};

export const obtenerResumen = async (params = {}) => {
    return await api.get('/reportes/resumen', { params });
};

export const obtenerAusencias = async (params = {}) => {
    return await api.get('/reportes/ausencias', { params });
};

export const exportarCSV = async (params = {}) => {
    return await api.get('/reportes/export', {
        params: { ...params, format: 'csv' },
        responseType: 'blob'
    });
};

// Adjustments/Corrections API
export const obtenerAjustes = async (params = {}) => {
    return await api.get('/ajustes', { params });
};

export const crearAjuste = async (data) => {
    return await api.post('/ajustes', data);
};

export const aprobarAjusteSupervisor = async (id, usuario_id) => {
    return await api.post(`/ajustes/${id}/aprobar-supervisor`, { usuario_id });
};

export const aprobarAjusteFinal = async (id, usuario_id) => {
    return await api.post(`/ajustes/${id}/aprobar-final`, { usuario_id });
};

export const rechazarAjuste = async (id, usuario_id, comentario) => {
    return await api.post(`/ajustes/${id}/rechazar`, { usuario_id, comentario });
};

// Permissions Module
export const solicitarPermiso = async (formData) => {
    return await api.post('/permisos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
};

export const obtenerPermisos = async (params = {}) => {
    return await api.get('/permisos', { params });
};

export const aprobarPermiso = async (id, usuario_id) => {
    return await api.post(`/permisos/${id}/aprobar`, { usuario_id });
};

export const rechazarPermiso = async (id, usuario_id, comentario) => {
    return await api.post(`/permisos/${id}/rechazar`, {
        usuario_id,
        comentario_rechazo: comentario
    });
};

export const obtenerCompensacion = async (id) => {
    return await api.get(`/permisos/${id}/compensacion`);
};

// Alerts & Attendance
export const obtenerAsistenciaHoy = async (personaId) => {
    return await api.get(`/asistencia/hoy/${personaId}`);
};

export const obtenerAlertas = async (params = {}) => {
    return await api.get('/alertas/marcajes-faltantes', { params });
};

export const justificarAlerta = async (id, permiso_id) => {
    return await api.post(`/alertas/${id}/justificar`, { permiso_id });
};

// New Reporting Endpoints
export const obtenerReporteEmpleado = async (params = {}) => {
    return await api.get('/reportes/por-empleado', { params });
};

export const obtenerResumenPermisos = async (params = {}) => {
    return await api.get('/reportes/resumen-permisos', { params });
};

export default api;

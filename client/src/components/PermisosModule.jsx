import React, { useState, useEffect } from 'react';
import {
    Clock, Calendar, Upload, FileText, CheckCircle, XCircle,
    AlertTriangle, ChevronRight, User, Search
} from 'lucide-react';
import {
    solicitarPermiso, obtenerPermisos, aprobarPermiso, rechazarPermiso,
    obtenerCompensacion, obtenerPersona
} from '../api';

const PermisosModule = () => {
    const [activeTab, setActiveTab] = useState('solicitar');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Request State
    const [cedula, setCedula] = useState('');
    const [empleado, setEmpleado] = useState(null);
    const [fechaPermiso, setFechaPermiso] = useState('');
    const [horasSolicitadas, setHorasSolicitadas] = useState('');
    const [motivo, setMotivo] = useState('');
    const [documento, setDocumento] = useState(null);
    const [compensaciones, setCompensaciones] = useState([]);

    // Compensation addition state
    const [compFecha, setCompFecha] = useState('');
    const [compHoras, setCompHoras] = useState('');

    // Lists State
    const [permisosPendientes, setPermisosPendientes] = useState([]);
    const [historial, setHistorial] = useState([]);
    const [filterCedula, setFilterCedula] = useState('');

    // Supervisor Action State
    const [selectedPermiso, setSelectedPermiso] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    useEffect(() => {
        if (activeTab === 'pendientes') {
            loadPermisos('PENDIENTE');
        } else if (activeTab === 'historial') {
            loadPermisos();
        }
    }, [activeTab]);

    const loadPermisos = async (estado = '') => {
        setLoading(true);
        try {
            const params = { estado };
            if (activeTab === 'historial' && filterCedula) {
                // In a real app we'd search person ID first, simplified here
            }
            const res = await obtenerPermisos(params);
            if (activeTab === 'pendientes') {
                setPermisosPendientes(res.data.data);
            } else {
                setHistorial(res.data.data);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const searchEmpleado = async () => {
        if (!cedula) return;
        setLoading(true);
        try {
            const res = await obtenerPersona(cedula);
            setEmpleado(res.data);
            setMessage({ type: '', text: '' });
        } catch (err) {
            setEmpleado(null);
            setMessage({ type: 'error', text: 'Empleado no encontrado' });
        } finally {
            setLoading(false);
        }
    };

    const addCompensacion = () => {
        if (!compFecha || !compHoras) return;

        if (compensaciones.length >= 3) {
            setMessage({ type: 'error', text: 'Máximo 3 días de compensación' });
            return;
        }

        const newComp = { fecha: compFecha, horas: parseFloat(compHoras) };
        setCompensaciones([...compensaciones, newComp]);
        setCompFecha('');
        setCompHoras('');
    };

    const removeCompensacion = (index) => {
        const newComps = [...compensaciones];
        newComps.splice(index, 1);
        setCompensaciones(newComps);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage({ type: '', text: '' });

        if (!empleado || !fechaPermiso || !horasSolicitadas || !motivo || !documento || compensaciones.length === 0) {
            setMessage({ type: 'error', text: 'Todos los campos son obligatorios' });
            return;
        }

        const totalComp = compensaciones.reduce((acc, curr) => acc + curr.horas, 0);
        if (totalComp !== parseFloat(horasSolicitadas)) {
            setMessage({ type: 'error', text: `La suma de horas de compensación (${totalComp}) debe ser igual a lo solicitado (${horasSolicitadas})` });
            return;
        }

        setLoading(true);
        try {
            const formData = new FormData();
            formData.append('persona_id', empleado.id);
            formData.append('fecha_permiso', fechaPermiso);
            formData.append('horas_solicitadas', horasSolicitadas);
            formData.append('motivo', motivo);
            formData.append('documento_respaldo', documento);
            formData.append('compensaciones', JSON.stringify(compensaciones));

            await solicitarPermiso(formData);

            setMessage({ type: 'success', text: 'Permiso solicitado exitosamente' });
            // Reset form
            setFechaPermiso('');
            setHorasSolicitadas('');
            setMotivo('');
            setDocumento(null);
            setCompensaciones([]);
            setEmpleado(null);
            setCedula('');
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Error al solicitar permiso' });
        } finally {
            setLoading(false);
        }
    };

    const handleAprobar = async (id) => {
        if (!window.confirm('¿Está seguro de aprobar este permiso?')) return;
        setLoading(true);
        try {
            await aprobarPermiso(id, 1); // Mock Supervisor ID 1
            loadPermisos('PENDIENTE');
            setSelectedPermiso(null);
        } catch (err) {
            alert('Error aprobando permiso');
        } finally {
            setLoading(false);
        }
    };

    const handleRechazar = async (id) => {
        if (!rejectReason) {
            alert('Debe ingresar un motivo de rechazo');
            return;
        }
        setLoading(true);
        try {
            await rechazarPermiso(id, 1, rejectReason); // Mock Supervisor ID 1
            loadPermisos('PENDIENTE');
            setSelectedPermiso(null);
            setRejectReason('');
        } catch (err) {
            alert('Error rechazando permiso');
        } finally {
            setLoading(false);
        }
    };

    const renderRequestTab = () => (
        <div className="bg-white p-6 rounded-lg shadow animate-fade-in-up">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                <FileText className="text-blue-600" /> Nueva Solicitud
            </h3>

            <div className="mb-6 flex gap-2">
                <input
                    type="text"
                    placeholder="Buscar Cédula Empleado"
                    className="flex-1 p-2 border rounded"
                    value={cedula}
                    onChange={(e) => setCedula(e.target.value)}
                />
                <button
                    onClick={searchEmpleado}
                    className="bg-blue-600 text-white px-4 rounded hover:bg-blue-700"
                >
                    <Search size={20} />
                </button>
            </div>

            {empleado && (
                <div className="mb-6 p-4 bg-blue-50 rounded-lg flex items-center gap-3">
                    <User className="text-blue-600" />
                    <div>
                        <p className="font-bold">{empleado.nombre} {empleado.paterno} {empleado.materno}</p>
                        <p className="text-sm text-gray-600">{empleado.consultoria || 'Sin Cargo'}</p>
                    </div>
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium mb-1">Fecha del Permiso</label>
                        <input
                            type="date"
                            className="w-full p-2 border rounded"
                            value={fechaPermiso}
                            onChange={(e) => setFechaPermiso(e.target.value)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1">Horas Solicitadas</label>
                        <input
                            type="number"
                            step="0.5"
                            className="w-full p-2 border rounded"
                            placeholder="Ej: 2.5"
                            value={horasSolicitadas}
                            onChange={(e) => setHorasSolicitadas(e.target.value)}
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium mb-1">Motivo</label>
                    <textarea
                        className="w-full p-2 border rounded"
                        rows="2"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                    ></textarea>
                </div>

                <div className="border p-4 rounded-lg bg-gray-50">
                    <h4 className="font-semibold mb-3 flex justify-between items-center">
                        Plan de Compensación
                        <span className={`text-sm ${parseFloat(horasSolicitadas || 0) === compensaciones.reduce((a, b) => a + b.horas, 0)
                                ? 'text-green-600' : 'text-red-500'
                            }`}>
                            (Total: {compensaciones.reduce((a, b) => a + b.horas, 0)} / {horasSolicitadas || 0} hrs)
                        </span>
                    </h4>

                    <div className="flex gap-2 mb-3">
                        <input
                            type="date"
                            className="flex-1 p-2 border rounded"
                            value={compFecha}
                            onChange={(e) => setCompFecha(e.target.value)}
                        />
                        <input
                            type="number"
                            step="0.5"
                            placeholder="Horas"
                            className="w-24 p-2 border rounded"
                            value={compHoras}
                            onChange={(e) => setCompHoras(e.target.value)}
                        />
                        <button
                            type="button"
                            onClick={addCompensacion}
                            className="bg-green-600 text-white px-3 rounded hover:bg-green-700"
                        >
                            +
                        </button>
                    </div>

                    <ul className="space-y-2">
                        {compensaciones.map((comp, idx) => (
                            <li key={idx} className="flex justify-between items-center bg-white p-2 rounded border">
                                <span>{comp.fecha} - {comp.horas} horas</span>
                                <button
                                    type="button"
                                    onClick={() => removeCompensacion(idx)}
                                    className="text-red-500 hover:text-red-700"
                                >
                                    <XCircle size={18} />
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>

                <div>
                    <label className="block text-sm font-medium mb-1">Documento de Respaldo</label>
                    <div className="border-2 border-dashed border-gray-300 p-6 rounded-lg text-center hover:bg-gray-50 cursor-pointer relative">
                        <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            onChange={(e) => setDocumento(e.target.files[0])}
                        />
                        <Upload className="mx-auto text-gray-400 mb-2" />
                        <p className="text-sm text-gray-500">
                            {documento ? documento.name : 'Click para subir imagen o PDF'}
                        </p>
                    </div>
                </div>

                <div className="pt-4">
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition disabled:bg-gray-400"
                    >
                        {loading ? 'Enviando...' : 'Enviar Solicitud'}
                    </button>
                </div>

                {message.text && (
                    <div className={`p-3 rounded text-center ${message.type === 'error' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                        {message.text}
                    </div>
                )}
            </form>
        </div>
    );

    const renderPendientesTab = () => (
        <div className="space-y-4">
            {permisosPendientes.length === 0 ? (
                <div className="text-center py-10 text-gray-500 bg-white rounded-lg shadow">
                    No hay solicitudes pendientes
                </div>
            ) : (
                permisosPendientes.map(permiso => (
                    <div key={permiso.id} className="bg-white p-5 rounded-lg shadow-md border-l-4 border-yellow-400 hover:shadow-lg transition">
                        <div className="flex justify-between items-start">
                            <div>
                                <h4 className="font-bold text-lg">{permiso.nombre} {permiso.paterno}</h4>
                                <p className="text-sm text-gray-600 mb-2">Solicitado el: {new Date(permiso.created_at).toLocaleDateString()}</p>

                                <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mt-3">
                                    <div><span className="font-semibold">Fecha Permiso:</span> {new Date(permiso.fecha_permiso).toLocaleDateString()}</div>
                                    <div><span className="font-semibold">Horas:</span> {permiso.horas_solicitadas}</div>
                                    <div className="col-span-2"><span className="font-semibold">Motivo:</span> {permiso.motivo}</div>
                                </div>

                                <div className="mt-4 bg-gray-50 p-3 rounded text-sm">
                                    <p className="font-semibold mb-1">Plan de Compensación:</p>
                                    <ul className="list-disc list-inside">
                                        {permiso.compensaciones && permiso.compensaciones.map((c, i) => (
                                            <li key={i}>{new Date(c.fecha_compensacion).toLocaleDateString()} - {c.horas_planificadas} horas</li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                            <div className="flex flex-col gap-2">
                                <a
                                    href={`http://localhost:5000${permiso.documento_respaldo}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-sm text-center hover:bg-gray-300 flex items-center justify-center gap-1"
                                >
                                    <FileText size={14} /> Ver Doc
                                </a>
                                <button
                                    onClick={() => handleAprobar(permiso.id)}
                                    className="px-3 py-1 bg-green-500 text-white rounded text-sm hover:bg-green-600"
                                >
                                    Aprobar
                                </button>
                                <button
                                    onClick={() => setSelectedPermiso(selectedPermiso === permiso.id ? null : permiso.id)}
                                    className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
                                >
                                    Rechazar
                                </button>
                            </div>
                        </div>

                        {selectedPermiso === permiso.id && (
                            <div className="mt-4 pt-4 border-t flex gap-2">
                                <input
                                    type="text"
                                    placeholder="Motivo del rechazo..."
                                    className="flex-1 p-2 border rounded"
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                />
                                <button
                                    onClick={() => handleRechazar(permiso.id)}
                                    className="bg-red-600 text-white px-4 rounded hover:bg-red-700"
                                >
                                    Confirmar Rechazo
                                </button>
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>
    );

    const renderHistorialTab = () => (
        <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-gray-500">
                    <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                        <tr>
                            <th className="px-6 py-3">Empleado</th>
                            <th className="px-6 py-3">Fecha</th>
                            <th className="px-6 py-3">Horas</th>
                            <th className="px-6 py-3">Estado</th>
                            <th className="px-6 py-3">Compensación</th>
                            <th className="px-6 py-3">Doc</th>
                        </tr>
                    </thead>
                    <tbody>
                        {historial.map(p => (
                            <tr key={p.id} className="bg-white border-b hover:bg-gray-50">
                                <td className="px-6 py-4 font-medium text-gray-900">
                                    {p.nombre} {p.paterno}
                                </td>
                                <td className="px-6 py-4">{new Date(p.fecha_permiso).toLocaleDateString()}</td>
                                <td className="px-6 py-4">{p.horas_solicitadas}</td>
                                <td className="px-6 py-4">
                                    <span className={`px-2 py-1 rounded text-xs font-bold ${p.estado === 'APROBADO' ? 'bg-green-100 text-green-800' :
                                            p.estado === 'RECHAZADO' ? 'bg-red-100 text-red-800' :
                                                'bg-yellow-100 text-yellow-800'
                                        }`}>
                                        {p.estado}
                                    </span>
                                </td>
                                <td className="px-6 py-4">
                                    {p.estado === 'APROBADO' ? (
                                        <div className="w-full bg-gray-200 rounded-full h-2.5">
                                            {/* Logic to calc progress would go here based on compensation status */}
                                            <div className="bg-blue-600 h-2.5 rounded-full" style={{ width: '0%' }}></div>
                                            <span className="text-xs text-gray-500 mt-1 block">Calculando...</span>
                                        </div>
                                    ) : '-'}
                                </td>
                                <td className="px-6 py-4">
                                    <a href={`http://localhost:5000${p.documento_respaldo}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                                        Ver
                                    </a>
                                </td>
                            </tr>
                        ))}
                        {historial.length === 0 && (
                            <tr>
                                <td colSpan="6" className="px-6 py-4 text-center">No hay registros</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );

    return (
        <div className="max-w-4xl mx-auto my-8">
            <h2 className="text-3xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Calendar className="text-blue-600" />
                Módulo de Permisos
            </h2>

            <div className="grid grid-cols-3 mb-6 bg-white rounded-lg p-1 shadow">
                <button
                    onClick={() => setActiveTab('solicitar')}
                    className={`py-3 rounded-md font-medium transition ${activeTab === 'solicitar' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                    Solicitar
                </button>
                <button
                    onClick={() => setActiveTab('pendientes')}
                    className={`py-3 rounded-md font-medium transition ${activeTab === 'pendientes' ? 'bg-yellow-100 text-yellow-700' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                    Pendientes {permisosPendientes.length > 0 && `(${permisosPendientes.length})`}
                </button>
                <button
                    onClick={() => setActiveTab('historial')}
                    className={`py-3 rounded-md font-medium transition ${activeTab === 'historial' ? 'bg-green-100 text-green-700' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                    Historial
                </button>
            </div>

            {loading && (
                <div className="text-center py-4">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                </div>
            )}

            <div className="min-h-[400px]">
                {activeTab === 'solicitar' && renderRequestTab()}
                {activeTab === 'pendientes' && renderPendientesTab()}
                {activeTab === 'historial' && renderHistorialTab()}
            </div>
        </div>
    );
};

export default PermisosModule;

import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import { obtenerAlertas, justificarAlerta, obtenerPermisos } from '../api';

const AlertasMarcaje = () => {
    const [alertas, setAlertas] = useState([]);
    const [loading, setLoading] = useState(false);
    const [selectedAlerta, setSelectedAlerta] = useState(null);
    const [permisosDisponibles, setPermisosDisponibles] = useState([]);
    const [selectedPermiso, setSelectedPermiso] = useState('');
    const [message, setMessage] = useState('');

    useEffect(() => {
        loadAlertas();
    }, []);

    const loadAlertas = async () => {
        setLoading(true);
        try {
            const res = await obtenerAlertas({ estado: 'PENDIENTE' });
            setAlertas(res.data.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleJustificarClick = async (alerta) => {
        setSelectedAlerta(alerta);
        setSelectedPermiso('');
        // Fetch approved permissions for this person
        try {
            const res = await obtenerPermisos({
                persona_id: alerta.persona_id,
                estado: 'APROBADO',
                // Ideally we filter by date or check if any valid permission covers this
            });
            setPermisosDisponibles(res.data.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleConfirmJustificar = async () => {
        if (!selectedPermiso) return;
        setLoading(true);
        try {
            await justificarAlerta(selectedAlerta.id, selectedPermiso);
            setMessage('Alerta justificada exitosamente');
            setSelectedAlerta(null);
            loadAlertas();
        } catch (err) {
            setMessage('Error al justificar alerta');
        } finally {
            setLoading(false);
            setTimeout(() => setMessage(''), 3000);
        }
    };

    return (
        <div className="max-w-4xl mx-auto my-8 p-6 bg-white rounded-lg shadow">
            <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-red-600">
                <AlertTriangle />
                Alertas de Marcajes Faltantes
            </h2>

            {message && (
                <div className="mb-4 p-3 bg-green-100 text-green-700 rounded">
                    {message}
                </div>
            )}

            {loading && <div className="text-center py-4">Cargando...</div>}

            <div className="space-y-4">
                {alertas.length === 0 && !loading ? (
                    <p className="text-gray-500 text-center py-8">No hay alertas pendientes</p>
                ) : (
                    alertas.map(alerta => (
                        <div key={alerta.id} className="border-l-4 border-red-500 bg-gray-50 p-4 rounded flex justify-between items-center hover:bg-white hover:shadow transition">
                            <div>
                                <h4 className="font-bold text-lg">{alerta.nombre} {alerta.paterno}</h4>
                                <div className="text-sm text-gray-600 flex gap-4 mt-1">
                                    <span className="flex items-center gap-1"><Clock size={14} /> {new Date(alerta.fecha).toLocaleDateString()}</span>
                                    <span className="font-semibold text-red-600">{alerta.turno_faltante.replace('_', ' ')}</span>
                                </div>
                            </div>

                            <button
                                onClick={() => handleJustificarClick(alerta)}
                                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium"
                            >
                                Justificar
                            </button>
                        </div>
                    ))
                )}
            </div>

            {/* Modal de Justificación */}
            {selectedAlerta && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg p-6 max-w-md w-full">
                        <h3 className="text-xl font-bold mb-4">Justificar Falta</h3>
                        <p className="mb-4 text-sm text-gray-600">
                            Empleado: <strong>{selectedAlerta.nombre} {selectedAlerta.paterno}</strong><br />
                            Falta: {selectedAlerta.turno_faltante} ({new Date(selectedAlerta.fecha).toLocaleDateString()})
                        </p>

                        <div className="mb-4">
                            <label className="block text-sm font-medium mb-2">Seleccionar Permiso Aprobado</label>
                            <select
                                className="w-full p-2 border rounded"
                                value={selectedPermiso}
                                onChange={(e) => setSelectedPermiso(e.target.value)}
                            >
                                <option value="">-- Seleccionar --</option>
                                {permisosDisponibles.map(p => (
                                    <option key={p.id} value={p.id}>
                                        {new Date(p.fecha_permiso).toLocaleDateString()} - {p.motivo.substring(0, 30)}...
                                    </option>
                                ))}
                            </select>
                            {permisosDisponibles.length === 0 && (
                                <p className="text-xs text-red-500 mt-1">No hay permisos aprobados disponibles para este empleado</p>
                            )}
                        </div>

                        <div className="flex justify-end gap-2">
                            <button
                                onClick={() => setSelectedAlerta(null)}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleConfirmJustificar}
                                disabled={!selectedPermiso}
                                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-400"
                            >
                                Confirmar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AlertasMarcaje;

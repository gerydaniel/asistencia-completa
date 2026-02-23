import React, { useState } from 'react';
import { Search, Calendar, ChevronDown, ChevronRight, Download } from 'lucide-react';
import { obtenerReporteEmpleado } from '../api';
import * as XLSX from 'xlsx';

const DetalleEmpleado = () => {
    const [cedula, setCedula] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [expandedDays, setExpandedDays] = useState({});

    const handleSearch = async (e) => {
        e.preventDefault();
        if (!cedula || !startDate || !endDate) {
            setError('Todos los campos son requeridos');
            return;
        }

        setLoading(true);
        setError('');
        setData(null);

        try {
            // Need to find person ID first or search by cedula directly.
            // The API expects persona_id. 
            // NOTE: In a real app we typically search person first to get ID.
            // For simplicity, let's assume we can pass cedula and backend handles it 
            // OR we search person first. 
            // My helper in PermisosModule does search. Let's do a quick search here too.
            // Actually, backend /api/personas/:cedula exists.

            // Let's rely on a helper to get ID from cedula (or modify backend to accept cedula)
            // But let's assume valid ID is needed. 

            // Step 1: Get Person ID
            const api = require('../api').default; // Dynamic import to avoid circular dep issues if any
            const personRes = await api.get(`/personas/${cedula}`);
            const personId = personRes.data.id;

            // Step 2: Get Report
            const res = await obtenerReporteEmpleado({
                persona_id: personId,
                from: startDate,
                to: endDate
            });
            setData(res.data);
        } catch (err) {
            console.error(err);
            setError(err.response?.data?.message || 'Error al generar reporte. Verifique la cédula.');
        } finally {
            setLoading(false);
        }
    };

    const toggleDay = (date) => {
        setExpandedDays(prev => ({
            ...prev,
            [date]: !prev[date]
        }));
    };

    const exportToExcel = () => {
        if (!data) return;

        const rows = [];
        data.detalle_por_dia.forEach(day => {
            day.marcados.forEach(mark => {
                rows.push({
                    Fecha: day.fecha,
                    Empleado: data.empleado.nombre,
                    Tipo: mark.tipo,
                    Hora: mark.hora,
                    'Atraso (min)': mark.atraso_minutos,
                    Validado: mark.validado ? 'SI' : 'NO'
                });
            });
        });

        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Detalle");
        XLSX.writeFile(wb, `Reporte_Detalle_${data.empleado.cedula}.xlsx`);
    };

    return (
        <div className="bg-white p-6 rounded-lg shadow-lg">
            <h3 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Search className="text-purple-600" />
                Reporte Detallado por Empleado
            </h3>

            <form onSubmit={handleSearch} className="flex flex-wrap gap-4 items-end mb-8 bg-gray-50 p-4 rounded-lg">
                <div className="flex-1 min-w-[200px]">
                    <label className="block text-sm font-medium mb-1">Cédula Empleado</label>
                    <input
                        type="text"
                        value={cedula}
                        onChange={(e) => setCedula(e.target.value)}
                        className="w-full p-2 border rounded"
                        placeholder="Ingrese Cédula"
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium mb-1">Desde</label>
                    <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="p-2 border rounded"
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium mb-1">Hasta</label>
                    <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="p-2 border rounded"
                    />
                </div>
                <button
                    type="submit"
                    disabled={loading}
                    className="bg-purple-600 text-white px-6 py-2 rounded hover:bg-purple-700 disabled:bg-gray-400"
                >
                    {loading ? 'Generando...' : 'Generar Reporte'}
                </button>
            </form>

            {error && (
                <div className="mb-6 p-4 bg-red-100 text-red-700 rounded border border-red-200">
                    {error}
                </div>
            )}

            {data && (
                <div className="animate-fade-in-up">
                    <div className="flex justify-between items-start mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-800">{data.empleado.nombre}</h2>
                            <p className="text-gray-600">
                                C.I.: {data.empleado.cedula} | Período: {data.periodo.desde} al {data.periodo.hasta}
                            </p>
                        </div>
                        <button
                            onClick={exportToExcel}
                            className="flex items-center gap-2 text-green-600 hover:text-green-700 font-medium"
                        >
                            <Download size={20} /> Exportar Excel
                        </button>
                    </div>

                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                        <div className="bg-red-50 p-4 rounded-lg border border-red-100">
                            <div className="text-red-800 text-sm font-semibold">Días con Retraso</div>
                            <div className="text-2xl font-bold text-red-900">{data.resumen.dias_con_retraso}</div>
                        </div>
                        <div className="bg-orange-50 p-4 rounded-lg border border-orange-100">
                            <div className="text-orange-800 text-sm font-semibold">Total Minutos</div>
                            <div className="text-2xl font-bold text-orange-900">{data.resumen.total_minutos_retraso} min</div>
                        </div>
                        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                            <div className="text-blue-800 text-sm font-semibold">Permisos (Hrs)</div>
                            <div className="text-2xl font-bold text-blue-900">{data.resumen.horas_permiso_aprobadas}</div>
                        </div>
                        <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                            <div className="text-gray-800 text-sm font-semibold">Pendiente Compensar</div>
                            <div className="text-2xl font-bold text-gray-900">{data.resumen.horas_pendiente_compensar}</div>
                        </div>
                    </div>

                    {/* Daily Detail */}
                    <div className="space-y-4">
                        {data.detalle_por_dia.map((day, idx) => {
                            const hasDelay = day.marcados.some(m => m.atraso_minutos > 0);
                            const hasPermission = !!day.permiso;
                            const isExpanded = expandedDays[day.fecha];

                            return (
                                <div key={idx} className={`border rounded-lg transition ${hasDelay ? 'border-l-4 border-l-yellow-400' : 'border-l-4 border-l-green-500'}`}>
                                    <div
                                        className="p-4 flex justify-between items-center cursor-pointer bg-white hover:bg-gray-50 rounded-t-lg"
                                        onClick={() => toggleDay(day.fecha)}
                                    >
                                        <div className="flex items-center gap-4">
                                            <button className="text-gray-400">
                                                {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                                            </button>
                                            <span className="font-bold text-lg">{new Date(day.fecha).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                            {hasPermission && (
                                                <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full font-bold">
                                                    Permiso: {day.permiso.horas}h
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-4">
                                            {hasDelay && (
                                                <span className="text-red-600 font-bold text-sm">
                                                    +{day.marcados.reduce((acc, m) => acc + m.atraso_minutos, 0)} min atraso
                                                </span>
                                            )}
                                            <span className="text-sm text-gray-500">{day.marcados.length} marcas</span>
                                        </div>
                                    </div>

                                    {isExpanded && (
                                        <div className="p-4 bg-gray-50 border-t">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div className="bg-white p-4 rounded shadow-sm">
                                                    <h4 className="font-semibold mb-3 text-sm text-gray-500 uppercase">Marcaciones</h4>
                                                    <div className="space-y-2">
                                                        {day.marcados.map((mark, i) => (
                                                            <div key={i} className="flex justify-between items-center text-sm border-b pb-1 last:border-0">
                                                                <span className="text-gray-700 w-1/3">{mark.tipo.replace('_', ' ')}</span>
                                                                <span className="font-bold w-1/3 text-center">{mark.hora}</span>
                                                                <span className={`w-1/3 text-right font-bold ${mark.atraso_minutos > 0 ? 'text-red-500' : 'text-green-500'}`}>
                                                                    {mark.atraso_minutos > 0 ? `+${mark.atraso_minutos} min` : 'OK'}
                                                                </span>
                                                            </div>
                                                        ))}
                                                        {day.marcados.length === 0 && <p className="text-gray-500 italic">Sin marcas</p>}
                                                    </div>
                                                </div>

                                                {day.permiso && (
                                                    <div className="bg-blue-50 p-4 rounded shadow-sm border border-blue-100">
                                                        <h4 className="font-semibold mb-3 text-sm text-blue-600 uppercase">Detalle Permiso</h4>
                                                        <div className="space-y-2 text-sm">
                                                            <div className="flex justify-between">
                                                                <span>Horas:</span>
                                                                <span className="font-bold">{day.permiso.horas}</span>
                                                            </div>
                                                            <div className="flex justify-between">
                                                                <span>Estado:</span>
                                                                <span className="font-bold">{day.permiso.estado}</span>
                                                            </div>
                                                            <div className="flex justify-between">
                                                                <span>Compensación:</span>
                                                                <span className={`font-bold ${day.permiso.compensado ? 'text-green-600' : 'text-orange-600'}`}>
                                                                    {day.permiso.compensado ? 'Completada' : 'Pendiente'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

export default DetalleEmpleado;

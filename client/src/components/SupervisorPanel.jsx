import React, { useEffect, useState } from 'react';
import { obtenerReportes, obtenerResumen, exportarCSV, obtenerResumenPermisos } from '../api';
import { ShieldCheck, AlertTriangle, Clock, Download, FileText, Search, RefreshCw, LogOut, LayoutDashboard, User, Calendar, Bell } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Login from './Login';
import PermisosModule from './PermisosModule';
import AlertasMarcaje from './AlertasMarcaje';
import DetalleEmpleado from './DetalleEmpleado';

const SupervisorPanel = () => {
    // Authentication
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    // UI State
    const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, employee, permissions, alerts

    // Report Data State
    const [reportes, setReportes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const pageSize = 50;

    // Filters
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [turnoFilter, setTurnoFilter] = useState('TODOS');
    const [searchTerm, setSearchTerm] = useState('');
    const [soloAtrasos, setSoloAtrasos] = useState(false);

    // Metrics
    const [stats, setStats] = useState({
        total_registros: 0,
        puntuales: 0,
        atrasados: 0,
        top_atrasos: []
    });
    const [permisosStats, setPermisosStats] = useState({
        total_permisos_aprobados: 0,
        permisos_pendientes: 0
    });

    useEffect(() => {
        if (isAuthenticated && activeTab === 'dashboard') {
            cargarDatos();
        }
    }, [currentPage, startDate, endDate, turnoFilter, searchTerm, soloAtrasos, isAuthenticated, activeTab]);

    // Show login if not authenticated
    if (!isAuthenticated) {
        return <Login onLogin={setIsAuthenticated} requiredRole="admin" />;
    }

    const cargarDatos = async () => {
        setLoading(true);
        setError(null);
        try {
            // Build filter params
            const params = {
                page: currentPage,
                pageSize: pageSize
            };

            if (startDate) params.from = startDate;
            if (endDate) params.to = endDate;
            if (searchTerm && searchTerm.length >= 2) {
                params.cedula = searchTerm;
            }
            if (turnoFilter !== 'TODOS') {
                params.turno = turnoFilter;
            }
            if (soloAtrasos) {
                params.soloAtrasos = '1';
            }

            // Get paginated reports
            const reportesRes = await obtenerReportes(params);

            // Process data
            const data = reportesRes.data.data.map(r => ({
                ...r,
                fechaObj: new Date(r.fecha_registro),
                atraso: r.atraso_minutos || 0
            }));

            setReportes(data);
            setTotalCount(reportesRes.data.total_count);
            setTotalPages(reportesRes.data.total_pages);

            // Get summary metrics (without pagination)
            const summaryParams = {};
            if (startDate) summaryParams.from = startDate;
            if (endDate) summaryParams.to = endDate;

            const summaryRes = await obtenerResumen(summaryParams);
            setStats(summaryRes.data);

            const permRes = await obtenerResumenPermisos(summaryParams);
            setPermisosStats(permRes.data);

        } catch (error) {
            console.error("Error al cargar datos:", error);
            setError(error.response?.data?.message || "Error al cargar los datos");
        } finally {
            setLoading(false);
        }
    };

    const handleExportExcel = () => {
        const dataToExport = reportes.map(r => ({
            Fecha: r.fechaObj.toLocaleDateString(),
            Hora: r.fechaObj.toLocaleTimeString(),
            Nombre: `${r.nombre} ${r.paterno} ${r.materno || ''}`,
            Cedula: r.cedula,
            Consultoria: r.consultoria || '',
            Tipo: r.tipo_registro,
            'Atraso (min)': r.atraso,
            Validado: r.validado ? 'SI' : 'NO',
            Origen: r.origen || 'AUTOMATICO'
        }));

        const ws = XLSX.utils.json_to_sheet(dataToExport);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Asistencia");
        XLSX.writeFile(wb, `Reporte_Asistencia_${Date.now()}.xlsx`);
    };

    const handleExportPDF = () => {
        const doc = new jsPDF();

        // Title
        doc.setFontSize(16);
        doc.text("Reporte de Asistencia", 14, 15);

        // Date range if applicable
        if (startDate || endDate) {
            doc.setFontSize(10);
            const dateRange = `Período: ${startDate || 'Inicio'} - ${endDate || 'Fin'}`;
            doc.text(dateRange, 14, 22);
        }

        // Table
        const tableColumn = ["Fecha", "Hora", "Funcionario", "Cédula", "Tipo", "Atraso (min)", "Estado"];
        const tableRows = [];

        reportes.forEach(r => {
            const data = [
                r.fechaObj.toLocaleDateString(),
                r.fechaObj.toLocaleTimeString(),
                `${r.nombre} ${r.paterno}`,
                r.cedula,
                r.tipo_registro?.replace('_', ' '),
                r.atraso,
                r.validado ? 'Validado' : 'Revisión'
            ];
            tableRows.push(data);
        });

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: startDate || endDate ? 28 : 22,
            styles: { fontSize: 8 },
            headStyles: { fillColor: [124, 58, 237] } // Purple
        });

        doc.save(`Reporte_Asistencia_${Date.now()}.pdf`);
    };

    const handleExportCSV = async () => {
        try {
            const params = {};
            if (startDate) params.from = startDate;
            if (endDate) params.to = endDate;

            const response = await exportarCSV(params);

            // Create download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Reporte_${Date.now()}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error("Error al exportar CSV:", error);
            alert("Error al exportar CSV");
        }
    };

    const handleResetFilters = () => {
        setStartDate('');
        setEndDate('');
        setTurnoFilter('TODOS');
        setSearchTerm('');
        setSoloAtrasos(false);
        setCurrentPage(1);
    };

    const handleLogout = () => {
        setIsAuthenticated(false);
        setReportes([]);
        setStats({ total_registros: 0, puntuales: 0, atrasados: 0, top_atrasos: [] });
    };

    const renderDashboard = () => (
        <div className="space-y-6 animate-fade-in-up">
            {/* Metricas Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-blue-50 p-6 rounded-xl border border-blue-100 shadow-sm">
                    <h3 className="text-blue-800 font-semibold mb-1">Total Registros</h3>
                    <p className="text-3xl font-bold text-blue-900">{stats.total_registros}</p>
                </div>
                <div className="bg-green-50 p-6 rounded-xl border border-green-100 shadow-sm">
                    <h3 className="text-green-800 font-semibold mb-1">Puntuales</h3>
                    <p className="text-3xl font-bold text-green-900">{stats.puntuales}</p>
                </div>
                <div className="bg-orange-50 p-6 rounded-xl border border-orange-100 shadow-sm">
                    <h3 className="text-orange-800 font-semibold mb-1">Con Atraso</h3>
                    <p className="text-3xl font-bold text-orange-900">{stats.atrasados}</p>
                </div>
                <div
                    className="bg-purple-50 p-6 rounded-xl border border-purple-100 shadow-sm cursor-pointer hover:bg-purple-100 transition"
                    onClick={() => setActiveTab('permissions')}
                >
                    <h3 className="text-purple-800 font-semibold mb-1">Permisos Pendientes</h3>
                    <p className="text-3xl font-bold text-purple-900">{permisosStats.permisos_pendientes || 0}</p>
                </div>
            </div>

            {/* Filtros */}
            <div className="bg-white p-6 rounded-2xl shadow-lg space-y-4">
                <div className="flex flex-wrap gap-4 items-end">
                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Buscar (Nombre o Cédula)
                        </label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                placeholder="Min: 2 caracteres..."
                                className="w-full pl-10 pr-4 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-purple-500"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Desde</label>
                        <input
                            type="date"
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                            className="border rounded-lg px-3 py-2"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Hasta</label>
                        <input
                            type="date"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                            className="border rounded-lg px-3 py-2"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Turno</label>
                        <select
                            value={turnoFilter}
                            onChange={e => setTurnoFilter(e.target.value)}
                            className="border rounded-lg px-3 py-2 bg-white"
                        >
                            <option value="TODOS">Todos</option>
                            <option value="MANANA">Mañana</option>
                            <option value="TARDE">Tarde</option>
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            id="soloAtrasos"
                            checked={soloAtrasos}
                            onChange={e => setSoloAtrasos(e.target.checked)}
                            className="w-4 h-4"
                        />
                        <label htmlFor="soloAtrasos" className="text-sm font-medium text-gray-700">
                            Solo Atrasos
                        </label>
                    </div>
                    <button
                        onClick={handleResetFilters}
                        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
                    >
                        Limpiar
                    </button>
                    <div className="flex gap-2">
                        <button
                            onClick={handleExportExcel}
                            className="p-2 bg-green-600 text-white rounded hover:bg-green-700"
                            title="Exportar Excel"
                        >
                            <FileText size={18} />
                        </button>
                        <button
                            onClick={handleExportPDF}
                            className="p-2 bg-red-600 text-white rounded hover:bg-red-700"
                            title="Exportar PDF"
                        >
                            <Download size={18} />
                        </button>
                        <button
                            onClick={handleExportCSV}
                            className="p-2 bg-orange-600 text-white rounded hover:bg-orange-700"
                            title="Exportar CSV"
                        >
                            <Download size={18} />
                        </button>
                    </div>
                </div>

                {/* Pagination Info */}
                <div className="text-sm text-gray-600">
                    Mostrando {reportes.length} de {totalCount} registros (Página {currentPage} de {totalPages})
                </div>
            </div>

            {/* Error Message */}
            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                    {error}
                </div>
            )}

            {/* Tabla */}
            {loading ? (
                <div className="text-center py-10">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
                    <p className="mt-2 text-gray-600">Cargando datos...</p>
                </div>
            ) : reportes.length === 0 ? (
                <div className="bg-white rounded-2xl shadow-lg p-10 text-center">
                    <p className="text-gray-500 text-lg">No se encontraron registros con los filtros aplicados</p>
                </div>
            ) : (
                <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-gray-50 border-b">
                                <tr>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Fecha/Hora</th>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Funcionario</th>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Cédula</th>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Consultoría</th>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Tipo</th>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Atraso</th>
                                    <th className="p-4 text-sm font-semibold text-gray-600">Estado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {reportes.map((item) => (
                                    <tr key={item.id} className="hover:bg-gray-50 transition">
                                        <td className="p-4">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-gray-800">
                                                    {item.fechaObj.toLocaleDateString()}
                                                </span>
                                                <span className="text-xs text-gray-500">
                                                    {item.fechaObj.toLocaleTimeString()}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-gray-800">
                                            {item.nombre} {item.paterno}
                                        </td>
                                        <td className="p-4 font-mono text-sm text-gray-600">{item.cedula}</td>
                                        <td className="p-4 text-sm text-gray-600">{item.consultoria || '-'}</td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded text-xs font-bold
                                                ${item.tipo_registro?.includes('ENTRADA') ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'}
                                            `}>
                                                {item.tipo_registro?.replace('_', ' ')}
                                            </span>
                                        </td>
                                        <td className="p-4">
                                            {item.atraso > 0 ? (
                                                <span className="text-red-600 font-bold bg-red-50 px-2 py-1 rounded flex items-center gap-1 w-fit">
                                                    <Clock size={14} /> {item.atraso} min
                                                </span>
                                            ) : (
                                                <span className="text-green-600 font-bold text-sm">A tiempo</span>
                                            )}
                                        </td>
                                        <td className="p-4">
                                            {item.validado ?
                                                <span className="text-green-600 bg-green-50 px-2 py-1 rounded text-xs">
                                                    Validado
                                                </span> :
                                                <span className="text-red-600 bg-red-50 px-2 py-1 rounded text-xs flex items-center gap-1">
                                                    <AlertTriangle size={12} /> Revisión
                                                </span>
                                            }
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <div className="flex justify-center items-center gap-2 p-4 border-t">
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-4 py-2 bg-purple-600 text-white rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-purple-700 transition"
                            >
                                Anterior
                            </button>
                            <span className="text-gray-700">
                                Página {currentPage} de {totalPages}
                            </span>
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="px-4 py-2 bg-purple-600 text-white rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-purple-700 transition"
                            >
                                Siguiente
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Top Atrasos */}
            {stats.top_atrasos && stats.top_atrasos.length > 0 && (
                <div className="bg-white p-6 rounded-2xl shadow-lg">
                    <h3 className="text-lg font-bold text-red-800 mb-4 flex items-center gap-2">
                        <AlertTriangle /> Funcionarios con Mayor Tiempo de Atraso
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                        {stats.top_atrasos.map((p, idx) => (
                            <div key={idx} className="bg-red-50 p-4 rounded-xl border border-red-100">
                                <div className="flex justify-between items-start">
                                    <h4 className="font-bold text-gray-900">#{idx + 1} {p.nombre}</h4>
                                    <span className="bg-red-200 text-red-900 text-xs px-2 py-1 rounded-full font-bold">
                                        {p.total_minutos} min
                                    </span>
                                </div>
                                <p className="text-sm text-gray-600 mt-1">Cédula: {p.cedula}</p>
                                <p className="text-xs text-gray-500">{p.veces} llegadas tarde</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div className="max-w-7xl mx-auto p-4 space-y-6">
            {/* Header */}
            <div className="bg-white p-6 rounded-2xl shadow-lg flex flex-col md:flex-row justify-between items-center gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <ShieldCheck className="text-purple-600" /> Panel de Supervisión
                </h2>

                <div className="flex gap-2 min-w-max">
                    <button
                        onClick={() => cargarDatos()}
                        className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
                    >
                        <RefreshCw size={18} />
                    </button>
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2 bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition"
                    >
                        <LogOut size={18} /> Cerrar Sesión
                    </button>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex space-x-1 bg-gray-200 p-1 rounded-lg overflow-x-auto">
                <button
                    onClick={() => setActiveTab('dashboard')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition whitespace-nowrap ${activeTab === 'dashboard' ? 'bg-white text-purple-700 shadow' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                    <LayoutDashboard size={18} /> Dashboard General
                </button>
                <button
                    onClick={() => setActiveTab('employee')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition whitespace-nowrap ${activeTab === 'employee' ? 'bg-white text-purple-700 shadow' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                    <User size={18} /> Detalle por Empleado
                </button>
                <button
                    onClick={() => setActiveTab('permissions')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition whitespace-nowrap ${activeTab === 'permissions' ? 'bg-white text-purple-700 shadow' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                    <Calendar size={18} /> Gestión Permisos
                </button>
                <button
                    onClick={() => setActiveTab('alerts')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition whitespace-nowrap ${activeTab === 'alerts' ? 'bg-white text-purple-700 shadow' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                    <Bell size={18} /> Alertas Faltas
                </button>
            </div>

            {/* Content Area */}
            <div className="min-h-[500px] mt-6">
                {activeTab === 'dashboard' && renderDashboard()}
                {activeTab === 'employee' && <DetalleEmpleado />}
                {activeTab === 'permissions' && <PermisosModule />}
                {activeTab === 'alerts' && <AlertasMarcaje />}
            </div>
        </div>
    );
};

export default SupervisorPanel;

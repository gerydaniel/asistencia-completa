import React, { useState } from 'react';
import CameraCapture from './CameraCapture';
import { enrolarPersona, obtenerPersona } from '../api';
import { UserPlus, AlertCircle, CheckCircle, Search, LogOut } from 'lucide-react';
import * as faceapi from 'face-api.js';
import Login from './Login';

const EnrollmentForm = () => {
    // Authentication
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    
    // Form state
    const [cedula, setCedula] = useState('');
    const [persona, setPersona] = useState(null);
    const [foto, setFoto] = useState(null);
    const [descriptor, setDescriptor] = useState(null);
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState(null);
    const [message, setMessage] = useState('');

    // Show login if not authenticated
    if (!isAuthenticated) {
        return <Login onLogin={setIsAuthenticated} requiredRole="supervisor" />;
    }

    const buscarPersona = async () => {
        if (!cedula) return;
        setLoading(true);
        try {
            const res = await obtenerPersona(cedula);
            setPersona(res.data);
            setMessage('');
            setStatus(null);
        } catch (err) {
            setPersona(null);
            setStatus('error');
            setMessage('Funcionario no encontrado en la base de datos.');
        } finally {
            setLoading(false);
        }
    };

    const handleCapture = async (imgSrc) => {
        setFoto(imgSrc);
        if (imgSrc) {
            try {
                const img = await faceapi.fetchImage(imgSrc);
                const detections = await faceapi.detectSingleFace(img, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks().withFaceDescriptor();
                if (detections) {
                    setDescriptor(Array.from(detections.descriptor));
                    setStatus('success');
                    setMessage('Rostro detectado correctamente');
                } else {
                    setDescriptor(null);
                    setStatus('error');
                    setMessage('No se detectó ningún rostro. Intente nuevamente.');
                }
            } catch (error) {
                console.error('Error al procesar rostro:', error);
                setStatus('error');
                setMessage('Error al procesar la imagen');
            }
        }
    };

    const handleEnroll = async () => {
        if (!persona || !foto || !descriptor) {
            setStatus('error');
            setMessage('Complete todos los pasos antes de enrolar');
            return;
        }

        setLoading(true);
        try {
            const blob = await fetch(foto).then(r => r.blob());
            const formData = new FormData();
            formData.append('foto', blob, 'enrollment.jpg');
            formData.append('cedula', persona.cedula);
            formData.append('faceDescriptor', JSON.stringify(descriptor));

            const res = await enrolarPersona(formData);
            setStatus('success');
            setMessage('¡Enrolamiento completado exitosamente!');
            
            // Reset form
            setTimeout(() => {
                setCedula('');
                setPersona(null);
                setFoto(null);
                setDescriptor(null);
                setStatus(null);
                setMessage('');
            }, 3000);
        } catch (error) {
            setStatus('error');
            setMessage(error.response?.data?.message || 'Error al enrolar funcionario');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        setIsAuthenticated(false);
        setCedula('');
        setPersona(null);
        setFoto(null);
        setDescriptor(null);
        setStatus(null);
        setMessage('');
    };

    return (
        <div className="max-w-4xl mx-auto p-6 space-y-6">
            {/* Header with Logout */}
            <div className="bg-white p-6 rounded-2xl shadow-lg flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <UserPlus className="w-8 h-8 text-purple-600" />
                    <h2 className="text-2xl font-bold text-gray-800">Enrolamiento Biométrico</h2>
                </div>
                <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
                >
                    <LogOut size={18} />
                    Cerrar Sesión
                </button>
            </div>

            {/* Search Person */}
            <div className="bg-white p-6 rounded-2xl shadow-lg">
                <h3 className="text-lg font-semibold mb-4">1. Buscar Funcionario</h3>
                <div className="flex gap-3">
                    <input
                        type="text"
                        value={cedula}
                        onChange={(e) => setCedula(e.target.value)}
                        placeholder="Ingrese número de cédula"
                        className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                        onKeyPress={(e) => e.key === 'Enter' && buscarPersona()}
                    />
                    <button
                        onClick={buscarPersona}
                        disabled={loading || !cedula}
                        className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition flex items-center gap-2"
                    >
                        <Search size={20} />
                        Buscar
                    </button>
                </div>

                {persona && (
                    <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                        <p className="font-semibold text-green-800">
                            {persona.nombre} {persona.paterno} {persona.materno}
                        </p>
                        <p className="text-sm text-green-600">Cédula: {persona.cedula}</p>
                        {persona.consultoria && (
                            <p className="text-sm text-green-600">Consultoría: {persona.consultoria}</p>
                        )}
                    </div>
                )}
            </div>

            {/* Camera Capture */}
            {persona && (
                <div className="bg-white p-6 rounded-2xl shadow-lg">
                    <h3 className="text-lg font-semibold mb-4">2. Capturar Foto de Referencia</h3>
                    <CameraCapture onCapture={handleCapture} />
                    {foto && (
                        <div className="mt-4">
                            <img src={foto} alt="Captured" className="w-full max-w-md mx-auto rounded-lg border-4 border-purple-200" />
                        </div>
                    )}
                </div>
            )}

            {/* Enroll Button */}
            {persona && foto && descriptor && (
                <div className="bg-white p-6 rounded-2xl shadow-lg">
                    <button
                        onClick={handleEnroll}
                        disabled={loading}
                        className="w-full py-4 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition font-semibold text-lg"
                    >
                        {loading ? 'Procesando...' : 'Completar Enrolamiento'}
                    </button>
                </div>
            )}

            {/* Status Messages */}
            {message && (
                <div className={`p-4 rounded-lg flex items-center gap-3 ${
                    status === 'success' ? 'bg-green-50 border border-green-200 text-green-800' : 
                    'bg-red-50 border border-red-200 text-red-800'
                }`}>
                    {status === 'success' ? <CheckCircle size={24} /> : <AlertCircle size={24} />}
                    <p className="font-medium">{message}</p>
                </div>
            )}
        </div>
    );
};

export default EnrollmentForm;

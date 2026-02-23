import React, { useState } from 'react';
import CameraCapture from './CameraCapture';
import { registrarAsistencia } from '../api';
import { UserCheck, AlertCircle, CheckCircle } from 'lucide-react';
import * as faceapi from 'face-api.js';

const AsistenciaForm = () => {
    const [cedula, setCedula] = useState('');
    const [foto, setFoto] = useState(null);
    const [descriptor, setDescriptor] = useState(null);
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState(null); // success, error
    const [message, setMessage] = useState('');
    const [persona, setPersona] = useState(null);

    const [dailyMarks, setDailyMarks] = useState(null);
    const [expectedSchedules, setExpectedSchedules] = useState(null);

    const handleCapture = async (imgSrc) => {
        setFoto(imgSrc);
        if (imgSrc) {
            try {
                const img = await faceapi.fetchImage(imgSrc);
                const detections = await faceapi.detectSingleFace(img, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks().withFaceDescriptor();
                if (detections) {
                    setDescriptor(detections.descriptor);
                }
            } catch (err) {
                console.error(err);
            }
        }
    };

    const dataURLtoFile = (dataurl, filename) => {
        let arr = dataurl.split(','), mime = arr[0].match(/:(.*?);/)[1],
            bstr = atob(arr[1]), n = bstr.length, u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new File([u8arr], filename, { type: mime });
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!cedula || !foto) {
            setStatus('error');
            setMessage('Debe ingresar la cédula y tomar una fotografía.');
            return;
        }

        setLoading(true);
        setStatus(null);
        setPersona(null);
        setDailyMarks(null);

        try {
            const file = dataURLtoFile(foto, `capture_${Date.now()}.jpg`);
            const formData = new FormData();
            formData.append('cedula', cedula);
            formData.append('foto', file);
            if (descriptor) {
                formData.append('faceDescriptor', JSON.stringify(Array.from(descriptor)));
            }

            const response = await registrarAsistencia(formData);

            setStatus('success');
            const { atraso, mensaje_tiempo, daily_marks, expected_schedules } = response.data;
            setMessage(`Asistencia registrada. ${mensaje_tiempo || ''}`);
            setPersona(response.data.persona);
            setDailyMarks(daily_marks);
            setExpectedSchedules(expected_schedules);

            // Limpiar formulario despues de unos segundos
            setTimeout(() => {
                setCedula('');
                setFoto(null);
                setDescriptor(null);
                setStatus(null);
                setMessage('');
                setPersona(null);
                setDailyMarks(null);
            }, 8000);

        } catch (error) {
            setStatus('error');
            if (error.response) {
                setMessage(error.response.data.message || error.response.data.error || 'Error desconocido');
            } else {
                setMessage('Error al registrar asistencia. Intente nuevamente.');
            }
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const renderShiftCard = (title, type) => {
        const mark = dailyMarks ? dailyMarks[type] : null;
        const schedule = expectedSchedules ? expectedSchedules[type] : null;

        let bgColor = 'bg-gray-100';
        let borderColor = 'border-gray-200';
        let textColor = 'text-gray-500';
        let statusIcon = null;

        if (mark) {
            if (mark.atraso_minutos > 0) {
                bgColor = 'bg-yellow-50';
                borderColor = 'border-yellow-200';
                textColor = 'text-yellow-700';
                statusIcon = '⚠️';
            } else {
                bgColor = 'bg-green-50';
                borderColor = 'border-green-200';
                textColor = 'text-green-700';
                statusIcon = '✅';
            }
        }

        return (
            <div className={`p-3 rounded-lg border ${borderColor} ${bgColor} flex flex-col items-center justify-center text-center shadow-sm`}>
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{title}</span>
                {mark ? (
                    <>
                        <span className={`text-lg font-bold ${textColor}`}>{mark.hora}</span>
                        {mark.atraso_minutos > 0 && (
                            <span className="text-xs text-red-500 font-semibold">+{mark.atraso_minutos} min</span>
                        )}
                        <span className="text-xl mt-1">{statusIcon}</span>
                    </>
                ) : (
                    <>
                        <span className="text-sm font-medium text-gray-400">--:--</span>
                        <span className="text-xs text-gray-400 mt-1">Esperado: {schedule?.esperado || ''}</span>
                    </>
                )}
            </div>
        );
    };

    return (
        <div className="max-w-2xl mx-auto bg-white p-8 rounded-2xl shadow-xl my-10">
            <h2 className="text-3xl font-bold text-gray-800 mb-6 text-center flex justify-center items-center gap-2">
                <UserCheck className="text-blue-600" />
                Control de Asistencia
            </h2>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Número de Cédula</label>
                    <input
                        type="text"
                        value={cedula}
                        onChange={(e) => setCedula(e.target.value)}
                        placeholder="Ingrese su C.I."
                        className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-lg"
                        autoFocus
                    />
                </div>

                <div className="flex flex-col items-center">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Fotografía de Registro</label>
                    <CameraCapture onCapture={handleCapture} retake={true} />
                    {!foto && <p className="text-xs text-red-500 mt-1">La foto es obligatoria</p>}
                </div>

                <button
                    type="submit"
                    disabled={loading || !foto || !cedula}
                    className={`w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg transform transition-all 
                        ${loading || !foto || !cedula ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700 hover:scale-105 active:scale-95'}
                    `}
                >
                    {loading ? 'Registrando...' : 'Registrar Asistencia'}
                </button>
            </form>

            {/* Mensajes de Estado */}
            {status && (
                <div className="mt-8">
                    <div className={`p-4 rounded-lg flex items-center gap-3 mb-4 ${status === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {status === 'success' ? <CheckCircle size={24} /> : <AlertCircle size={24} />}
                        <div>
                            <p className="font-semibold">{message}</p>
                            {status === 'success' && persona && (
                                <p className="text-sm">Bienvenido, {persona.nombre} {persona.paterno}</p>
                            )}
                        </div>
                    </div>

                    {/* Daily Marks Grid */}
                    {status === 'success' && (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-fade-in-up">
                            {renderShiftCard('Entrada Mañana', 'ENTRADA_MAÑANA')}
                            {renderShiftCard('Salida Comida', 'SALIDA_COMIDA')}
                            {renderShiftCard('Entrada Tarde', 'ENTRADA_TARDE')}
                            {renderShiftCard('Salida Tarde', 'SALIDA_TARDE')}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default AsistenciaForm;

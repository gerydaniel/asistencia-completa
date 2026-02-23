import React, { useRef, useState, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import { Camera, RefreshCw, AlertTriangle } from 'lucide-react';
import * as faceapi from 'face-api.js';

const videoConstraints = {
    width: 720,
    height: 720,
    facingMode: "user"
};

const CameraCapture = ({ onCapture, retake = false }) => {
    const webcamRef = useRef(null);
    const [imgSrc, setImgSrc] = useState(null);
    const [modelLoaded, setModelLoaded] = useState(false);
    const [validating, setValidating] = useState(false);
    const [error, setError] = useState(null);
    const [cameraError, setCameraError] = useState(null);

    useEffect(() => {
        let mounted = true;
        const loadModels = async () => {
            try {
                // Ensure models are available in public/models
                await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
                await faceapi.nets.faceLandmark68Net.loadFromUri('/models'); 
                await faceapi.nets.faceRecognitionNet.loadFromUri('/models');
                if (mounted) {
                    setModelLoaded(true);
                    console.log('FaceAPI models loaded');
                }
            } catch (err) {
                console.error('Error loading FaceAPI models:', err);
                if (mounted) setError('Error cargando modelos de IA. Recargue la página.');
            }
        };
        loadModels();
        return () => { mounted = false; };
    }, []);

    const handleUserMediaError = (err) => {
        console.error('Webcam Error:', err);
        setCameraError('No se pudo acceder a la cámara. Verifique permisos.');
    };

    const capture = useCallback(async () => {
        setError(null);
        setValidating(true);
        const imageSrc = webcamRef.current.getScreenshot();
        
        if (!imageSrc) {
            setValidating(false);
            setError('Error al capturar imagen.');
            return;
        }

        // Validar rostro
        if (modelLoaded) {
            try {
                const img = await faceapi.fetchImage(imageSrc);
                const detections = await faceapi.detectAllFaces(img, new faceapi.TinyFaceDetectorOptions());
                
                if (detections.length === 0) {
                    setError('No se detectó ningún rostro. Por favor, ubíquese frente a la cámara.');
                    setValidating(false);
                    return;
                }
                
                if (detections.length > 1) {
                    setError('Se detectaron múltiples rostros. Solo una persona a la vez.');
                    setValidating(false);
                    return;
                }

            } catch (err) {
                console.error('Error validating face:', err);
            }
        }

        setValidating(false);
        setImgSrc(imageSrc);
        onCapture(imageSrc);
    }, [webcamRef, onCapture, modelLoaded]);

    const handleRetake = () => {
        setImgSrc(null);
        setError(null);
        onCapture(null);
    };

    return (
        <div className="flex flex-col items-center gap-4 w-full">
            {imgSrc ? (
                <div className="relative w-full max-w-sm">
                    <img src={imgSrc} alt="captura" className="rounded-lg shadow-lg border-2 border-green-500 w-full" />
                    {retake && (
                        <button 
                            onClick={handleRetake}
                            className="absolute bottom-2 right-2 bg-white p-2 rounded-full shadow hover:bg-gray-100"
                        >
                            <RefreshCw size={20} className="text-gray-700" />
                        </button>
                    )}
                </div>
            ) : (
                <div className="relative rounded-lg overflow-hidden shadow-lg border-2 border-blue-500 w-full max-w-sm bg-black min-h-[300px]">
                     {!modelLoaded && !cameraError && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-70 z-10 text-white p-4 text-center">
                            Cargando modelos IA...
                        </div>
                    )}
                    {cameraError ? (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-800 text-white p-4 text-center">
                            <AlertTriangle size={32} className="text-red-500 mb-2" />
                            {cameraError}
                        </div>
                    ) : (
                        <Webcam
                            audio={false}
                            height={400}
                            ref={webcamRef}
                            screenshotFormat="image/jpeg"
                            width={400}
                            videoConstraints={videoConstraints}
                            className="object-cover w-full h-full"
                            onUserMediaError={handleUserMediaError}
                        />
                    )}
                </div>
            )}
            
            {error && (
                <div className="text-red-600 bg-red-50 px-4 py-2 rounded-lg flex items-center gap-2 max-w-sm text-center">
                    <AlertTriangle size={18} className="flex-shrink-0" />
                    <span className="text-sm font-semibold">{error}</span>
                </div>
            )}

            {!imgSrc && !cameraError && (
                <button 
                    onClick={capture}
                    disabled={!modelLoaded || validating}
                    className={`flex items-center gap-2 px-6 py-3 rounded-full shadow-lg font-semibold transition-colors
                        ${(!modelLoaded || validating) ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 text-white hover:bg-blue-700'}
                    `}
                >
                    <Camera size={24} />
                    {validating ? 'Validando...' : 'Tomar Foto'}
                </button>
            )}
        </div>
    );
};

export default CameraCapture;

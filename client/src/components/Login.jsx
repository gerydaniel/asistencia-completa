import React, { useState } from 'react';
import { Lock, User } from 'lucide-react';

const Login = ({ onLogin, requiredRole = 'supervisor' }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const credentials = {
        supervisor: {
            username: 'supervisor1',
            password: 'supervisor1',
            title: 'Enrolamiento'
        },
        admin: {
            username: 'admin1',
            password: '4dmin1',
            title: 'Panel de Supervisión'
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');

        const cred = credentials[requiredRole];
        
        if (username === cred.username && password === cred.password) {
            onLogin(true);
        } else {
            setError('Usuario o contraseña incorrectos');
            setPassword('');
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
                <div className="text-center mb-8">
                    <div className="inline-block p-4 bg-purple-100 rounded-full mb-4">
                        <Lock className="w-12 h-12 text-purple-600" />
                    </div>
                    <h1 className="text-3xl font-bold text-gray-800">
                        {credentials[requiredRole].title}
                    </h1>
                    <p className="text-gray-600 mt-2">Ingrese sus credenciales</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Usuario
                        </label>
                        <div className="relative">
                            <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                            <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                                placeholder="Ingrese usuario"
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Contraseña
                        </label>
                        <div className="relative">
                            <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                                placeholder="Ingrese contraseña"
                                required
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="w-full bg-purple-600 text-white py-3 rounded-lg font-semibold hover:bg-purple-700 transition duration-200 shadow-lg hover:shadow-xl"
                    >
                        Iniciar Sesión
                    </button>
                </form>

                <div className="mt-6 text-center text-sm text-gray-500">
                    <p>Sistema de Control de Asistencia</p>
                    <p className="mt-1">Acceso Restringido</p>
                </div>
            </div>
        </div>
    );
};

export default Login;

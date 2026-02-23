import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import AsistenciaForm from './components/AsistenciaForm';
import EnrollmentForm from './components/EnrollmentForm';
import SupervisorPanel from './components/SupervisorPanel';
import { Home, Shield, UserPlus } from 'lucide-react';

function App() {
  return (
    <Router>
      <div className="min-h-screen bg-gray-100 font-sans">
        <nav className="bg-white shadow-md p-4 mb-4">
          <div className="container mx-auto flex justify-between items-center">
            <h1 className="text-xl font-bold text-blue-800">Sistema de Asistencia</h1>
            <div className="flex gap-4">
              <Link to="/" className="flex items-center gap-1 text-gray-600 hover:text-blue-600 font-medium">
                <Home size={18} /> Registro
              </Link>
              <Link to="/enrolar" className="flex items-center gap-1 text-gray-600 hover:text-green-600 font-medium">
                <UserPlus size={18} /> Enrolar
              </Link>
              <Link to="/supervisor" className="flex items-center gap-1 text-gray-600 hover:text-purple-600 font-medium">
                <Shield size={18} /> Supervisor
              </Link>
            </div>
          </div>
        </nav>

        <div className="container mx-auto px-4 pb-10">
          <Routes>
            <Route path="/" element={<AsistenciaForm />} />
            <Route path="/enrolar" element={<EnrollmentForm />} />
            <Route path="/supervisor" element={<SupervisorPanel />} />
          </Routes>
        </div>
      </div>
    </Router>
  );
}

export default App;

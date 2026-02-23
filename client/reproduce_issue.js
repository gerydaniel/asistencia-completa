import axios from 'axios';
import fs from 'fs';
import FormData from 'form-data';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const test = async () => {
    try {
        const form = new FormData();
        form.append('cedula', '123456');
        const filePath = path.join(__dirname, 'test_image.jpg');
        form.append('foto', fs.createReadStream(filePath));

        console.log('Enviando petición a localhost:5000...');
        const res = await axios.post('http://localhost:5000/api/asistencia', form, {
            headers: {
                ...form.getHeaders()
            }
        });
        console.log('Exito:', res.data);
    } catch (error) {
        if (error.response) {
            console.error('Error Response:', error.response.status, error.response.data);
        } else {
            console.error('Error:', error.message);
        }
    }
};

test();

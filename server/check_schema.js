const pool = require('./db');

async function checkSchema() {
    try {
        const res = await pool.query(`
            SELECT column_name, data_type, character_maximum_length 
            FROM information_schema.columns 
            WHERE table_schema = 'transaccional' 
            AND table_name = 'asistencias' 
            AND column_name = 'tipo_registro';
        `);
        console.log(res.rows);
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkSchema();

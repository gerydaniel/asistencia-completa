const pool = require('./db');

async function fixDB() {
    try {
        console.log('Connecting to DB...');
        const client = await pool.connect();

        console.log('Dropping table transaccional.asistencias...');
        await client.query('DROP TABLE IF EXISTS transaccional.asistencias');

        console.log('Recreating table transaccional.asistencias...');
        await client.query(`
            CREATE TABLE transaccional.asistencias (
                id SERIAL PRIMARY KEY,
                persona_id INTEGER REFERENCES transaccional.personas(id),
                foto_url TEXT NOT NULL,
                foto_hash VARCHAR(64),
                fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                validado BOOLEAN DEFAULT FALSE
            );
        `);

        console.log('Creating index...');
        await client.query('CREATE INDEX IF NOT EXISTS idx_asistencias_fecha ON transaccional.asistencias(fecha_registro);');

        console.log('Done!');
        client.release();
        process.exit(0);
    } catch (err) {
        console.error('Error fixing DB:', err);
        process.exit(1);
    }
}

fixDB();

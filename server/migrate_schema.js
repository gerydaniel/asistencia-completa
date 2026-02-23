const pool = require('./db');

async function migrate() {
    try {
        console.log('Starting migration...');
        const client = await pool.connect();
        
        // Add foto_referencia to personas
        console.log('Adding foto_referencia to personas...');
        await client.query(`
            ALTER TABLE transaccional.personas 
            ADD COLUMN IF NOT EXISTS foto_referencia TEXT;
        `);

        // Add tipo_registro to asistencias
        console.log('Adding tipo_registro to asistencias...');
        await client.query(`
            ALTER TABLE transaccional.asistencias 
            ADD COLUMN IF NOT EXISTS tipo_registro VARCHAR(20);
        `);

        console.log('Migration completed successfully!');
        client.release();
        process.exit(0);
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    }
}

migrate();

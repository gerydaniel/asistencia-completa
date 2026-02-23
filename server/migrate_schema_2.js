const pool = require('./db');

async function migrate2() {
    try {
        console.log('Starting migration 2...');
        const client = await pool.connect();
        
        // Add face_descriptor to personas
        console.log('Adding face_descriptor to personas...');
        await client.query(`
            ALTER TABLE transaccional.personas 
            ADD COLUMN IF NOT EXISTS face_descriptor TEXT;
        `);

        console.log('Migration 2 completed successfully!');
        client.release();
        process.exit(0);
    } catch (err) {
        console.error('Migration 2 failed:', err);
        process.exit(1);
    }
}

migrate2();

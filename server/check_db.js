const pool = require('./db');

async function checkData() {
    try {
        console.log('Checking database...');
        
        // Check transaccional.personas
        try {
            const res1 = await pool.query('SELECT count(*) FROM transaccional.personas');
            console.log(`Rows in transaccional.personas: ${res1.rows[0].count}`);
            
            const sample1 = await pool.query('SELECT cedula, nombre FROM transaccional.personas LIMIT 3');
            console.log('Sample transaccional:', sample1.rows);
        } catch (e) {
            console.log('Error querying transaccional.personas:', e.message);
        }

        // Check public.personas
        try {
            const res2 = await pool.query('SELECT count(*) FROM public.personas');
            console.log(`Rows in public.personas: ${res2.rows[0].count}`);

             const sample2 = await pool.query('SELECT cedula, nombre FROM public.personas LIMIT 3');
            console.log('Sample public:', sample2.rows);
        } catch (e) {
            console.log('Error querying public.personas:', e.message);
        }

        process.exit(0);
    } catch (err) {
        console.error('Error:', err);
        process.exit(1);
    }
}

checkData();

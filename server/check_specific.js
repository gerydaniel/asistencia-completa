const pool = require('./db');

async function checkSpecific() {
    try {
        console.log('Checking specific cedula 3354091...');
        
        const res = await pool.query("SELECT * FROM transaccional.personas WHERE TRIM(cedula) = '3354091'");
        console.log(`Found ${res.rows.length} rows.`);
        if (res.rows.length > 0) {
            console.log('Row:', res.rows[0]);
        } else {
             // Debug what IS there
             console.log('Listing some cedulas in transaccional.personas:');
             const all = await pool.query("SELECT cedula FROM transaccional.personas LIMIT 10");
             console.log(all.rows);
        }

        process.exit(0);
    } catch (err) {
        console.error('Error:', err);
        process.exit(1);
    }
}

checkSpecific();

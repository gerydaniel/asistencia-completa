const pool = require('./db');

async function fixSchema() {
    try {
        console.log('Fixing schema...');
        
        // 1. Aumentar longitud de tipo_registro
        await pool.query("ALTER TABLE transaccional.asistencias ALTER COLUMN tipo_registro TYPE VARCHAR(50)");
        console.log('Column type altered to VARCHAR(50)');

        // 2. Intentar eliminar constraint si existe (nombre generico suele ser asistencias_tipo_registro_check)
        // Lo haremos recuperando constraints primero para no fallar
        const constraints = await pool.query(`
            SELECT constraint_name 
            FROM information_schema.check_constraints 
            WHERE constraint_schema = 'transaccional'
        `);
        
        console.log('Found constraints:', constraints.rows);

        // Si hubiera un constraint especifico en esa columna, lo borramos.
        // Como no sabemos el nombre exacto, intentamos alterar la tabla solo si es necesario o por fuerza bruta si sabemos el nombre comun.
        // O simplemente intentamos borrar el constraint comun si se creó manualmente.
        
        // Mejor opcion: Simplemente cambiamos el tipo. Si falla por constraint, PostgreSQL avisará.
        
        process.exit(0);
    } catch (err) {
        console.error('Error fixing schema:', err.message);
        // Si el error es code '23514' (check_violation) sabemos que hay que borrarlo, pero ALTER COLUMN no deberia dispararlo a menos que los datos viejos no cumplan (MAÑANA/TARDE cumplen length, pero el check nuevo podria fallar?)
        
        // Si el error es porque 'MAÑANA' no cabe... no, es mas corto.
        
        process.exit(1);
    }
}

fixSchema();

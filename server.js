// 1. Importar las herramientas instaladas
const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const bcrypt = require('bcryptjs'); // Nueva librería para encriptar
require('dotenv').config();

// 2. Configurar el servidor y la base de datos
const app = express();
const port = 3000;

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ==========================================
// RUTAS PARA RESERVAS
// ==========================================
app.post('/api/reservas', async (req, res) => {
    try {
        // 1. Recibimos los datos del frontend
        const { 
            venue, eventName, division, personInCharge, emailInCharge, 
            eventDate, startTime, endTime, additionalNeeds, 
            parentsAttending, parkingNeeded, parkingPurpose,
            creadoPor, creadoPorEmail 
        } = req.body;

        // 2. Agregamos estado_reserva a la consulta y su valor fijo 'Pending'
        const query = `
            INSERT INTO reservas 
            (venue, event_name, division, person_in_charge, email_in_charge, event_date, start_time, end_time, additional_needs, parents_attending, parking_needed, parking_purpose, creado_por, creado_por_email, estado_reserva) 
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'Pending') RETURNING *;
        `;
        
        // 3. Los valores se quedan igual (el servidor inyecta 'Pending' directo en el SQL)
        const values = [
            venue, eventName, division, personInCharge, emailInCharge, 
            eventDate, startTime, endTime, additionalNeeds, 
            parentsAttending, parkingNeeded, parkingPurpose,
            creadoPor, creadoPorEmail
        ];
        
        const result = await pool.query(query, values);
        res.status(201).json({ message: "Reserva guardada con éxito", data: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al guardar la reserva" });
    }
});

app.get('/api/reservas', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM reservas ORDER BY event_date ASC');
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al leer las reservas" });
    }
});

// RUTA: Cambiar Estado de Reserva (Pending, Approved, Rejected)
app.put('/api/reservas/:id/status', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        
        const query = 'UPDATE reservas SET estado_reserva = $1 WHERE id = $2 RETURNING *';
        const result = await pool.query(query, [status, id]);
        
        if (result.rowCount === 0) return res.status(404).json({ error: "Booking not found" });
        res.json({ message: "Status updated", data: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error updating status" });
    }
});

// RUTA: Editar Detalles de Reserva
app.put('/api/reservas/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { person_in_charge, email_in_charge, division, parents_attending, parking_needed, parking_purpose, additional_needs } = req.body;
        
        const query = `
            UPDATE reservas 
            SET person_in_charge = $1, email_in_charge = $2, division = $3, 
                parents_attending = $4, parking_needed = $5, parking_purpose = $6, additional_needs = $7 
            WHERE id = $8 RETURNING *;
        `;
        const values = [person_in_charge, email_in_charge, division, parents_attending, parking_needed, parking_purpose, additional_needs, id];
        
        const result = await pool.query(query, values);
        if (result.rowCount === 0) return res.status(404).json({ error: "Booking not found" });
        res.json({ message: "Booking updated", data: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error updating booking" });
    }
});

// RUTA: Eliminar una reserva
app.delete('/api/reservas/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM reservas WHERE id = $1 RETURNING *', [id]);
        
        if (result.rowCount === 0) return res.status(404).json({ error: "Booking not found" });
        res.json({ message: "Booking deleted successfully", data: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error deleting booking" });
    }
});

// ==========================================
// RUTAS PARA ESPACIOS
// ==========================================
app.get('/api/espacios', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM espacios ORDER BY id ASC');
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al leer los espacios" });
    }
});

// RUTA ACTUALIZADA: Maneja el switch (solo estado) y el modal de edición (todo)
app.put('/api/espacios/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, ubicacion, categoria, estado, descripcion } = req.body;
        
        // Si envían el formulario completo (tiene nombre), actualizamos todo
        if (nombre !== undefined) {
            const query = `
                UPDATE espacios 
                SET nombre = $1, ubicacion = $2, categoria = $3, estado = $4, descripcion = $5 
                WHERE id = $6 RETURNING *;
            `;
            const result = await pool.query(query, [nombre, ubicacion, categoria, estado, descripcion, id]);
            if (result.rowCount === 0) return res.status(404).json({ error: "Espacio no encontrado" });
            return res.json({ message: "Espacio actualizado por completo", data: result.rows[0] });
        } 
        // Si solo envían el estado (desde el switch de la tarjeta)
        else if (estado !== undefined) {
            const query = 'UPDATE espacios SET estado = $1 WHERE id = $2 RETURNING *';
            const result = await pool.query(query, [estado, id]);
            if (result.rowCount === 0) return res.status(404).json({ error: "Espacio no encontrado" });
            return res.json({ message: "Estado actualizado", data: result.rows[0] });
        }
        
        res.status(400).json({ error: "Datos insuficientes para actualizar" });
    } catch (error) {
        console.error("[SERVER] Error al actualizar:", error);
        res.status(500).json({ error: "Error al actualizar el espacio" });
    }
});

// NUEVA RUTA: Crear un nuevo espacio
app.post('/api/espacios', async (req, res) => {
    try {
        const { nombre, ubicacion, categoria, descripcion } = req.body;
        const estado = 'Available'; // Por defecto nace disponible
        
        const query = 'INSERT INTO espacios (nombre, ubicacion, categoria, descripcion, estado) VALUES ($1, $2, $3, $4, $5) RETURNING *';
        const result = await pool.query(query, [nombre, ubicacion, categoria, descripcion, estado]);
        
        res.status(201).json({ message: "Espacio creado", data: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al crear el espacio" });
    }
});

// NUEVA RUTA: Eliminar un espacio
app.delete('/api/espacios/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM espacios WHERE id = $1 RETURNING *', [id]);
        
        if (result.rowCount === 0) return res.status(404).json({ error: "Espacio no encontrado" });
        res.json({ message: "Espacio eliminado exitosamente" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al eliminar el espacio" });
    }
});

// ==========================================
// RUTAS PARA USUARIOS (LOGIN / REGISTRO)
// ==========================================

// Ruta para REGISTRAR un usuario
app.post('/api/register', async (req, res) => {
    try {
        const { nombre, email, password } = req.body;
        console.log("Intentando registrar:", email); // LOG DE DIAGNÓSTICO

        // 1. Verificar si el email ya existe
        const checkUser = await pool.query('SELECT * FROM usuarios WHERE email = $1', [email]);
        if (checkUser.rows.length > 0) {
            return res.status(400).json({ error: "Email already registered" });
        }

        // 2. Encriptar la contraseña
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 3. Guardar en Neon (por defecto rol 'user')
        const query = 'INSERT INTO usuarios (nombre, email, password, rol) VALUES ($1, $2, $3, $4) RETURNING id, nombre, email, rol';
        const result = await pool.query(query, [nombre, email, hashedPassword, 'user']);

        console.log("Usuario guardado en Neon:", result.rows[0]); // LOG DE ÉXITO
        res.status(201).json({ message: "User registered successfully", user: result.rows[0] });
    } catch (error) {
        console.error("ERROR AL REGISTRAR:", error); // LOG DE ERROR
        res.status(500).json({ error: "Error registering user: " + error.message });
    }
});

// Ruta para LOGIN
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        console.log("Intentando login para:", email); // LOG DE DIAGNÓSTICO

        // 1. Buscar el usuario por email
        const result = await pool.query('SELECT * FROM usuarios WHERE email = $1', [email]);
        if (result.rows.length === 0) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const user = result.rows[0];

        // 2. Comparar contraseñas
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: "Invalid credentials" });
        }

        // 3. Devolver datos del usuario (sin contraseña)
        console.log("Login exitoso para:", user.email); // LOG DE ÉXITO
        res.json({ 
            message: "Login successful", 
            user: { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol } 
        });
    } catch (error) {
        console.error("ERROR EN LOGIN:", error); // LOG DE ERROR
        res.status(500).json({ error: "Error logging in" });
    }
});

// ==========================================
// ENCENDER EL SERVIDOR
// ==========================================
app.listen(port, () => {
    console.log(`Servidor corriendo en http://localhost:${port}`);
});
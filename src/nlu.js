// dental-assets-mvp/src/nlu.js

function normalizeText(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function detectTreatment(text) {
    if (text.includes('extraccion') || text.includes('sacar una muela') || text.includes('sacar un diente')) {
        return 'extraccion';
    }

    if (text.includes('limpieza') || text.includes('profilaxis')) {
        return 'limpieza';
    }

    if (text.includes('consulta') || text.includes('revision') || text.includes('valoracion')) {
        return 'consulta';
    }

    if (text.includes('relleno') || text.includes('caries') || text.includes('empaste')) {
        return 'relleno';
    }

    return null;
}

function mapSpecialist(treatment) {
    if (treatment === 'extraccion') {
        return 'cirujano oral';
    }

    if (treatment === 'limpieza' || treatment === 'consulta' || treatment === 'relleno') {
        return 'odontologo general';
    }

    return null;
}

function detectDate(text) {
    if (text.includes('manana') || text.includes('mñana')) {
        return 'mañana';
    }

    if (text.includes('hoy')) {
        return 'hoy';
    }

    if (text.includes('proximos dias')) {
        return 'próximos días';
    }

    const weekdays = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

    for (const day of weekdays) {
        if (text.includes(day)) {
            return day;
        }
    }

    return null;
}

function detectTime(text) {
    const match = text.match(/\b(?:a las\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);

    if (!match) {
        return null;
    }

    const hour = Number(match[1]);
    const minutes = match[2] || '00';
    const meridiem = match[3] ? ` ${match[3]}` : '';

    if (Number.isNaN(hour) || hour > 23) {
        return null;
    }

    return `${match[1]}:${minutes}${meridiem}`;
}

function detectConfirmation(text) {
    if (/\b(si|sí|claro|ok|vale|confirmo|de acuerdo|perfecto)\b/.test(text)) {
        return 'yes';
    }

    if (/\b(no|cancelar|despues|después)\b/.test(text)) {
        return 'no';
    }

    return null;
}

/**
 * Simula el procesamiento de lenguaje natural para extraer intenciones y entidades.
 * Por ahora, usaremos lógica simple. Más adelante, se integraría con un NLU real.
 * @param {string} text El mensaje del usuario.
 * @returns {object} Un objeto con la intención detectada y las entidades extraídas.
 */
function processMessage(text) {
    const lowerText = normalizeText(text);
    const entities = {};
    const treatment = detectTreatment(lowerText);
    const date = detectDate(lowerText);
    const time = detectTime(lowerText);
    const confirmation = detectConfirmation(lowerText);
    const asksForAppointment =
        lowerText.includes('cita') ||
        lowerText.includes('agendar') ||
        lowerText.includes('agenda') ||
        lowerText.includes('disponibilidad') ||
        lowerText.includes('turno');
    const isGreeting = /^(hola|buenas|buenos dias|buenas tardes|buenas noches)\b/.test(lowerText.trim());

    if (treatment) {
        entities.treatment = treatment;
        entities.specialist = mapSpecialist(treatment);
    }

    if (date) {
        entities.date = date;
    }

    if (time) {
        entities.time = time;
    }

    if (confirmation) {
        entities.confirmation = confirmation;
    }

    if (asksForAppointment) {
        return { intent: 'schedule_appointment', entities };
    }

    if (treatment) {
        return { intent: 'dental_request', entities };
    }

    if (isGreeting) {
        return { intent: 'greeting', entities };
    }

    return { intent: 'unknown', entities };
}

module.exports = { processMessage };

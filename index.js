const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { processMessage } = require('./src/nlu'); // Importa la función de NLU

const client = new Client({
    authStrategy: new LocalAuth()
});

const conversationState = new Map();

function getState(chatId) {
    return conversationState.get(chatId) || {};
}

function saveState(chatId, state) {
    conversationState.set(chatId, state);
}

function clearState(chatId) {
    conversationState.delete(chatId);
}

function buildSummary(data) {
    const parts = [];

    if (data.treatment) {
        parts.push(`tratamiento: ${data.treatment}`);
    }
    if (data.specialist) {
        parts.push(`especialista sugerido: ${data.specialist}`);
    }
    if (data.date) {
        parts.push(`fecha: ${data.date}`);
    }
    if (data.time) {
        parts.push(`hora: ${data.time}`);
    }

    return parts.join(', ');
}

async function continueSchedulingFlow(msg, entities) {
    const chatId = msg.from;
    const state = getState(chatId);

    if (!state.step) {
        return false;
    }

    const nextState = {
        ...state,
        ...entities
    };

    if (state.step === 'awaiting_schedule_confirmation') {
        if (entities.confirmation === 'yes') {
            nextState.step = nextState.date ? 'awaiting_time' : 'awaiting_date';
            saveState(chatId, nextState);

            if (nextState.step === 'awaiting_date') {
                await msg.reply('Perfecto. ¿Qué día te gustaría para tu cita?');
            } else {
                await msg.reply(`Perfecto. Ya tengo la fecha para ${nextState.date}. ¿Qué hora te funciona mejor?`);
            }

            return true;
        }

        if (entities.confirmation === 'no') {
            clearState(chatId);
            await msg.reply('De acuerdo. Si luego quieres agendar una cita, escríbeme el tratamiento o el día que prefieras.');
            return true;
        }

        await msg.reply('Si quieres continuar, respóndeme con sí para agendar o no para dejarlo por ahora.');
        return true;
    }

    if (state.step === 'awaiting_date') {
        if (!entities.date) {
            await msg.reply('Indícame por favor un día, por ejemplo: hoy, mañana o lunes.');
            return true;
        }

        nextState.step = 'awaiting_time';
        saveState(chatId, nextState);
        await msg.reply(`Anotado: ${nextState.date}. Ahora dime una hora aproximada, por ejemplo 10 am o 15:30.`);
        return true;
    }

    if (state.step === 'awaiting_time') {
        if (!entities.time) {
            await msg.reply('Necesito una hora para continuar. Por ejemplo: 9 am, 14:00 o 4 pm.');
            return true;
        }

        nextState.step = 'completed';
        saveState(chatId, nextState);

        await msg.reply(`Perfecto. Resumen de tu solicitud: ${buildSummary(nextState)}. Un asistente puede continuar con la confirmación final por WhatsApp.`);
        clearState(chatId);
        return true;
    }

    return false;
}

client.on('qr', (qr) => {
    console.log('QR received. Escanealo desde WhatsApp > Dispositivos vinculados.');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('Client is ready!');
});

client.on('authenticated', () => {
    console.log('Client authenticated successfully.');
});

client.on('auth_failure', (message) => {
    console.error('Authentication failed:', message);
});

client.on('message', async msg => {
    if (msg.fromMe || msg.from === 'status@broadcast' || msg.from.endsWith('@g.us') || !msg.body) {
        return;
    }

    console.log('Message received:', msg.body);

    // Procesa el mensaje con la función NLU
    const { intent, entities } = processMessage(msg.body);

    console.log('Intent:', intent, 'Entities:', entities);

    if (await continueSchedulingFlow(msg, entities)) {
        return;
    }

    if (intent === 'schedule_appointment') {
        const state = {
            treatment: entities.treatment,
            specialist: entities.specialist,
            date: entities.date,
            time: entities.time,
            step: entities.time ? 'completed' : entities.date ? 'awaiting_time' : 'awaiting_date'
        };

        if (state.step === 'completed') {
            msg.reply(`Perfecto. Resumen de tu solicitud: ${buildSummary(state)}. Un asistente puede continuar con la confirmación final por WhatsApp.`);
            clearState(msg.from);
            return;
        }

        saveState(msg.from, state);

        let response = '¡Hola! Entiendo que quieres agendar una cita.';

        if (entities.treatment) {
            response += ` Para un tratamiento de ${entities.treatment}.`;
        }
        if (entities.specialist) {
            response += ` Te agendaría con un ${entities.specialist}.`;
        }
        if (entities.date) {
            response += ` Veo que prefieres ${entities.date}. ¿Qué horario te funciona mejor?`;
        } else {
            response += ` ¿Qué día y hora te gustaría agendarla?`;
        }

        msg.reply(response);
        return;
    }

    if (intent === 'dental_request') {
        const state = {
            treatment: entities.treatment,
            specialist: entities.specialist,
            step: 'awaiting_schedule_confirmation'
        };

        saveState(msg.from, state);

        let response = `Puedo ayudarte con ${entities.treatment}.`;

        if (entities.specialist) {
            response += ` Ese caso lo puede revisar un ${entities.specialist}.`;
        }

        response += ' ¿Quieres agendar una cita?';
        msg.reply(response);
    }
    // Aquí se agregarían más intenciones y respuestas para otras funcionalidades
});

client.initialize();

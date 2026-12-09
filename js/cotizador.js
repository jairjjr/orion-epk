/**
 * ORION EPK — Lógica del Briefing y Cotizador de Eventos
 * Selección táctil, control de horario, duración, rangos de aforo,
 * validaciones estrictas, envío CORS con respaldo de WhatsApp y DOM seguro.
 */

document.addEventListener('DOMContentLoaded', () => {
    // 0. Configuración del Endpoint de Envío (Google Apps Script Web App)
    const GOOGLE_SCRIPT_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbxKK_gSQSSfDNgdn8eFSTCRI626J6CLJcTmGAgaExZABP5Nr61xIYFGtBdMNr_fn2Us/exec';
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const ALLOWED_DURATIONS = new Set([
        '2 Horas (1 Set extendido)',
        '3 Horas (2 Sets)',
        '4 Horas o más (Evento completo)',
        'Por definir / Asesoría requerida'
    ]);
    const ALLOWED_GUESTS = new Set([
        'Hasta 25 personas',
        '25 a 50 personas',
        '50 a 75 personas',
        '75 a 100 personas',
        '100 a 125 personas',
        '125 a 150 personas',
        '150 a 175 personas',
        '175 a 200 personas',
        '200 a 250 personas',
        '250 a 300 personas',
        'Más de 300 personas'
    ]);

    // 1. Elementos del DOM
    const quoteForm = document.getElementById('quote-form');
    const hpWebsiteInput = document.getElementById('hp-website');
    const eventDateInput = document.getElementById('event-date');
    const eventTimeInput = document.getElementById('event-time');
    const timePillBtns = document.querySelectorAll('.time-pill-btn');
    const durationInput = document.getElementById('duration-input');
    const durationChips = document.querySelectorAll('.duration-chip');
    const guestsInput = document.getElementById('guests-count-input');
    const guestsBadge = document.getElementById('guests-badge-display');
    const chipBtns = document.querySelectorAll('.chip-btn:not(.duration-chip)');
    const submitBtn = document.getElementById('submit-quote-btn');
    const submitContainer = document.querySelector('.form-submit-container');
    const btnText = submitBtn.querySelector('.btn-text');
    const btnLoader = submitBtn.querySelector('.btn-loader');
    const formErrorMsg = document.getElementById('form-error-msg');
    const quoteSuccess = document.getElementById('quote-success');
    const successClientName = document.getElementById('success-client-name');
    const summaryDetails = document.getElementById('summary-details');
    const whatsappSummaryBtn = document.getElementById('whatsapp-summary-btn');

    // Elementos del Live Show Ticket
    const ticketEvent = document.getElementById('ticket-event');
    const ticketDate = document.getElementById('ticket-date');
    const ticketTime = document.getElementById('ticket-time');
    const ticketGuests = document.getElementById('ticket-guests');
    const ticketAudio = document.getElementById('ticket-audio');
    const ticketStatusBadge = document.getElementById('ticket-status-badge');
    const specialSongInput = document.getElementById('special-song');
    const clientNameInput = document.getElementById('client-name');
    const clientPhoneInput = document.getElementById('client-phone');
    const clientEmailInput = document.getElementById('client-email');

    // Utilidades de Fecha y Hora Local
    function getLocalTodayISO() {
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const day = String(today.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function parseStrictISODate(isoStr) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(isoStr || '')) return null;
        const [y, m, d] = isoStr.split('-').map(n => parseInt(n, 10));
        const dateObj = new Date(y, m - 1, d);
        if (
            dateObj.getFullYear() !== y ||
            dateObj.getMonth() !== m - 1 ||
            dateObj.getDate() !== d
        ) {
            return null;
        }
        return dateObj;
    }

    function formatDisplayDate(isoStr) {
        if (!isoStr) return 'Por elegir';
        const parts = isoStr.split('-');
        if (parts.length !== 3) return isoStr;
        const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const mes = meses[parseInt(parts[1], 10) - 1] || parts[1];
        return `${parts[2]} ${mes} ${parts[0]}`;
    }

    function formatTime12h(timeStr) {
        if (!timeStr || !timeStr.includes(':')) return timeStr || '8:00 PM';
        const [h, m] = timeStr.split(':');
        const hour = parseInt(h, 10);
        if (!Number.isFinite(hour)) return timeStr;
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        return `${hour12}:${m} ${ampm}`;
    }

    function flashValue(el) {
        if (!el) return;
        el.classList.add('is-updated');
        setTimeout(() => el.classList.remove('is-updated'), 350);
    }

    function showValidationError(message, anchorEl, focusEl) {
        if (anchorEl) {
            const section = anchorEl.closest('.form-section');
            if (section) {
                section.appendChild(formErrorMsg);
            }
        }
        formErrorMsg.textContent = message;
        formErrorMsg.style.display = 'block';
        const target = focusEl || anchorEl || formErrorMsg;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (focusEl && typeof focusEl.focus === 'function') {
            focusEl.focus({ preventScroll: true });
        }
    }

    function hideValidationError() {
        if (submitContainer && formErrorMsg.parentElement !== quoteForm) {
            quoteForm.insertBefore(formErrorMsg, submitContainer);
        }
        formErrorMsg.style.display = 'none';
        formErrorMsg.textContent = '';
    }

    // Función Reactiva: Actualizar Ticket y Stepper en Tiempo Real
    function updateTicketAndStepper() {
        // 1. Tipo de Celebración
        const checkedTipo = document.querySelector('input[name="tipo_evento"]:checked');
        if (ticketEvent) {
            if (checkedTipo) {
                const cardTitle = checkedTipo.closest('.option-card')?.querySelector('.option-card__title')?.textContent?.trim();
                ticketEvent.textContent = cardTitle || checkedTipo.value;
                flashValue(ticketEvent);
            } else {
                ticketEvent.textContent = 'Por definir';
            }
        }

        // 2. Fecha Tentativa
        if (ticketDate) {
            if (eventDateInput && eventDateInput.value) {
                ticketDate.textContent = formatDisplayDate(eventDateInput.value);
                flashValue(ticketDate);
            } else {
                ticketDate.textContent = 'Por elegir';
            }
        }

        // 3. Horario & Duración (formato 12h unificado)
        if (ticketTime) {
            const timeVal = formatTime12h(eventTimeInput ? eventTimeInput.value : '20:00');
            const durVal = durationInput ? durationInput.value.split('(')[0].trim() : '3 Horas';
            ticketTime.textContent = `${timeVal} · ${durVal}`;
            flashValue(ticketTime);
        }

        // 4. Aforo Estimado
        if (ticketGuests && guestsInput) {
            ticketGuests.textContent = guestsInput.value || '100 a 125 personas';
            flashValue(ticketGuests);
        }

        // 5. Audio / PA
        const checkedAudio = document.querySelector('input[name="sistema_audio"]:checked');
        if (ticketAudio) {
            if (checkedAudio) {
                const val = checkedAudio.value;
                if (val.includes('lleve equipo') || val.includes('lleva el PA')) {
                    ticketAudio.textContent = 'PA de Orion';
                } else if (val.includes('recinto ya cuenta') || val.includes('tiene PA')) {
                    ticketAudio.textContent = 'PA del recinto';
                } else {
                    ticketAudio.textContent = 'Por asesorar';
                }
                flashValue(ticketAudio);
            } else {
                ticketAudio.textContent = 'Por definir';
            }
        }

        // 6. Sincronización del Stepper de 4 Pasos
        const step1 = document.getElementById('step-nav-1');
        const step2 = document.getElementById('step-nav-2');
        const step3 = document.getElementById('step-nav-3');
        const step4 = document.getElementById('step-nav-4');

        const s1Done = Boolean(eventDateInput && eventDateInput.value && checkedTipo);
        const checkedEspacio = document.querySelector('input[name="tipo_espacio"]:checked');
        const s2Done = Boolean(guestsInput && guestsInput.value && checkedEspacio && checkedAudio);
        const s3Done = Boolean(specialSongInput && specialSongInput.value.trim().length > 0);
        const s4Done = Boolean(
            clientNameInput && clientNameInput.value.trim() &&
            clientPhoneInput && clientPhoneInput.value.trim() &&
            clientEmailInput && clientEmailInput.value.trim()
        );

        const stepStates = [
            { el: step1, done: s1Done },
            { el: step2, done: s2Done },
            { el: step3, done: s3Done },
            { el: step4, done: s4Done }
        ];

        let activeAssigned = false;
        stepStates.forEach(({ el, done }) => {
            if (!el) return;
            el.classList.toggle('is-completed', done);
            if (!done && !activeAssigned) {
                el.classList.add('is-active');
                activeAssigned = true;
            } else {
                el.classList.remove('is-active');
            }
        });
        if (!activeAssigned && step4) {
            step4.classList.add('is-active');
        }

        // 7. Estado del Badge en Ticket
        if (ticketStatusBadge) {
            const isReady = s1Done && s2Done && s4Done;
            if (isReady) {
                ticketStatusBadge.textContent = 'Listo para Enviar';
                ticketStatusBadge.style.background = 'rgba(121, 192, 255, 0.35)';
            } else {
                ticketStatusBadge.textContent = 'Personalizando';
                ticketStatusBadge.style.background = 'rgba(121, 192, 255, 0.15)';
            }
        }
    }

    // 2. Restricción de Fecha mínima (Hoy local)
    if (eventDateInput) {
        eventDateInput.min = getLocalTodayISO();
        eventDateInput.addEventListener('change', updateTicketAndStepper);
    }

    // 3. Manejo de Presets de Horario
    function syncTimePresets(currentVal) {
        timePillBtns.forEach(b => {
            const matches = b.getAttribute('data-time') === currentVal;
            b.classList.toggle('is-active', matches);
            b.setAttribute('aria-pressed', matches ? 'true' : 'false');
        });
    }

    timePillBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const timeVal = btn.getAttribute('data-time');
            if (eventTimeInput) {
                eventTimeInput.value = timeVal;
            }
            syncTimePresets(timeVal);
            updateTicketAndStepper();
        });
    });

    if (eventTimeInput) {
        eventTimeInput.addEventListener('input', () => {
            syncTimePresets(eventTimeInput.value);
            updateTicketAndStepper();
        });
    }

    // 4. Manejo de Chips de Duración
    durationChips.forEach(chip => {
        chip.addEventListener('click', () => {
            durationChips.forEach(c => {
                c.classList.remove('is-active');
                c.setAttribute('aria-pressed', 'false');
            });
            chip.classList.add('is-active');
            chip.setAttribute('aria-pressed', 'true');
            if (durationInput) {
                durationInput.value = chip.getAttribute('data-duration');
            }
            updateTicketAndStepper();
        });
    });

    // 5. Control de Aforo por Selección de Rangos
    chipBtns.forEach(chip => {
        chip.addEventListener('click', () => {
            chipBtns.forEach(c => {
                c.classList.remove('is-active');
                c.setAttribute('aria-pressed', 'false');
            });
            chip.classList.add('is-active');
            chip.setAttribute('aria-pressed', 'true');

            const guestStr = chip.getAttribute('data-guests');
            if (guestsInput) {
                guestsInput.value = guestStr;
            }
            if (guestsBadge) {
                guestsBadge.textContent = guestStr;
            }
            updateTicketAndStepper();
        });
    });

    // 6. Feedback visual en Option Cards
    const optionCards = document.querySelectorAll('.option-card');
    optionCards.forEach(card => {
        const input = card.querySelector('input[type="radio"]');
        if (!input) return;

        input.addEventListener('change', () => {
            const groupName = input.name;
            document.querySelectorAll(`input[name="${groupName}"]`).forEach(radio => {
                const parent = radio.closest('.option-card');
                if (parent) parent.classList.remove('is-checked');
            });
            if (input.checked) {
                card.classList.add('is-checked');
            }
            updateTicketAndStepper();
        });
    });

    if (specialSongInput) specialSongInput.addEventListener('input', updateTicketAndStepper);
    if (clientNameInput) clientNameInput.addEventListener('input', updateTicketAndStepper);
    if (clientPhoneInput) clientPhoneInput.addEventListener('input', updateTicketAndStepper);
    if (clientEmailInput) clientEmailInput.addEventListener('input', updateTicketAndStepper);

    updateTicketAndStepper();

    // 7. Envío Asíncrono del Formulario
    quoteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideValidationError();

        const eventDate = eventDateInput ? eventDateInput.value : '';
        const eventTime = eventTimeInput ? eventTimeInput.value : '20:00';
        const rawDuration = durationInput ? durationInput.value : '3 Horas (2 Sets)';
        const eventDuration = ALLOWED_DURATIONS.has(rawDuration) ? rawDuration : '3 Horas (2 Sets)';
        const tipoEventoInput = document.querySelector('input[name="tipo_evento"]:checked');
        const tipoEspacioInput = document.querySelector('input[name="tipo_espacio"]:checked');
        const sistemaAudioInput = document.querySelector('input[name="sistema_audio"]:checked');
        const rawGuests = guestsInput ? guestsInput.value : '100 a 125 personas';
        const guests = ALLOWED_GUESTS.has(rawGuests) ? rawGuests : '100 a 125 personas';
        const specialSong = specialSongInput ? specialSongInput.value.trim() : '';
        const clientName = clientNameInput ? clientNameInput.value.trim() : '';
        const clientPhone = clientPhoneInput ? clientPhoneInput.value.trim() : '';
        const clientEmail = clientEmailInput ? clientEmailInput.value.trim() : '';
        const eventCity = document.getElementById('event-city') ? document.getElementById('event-city').value.trim() : '';
        const clientNotes = document.getElementById('client-notes') ? document.getElementById('client-notes').value.trim() : '';

        // Validaciones estrictas
        const validEventDate = parseStrictISODate(eventDate);
        if (!validEventDate || eventDate < getLocalTodayISO()) {
            showValidationError(
                'Por favor selecciona una fecha válida a partir de hoy para tu evento.',
                eventDateInput,
                eventDateInput
            );
            return;
        }

        if (!tipoEventoInput) {
            const firstRadio = document.querySelector('input[name="tipo_evento"]');
            showValidationError('Por favor selecciona el tipo de celebración.', firstRadio, firstRadio);
            return;
        }

        if (!tipoEspacioInput) {
            const firstRadio = document.querySelector('input[name="tipo_espacio"]');
            showValidationError('Por favor selecciona si tu espacio es abierto o cerrado.', firstRadio, firstRadio);
            return;
        }

        if (!sistemaAudioInput) {
            const firstRadio = document.querySelector('input[name="sistema_audio"]');
            showValidationError('Por favor indícanos el requerimiento de sonido (PA).', firstRadio, firstRadio);
            return;
        }

        if (!clientName || clientName.length < 2) {
            showValidationError('Por favor ingresa tu nombre completo o el de tu empresa.', clientNameInput, clientNameInput);
            return;
        }

        const phoneDigits = clientPhone.replace(/\D/g, '');
        if (phoneDigits.length < 10) {
            showValidationError('Por favor ingresa un teléfono o WhatsApp válido (mínimo 10 dígitos).', clientPhoneInput, clientPhoneInput);
            return;
        }

        if (!EMAIL_REGEX.test(clientEmail)) {
            showValidationError('Por favor ingresa un correo electrónico válido (ej. nombre@dominio.com).', clientEmailInput, clientEmailInput);
            return;
        }

        const tipoEvento = tipoEventoInput.value;
        const tipoEspacio = tipoEspacioInput.value;
        const sistemaAudio = sistemaAudioInput.value;
        const formattedTime = formatTime12h(eventTime);
        const formattedDate = formatDisplayDate(eventDate);

        const eventDataSummary = {
            clientName,
            eventDate,
            formattedDate,
            eventTime: formattedTime,
            eventDuration,
            tipoEvento,
            guests,
            tipoEspacio,
            sistemaAudio,
            specialSong,
            clientPhone,
            clientEmail,
            eventCity,
            clientNotes
        };

        // Honeypot anti-bot silencioso
        if (hpWebsiteInput && hpWebsiteInput.value.trim() !== '') {
            mostrarPantallaExito(eventDataSummary);
            return;
        }

        // Estado de carga UI
        submitBtn.disabled = true;
        btnText.style.display = 'none';
        btnLoader.style.display = 'inline-flex';

        const payload = {
            website: hpWebsiteInput ? hpWebsiteInput.value : '',
            "Nombre del Solicitante": clientName,
            "Teléfono / WhatsApp": clientPhone,
            "Correo Electrónico": clientEmail,
            "Fecha del Evento": eventDate,
            "Horario Estimado": formattedTime,
            "Duración del Show": eventDuration,
            "Tipo de Celebración": tipoEvento,
            "Número Estimado de Personas": guests,
            "Tipo de Espacio": tipoEspacio,
            "Sistema de Sonido / Audio (PA)": sistemaAudio,
            "Canción Especial": specialSong || 'No especificada',
            "Ciudad o Recinto": eventCity || 'No especificada',
            "Notas o Comentarios": clientNotes || 'Ninguna',
            "Enviado desde": "Briefing Web Oficial Orion Live Band"
        };

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);

        try {
            const response = await fetch(GOOGLE_SCRIPT_WEBAPP_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload),
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            if (!data || data.result !== 'success') {
                throw new Error(data?.message || 'Error en respuesta del servidor');
            }

            mostrarPantallaExito(eventDataSummary);
        } catch (error) {
            console.error('Error al enviar formulario:', error);

            if (submitContainer && formErrorMsg.parentElement !== quoteForm) {
                quoteForm.insertBefore(formErrorMsg, submitContainer);
            }

            formErrorMsg.textContent = '';
            formErrorMsg.appendChild(document.createTextNode('Hubo un inconveniente al conectar con el servidor de correo.'));
            formErrorMsg.appendChild(document.createElement('br'));
            formErrorMsg.appendChild(document.createTextNode('No te preocupes, puedes enviarle este mismo resumen a Jair directamente por WhatsApp:'));
            formErrorMsg.appendChild(document.createElement('br'));
            formErrorMsg.appendChild(document.createElement('br'));

            const waLink = document.createElement('a');
            waLink.href = generarWhatsAppUrl(eventDataSummary);
            waLink.target = '_blank';
            waLink.rel = 'noopener noreferrer';
            waLink.className = 'btn btn--primary';
            waLink.style.marginTop = '0.5rem';
            waLink.style.display = 'inline-flex';
            waLink.textContent = 'Enviar Brief por WhatsApp Ahora';
            formErrorMsg.appendChild(waLink);

            formErrorMsg.style.display = 'block';
            submitBtn.disabled = false;
            btnText.style.display = 'inline-flex';
            btnLoader.style.display = 'none';
        } finally {
            clearTimeout(timeoutId);
        }
    });

    // 8. Generador de URL de WhatsApp estructurada
    function generarWhatsAppUrl(data) {
        const text = `¡Hola Jair! Acabo de completar el brief para cotizar con Orion Live Band:
• Celebración: ${data.tipoEvento}
• Fecha: ${data.formattedDate}
• Horario: ${data.eventTime}
• Duración: ${data.eventDuration}
• Invitados: ${data.guests}
• Recinto: ${data.tipoEspacio}
• Audio: ${data.sistemaAudio}
${data.eventCity ? `• Ciudad o Recinto: ${data.eventCity}\n` : ''}${data.specialSong ? `• Canción especial: ${data.specialSong}\n` : ''}• Contacto: ${data.clientName} (${data.clientPhone})

Quedo a la espera de la cotización y disponibilidad. ¡Muchas gracias!`;

        return `https://wa.me/524771797700?text=${encodeURIComponent(text)}`;
    }

    // 9. Mostrar Pantalla de Éxito (XSS-Safe DOM Rendering)
    function createSummaryItem(labelText, valueText) {
        const item = document.createElement('div');
        item.className = 'summary-item';

        const label = document.createElement('span');
        label.className = 'summary-label';
        label.textContent = labelText;

        const val = document.createElement('span');
        val.className = 'summary-value';
        val.textContent = valueText;

        item.appendChild(label);
        item.appendChild(val);
        return item;
    }

    function mostrarPantallaExito(data) {
        quoteForm.style.display = 'none';
        const intro = document.querySelector('.quote-intro');
        if (intro) intro.style.display = 'none';
        const stepper = document.querySelector('.form-stepper');
        if (stepper) stepper.style.display = 'none';
        const ticket = document.getElementById('live-ticket');
        if (ticket) ticket.style.display = 'none';
        quoteSuccess.style.display = 'block';

        if (successClientName) {
            successClientName.textContent = data.clientName;
        }

        const items = [
            createSummaryItem('Fecha:', data.formattedDate),
            createSummaryItem('Horario:', `${data.eventTime} (${data.eventDuration})`),
            createSummaryItem('Evento:', data.tipoEvento),
            createSummaryItem('Aforo:', data.guests),
            createSummaryItem('Recinto:', data.tipoEspacio),
            createSummaryItem('Audio / PA:', data.sistemaAudio)
        ];

        if (data.eventCity) {
            items.push(createSummaryItem('Ciudad / Lugar:', data.eventCity));
        }
        if (data.specialSong) {
            items.push(createSummaryItem('Canción Especial:', data.specialSong));
        }
        items.push(createSummaryItem('Contacto:', `${data.clientName} · ${data.clientPhone}`));

        summaryDetails.replaceChildren(...items);

        if (whatsappSummaryBtn) {
            whatsappSummaryBtn.href = generarWhatsAppUrl(data);
        }

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
});

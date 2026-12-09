/**
 * ORION LIVE BAND — Cotizador Privado & Generador de Propuestas
 * Lógica de Smart Paste, Estado Unificado, Cálculo 40/30/30, Exportación PDF y WhatsApp
 */

document.addEventListener('DOMContentLoaded', () => {
    const DRAFT_STORAGE_KEY = 'orion_proposal_draft';
    const DEFAULT_VALIDITY = '15 días naturales';
    const DEFAULT_REPERTOIRE = 'Repertorio personalizado para el evento (Rock en tu idioma, pop, baladas y clásicos en vivo)';
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const MESES_ES = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];

    // 1. Elementos del DOM
    const pasteInput      = document.getElementById('paste-input');
    const btnParsePaste   = document.getElementById('btn-parse-paste');
    const btnPrint        = document.getElementById('btn-print');
    const btnCopyWa       = document.getElementById('btn-copy-wa');
    const btnReset        = document.getElementById('btn-reset');
    const toast           = document.getElementById('toast');

    // Inputs de Edición
    const inputPriceTotal    = document.getElementById('input-price-total');
    const inputFolio         = document.getElementById('input-folio');
    const inputValidity      = document.getElementById('input-validity');
    const inputIssueDate     = document.getElementById('input-issue-date');
    const inputClientName    = document.getElementById('input-client-name');
    const inputCompanyName   = document.getElementById('input-company-name');
    const inputEventType     = document.getElementById('input-event-type');
    const inputEventDate     = document.getElementById('input-event-date');
    const inputEventTime     = document.getElementById('input-event-time');
    const inputEventDuration = document.getElementById('input-event-duration');
    const inputEventLocation = document.getElementById('input-event-location');
    const inputEventGuests   = document.getElementById('input-event-guests');
    const inputClientPhone   = document.getElementById('input-client-phone');
    const inputClientEmail   = document.getElementById('input-client-email');
    const inputEventNotes    = document.getElementById('input-event-notes');

    // Checklist de Servicios
    const serviceCheckboxes    = Array.from(document.querySelectorAll('#checklist-services input[type="checkbox"]'));
    const labelServiceDuration = document.getElementById('label-service-duration');
    const chkServicePa         = document.getElementById('chk-service-pa');

    // Cláusulas Inputs
    const clauseElectric     = document.getElementById('clause-electric');
    const clauseStage        = document.getElementById('clause-stage');
    const clauseLogistics    = document.getElementById('clause-logistics');
    const clauseTerms        = document.getElementById('clause-terms');

    // Capturar plantilla base para restablecimiento completo
    const DEFAULT_CLAUSES = {
        electric: clauseElectric ? clauseElectric.value : '',
        stage: clauseStage ? clauseStage.value : '',
        logistics: clauseLogistics ? clauseLogistics.value : '',
        terms: clauseTerms ? clauseTerms.value : ''
    };
    const DEFAULT_SERVICES_STATE = serviceCheckboxes.map(chk => chk.checked);

    // Documento Preview Elements
    const docFolio            = document.getElementById('doc-folio');
    const docFolioP2          = document.getElementById('doc-folio-p2');
    const docDateIssued       = document.getElementById('doc-date-issued');
    const docValidity         = document.getElementById('doc-validity');
    const docClientName       = document.getElementById('doc-client-name');
    const docCompanyName      = document.getElementById('doc-company-name');
    const docEventType        = document.getElementById('doc-event-type');
    const docEventDate        = document.getElementById('doc-event-date');
    const docEventTime        = document.getElementById('doc-event-time');
    const docEventLocation    = document.getElementById('doc-event-location');
    const docEventGuests      = document.getElementById('doc-event-guests');
    const docClientPhone      = document.getElementById('doc-client-phone');
    const docClientEmailItem  = document.getElementById('doc-client-email-item');
    const docClientEmail      = document.getElementById('doc-client-email');
    const docServicesList     = document.getElementById('doc-services-list');
    const docPriceTotal       = document.getElementById('doc-price-total');
    const docPay1Amount       = document.getElementById('doc-pay1-amount');
    const docPay2Amount       = document.getElementById('doc-pay2-amount');
    const docPay3Amount       = document.getElementById('doc-pay3-amount');
    const docTableDuration    = document.getElementById('doc-table-duration');
    const docSignClient       = document.getElementById('doc-sign-client');

    const docClauseElectric   = document.getElementById('doc-clause-electric');
    const docClauseStage      = document.getElementById('doc-clause-stage');
    const docClauseLogistics  = document.getElementById('doc-clause-logistics');
    const docClauseTerms      = document.getElementById('doc-clause-terms');

    // Displays auxiliares en panel de control (3 Pagos)
    const calcPay1Display = document.getElementById('calc-pay1-display');
    const calcPay2Display = document.getElementById('calc-pay2-display');
    const calcPay3Display = document.getElementById('calc-pay3-display');

    let toastTimer = null;

    // 2. Utilidades de Fecha, Moneda y Formato
    function getLocalISODate(date = new Date()) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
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

    function formatIssueDateDisplay(isoStr) {
        const parsed = parseStrictISODate(isoStr) || new Date();
        const day = parsed.getDate();
        const monthName = MESES_ES[parsed.getMonth()];
        const year = parsed.getFullYear();
        return `${day} de ${monthName}, ${year}`;
    }

    function buildLocalFolio(isoDateStr, labelTag) {
        const validDate = parseStrictISODate(isoDateStr);
        const ymd = (validDate ? isoDateStr : getLocalISODate()).replace(/-/g, '');
        const cleanTag = (labelTag || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
        return cleanTag ? `COT-${ymd}-${cleanTag}` : `COT-${ymd}`;
    }

    function formatCurrency(amount) {
        return new Intl.NumberFormat('es-MX', {
            style: 'currency',
            currency: 'MXN',
            maximumFractionDigits: 0
        }).format(amount) + ' MXN';
    }

    // 3. Cálculos Económicos y Servicios (Única Fuente de Verdad)
    function calculatePaymentSchedule(rawValue) {
        const parsed = Number(rawValue);
        const total = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
        const pay1 = Math.round(total * 0.40);
        const pay2 = Math.round(total * 0.30);
        const pay3 = total - (pay1 + pay2);
        return { total, pay1, pay2, pay3 };
    }

    function formatDurationService(duration) {
        const clean = (duration || '').trim();
        return clean
            ? `Show musical en vivo — ${clean}`
            : 'Show musical en vivo (duración por definir)';
    }

    function getSelectedServices() {
        const repNotes = (inputEventNotes.value || '').trim();
        const durValue = (inputEventDuration.value || '').trim();

        const selected = [];
        serviceCheckboxes.forEach(chk => {
            if (!chk.checked) return;

            if (chk.getAttribute('data-service-duration') === 'true') {
                selected.push(formatDurationService(durValue));
                return;
            }

            if (chk.getAttribute('data-service-repertoire') === 'true') {
                selected.push(
                    repNotes
                        ? `Repertorio personalizado para el evento: ${repNotes}`
                        : DEFAULT_REPERTOIRE
                );
                return;
            }

            const staticText = chk.getAttribute('data-service');
            if (staticText) selected.push(staticText);
        });

        return selected;
    }

    function getProposalState() {
        const issueIso = parseStrictISODate(inputIssueDate.value) ? inputIssueDate.value : getLocalISODate();
        const eventTime = (inputEventTime.value || '').trim();
        const eventDuration = (inputEventDuration.value || '').trim();
        const timeAndDuration = [
            eventTime,
            eventDuration ? `(${eventDuration})` : ''
        ].filter(Boolean).join(' ') || 'Por definir';

        return {
            folio: (inputFolio.value || '').trim() || buildLocalFolio(issueIso, ''),
            validity: (inputValidity.value || '').trim() || DEFAULT_VALIDITY,
            issueDateIso: issueIso,
            issueDateText: formatIssueDateDisplay(issueIso),
            clientName: (inputClientName.value || '').trim() || 'Cliente',
            companyName: (inputCompanyName.value || '').trim() || 'Particular',
            rawCompanyName: (inputCompanyName.value || '').trim(),
            eventType: (inputEventType.value || '').trim() || 'Evento Social',
            eventDate: (inputEventDate.value || '').trim() || 'Por definir',
            eventTime,
            eventDuration,
            timeAndDuration,
            eventLocation: (inputEventLocation.value || '').trim() || 'Por definir',
            eventGuests: (inputEventGuests.value || '').trim() || 'Por definir',
            clientPhone: (inputClientPhone.value || '').trim() || 'Por definir',
            clientEmail: (inputClientEmail.value || '').trim(),
            eventNotes: (inputEventNotes.value || '').trim(),
            payments: calculatePaymentSchedule(inputPriceTotal.value),
            services: getSelectedServices(),
            clauses: {
                electric: (clauseElectric.value || '').trim(),
                stage: (clauseStage.value || '').trim(),
                logistics: (clauseLogistics.value || '').trim(),
                terms: (clauseTerms.value || '').trim()
            }
        };
    }

    // 4. Renderizado Seguro en DOM (XSS-Safe)
    function createCheckIconSvg() {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2.5');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');

        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', 'M20 6 9 17l-5-5');
        svg.appendChild(path);
        return svg;
    }

    function renderServicesList(services) {
        docServicesList.textContent = '';

        if (services.length === 0) {
            const li = document.createElement('li');
            li.className = 'sheet-service-item';
            const span = document.createElement('span');
            span.textContent = 'Servicios por definir según requerimientos del evento.';
            li.appendChild(span);
            docServicesList.appendChild(li);
            return;
        }

        services.forEach(serviceText => {
            const li = document.createElement('li');
            li.className = 'sheet-service-item';
            li.appendChild(createCheckIconSvg());

            const span = document.createElement('span');
            span.textContent = serviceText;
            li.appendChild(span);

            docServicesList.appendChild(li);
        });
    }

    function renderClause(container, title, text) {
        if (!container) return;
        container.textContent = '';

        const strong = document.createElement('strong');
        strong.textContent = title + ' ';
        container.appendChild(strong);

        const lines = (text || '').split('\n');
        lines.forEach((line, idx) => {
            container.appendChild(document.createTextNode(line));
            if (idx < lines.length - 1) {
                container.appendChild(document.createElement('br'));
            }
        });
    }

    function updateEconomics(payments) {
        const totalFormatted = formatCurrency(payments.total);
        const pay1Formatted  = formatCurrency(payments.pay1);
        const pay2Formatted  = formatCurrency(payments.pay2);
        const pay3Formatted  = formatCurrency(payments.pay3);

        if (calcPay1Display) calcPay1Display.textContent = pay1Formatted;
        if (calcPay2Display) calcPay2Display.textContent = pay2Formatted;
        if (calcPay3Display) calcPay3Display.textContent = pay3Formatted;

        if (docPriceTotal) docPriceTotal.textContent = totalFormatted;
        if (docPay1Amount) docPay1Amount.textContent = pay1Formatted;
        if (docPay2Amount) docPay2Amount.textContent = pay2Formatted;
        if (docPay3Amount) docPay3Amount.textContent = pay3Formatted;
    }

    function updatePreview() {
        const state = getProposalState();
        updateEconomics(state.payments);

        // Sincronizar etiqueta dinámica de duración en el checklist del editor
        if (labelServiceDuration) {
            labelServiceDuration.textContent = formatDurationService(state.eventDuration);
        }

        docFolio.textContent       = state.folio;
        if (docFolioP2) docFolioP2.textContent = state.folio;
        if (docDateIssued) docDateIssued.textContent = 'Emisión: ' + state.issueDateText;
        docValidity.textContent    = 'Vigencia: ' + state.validity;

        docClientName.textContent    = state.clientName;
        docCompanyName.textContent   = state.companyName;
        docEventType.textContent     = state.eventType;
        docEventDate.textContent     = state.eventDate;
        docEventTime.textContent     = state.timeAndDuration;
        docEventLocation.textContent = state.eventLocation;
        docEventGuests.textContent   = state.eventGuests;
        docClientPhone.textContent   = state.clientPhone;
        docSignClient.textContent    = state.clientName;
        docTableDuration.textContent = state.eventDuration || 'Show en Vivo';

        if (docClientEmailItem && docClientEmail) {
            if (state.clientEmail) {
                docClientEmail.textContent = state.clientEmail;
                docClientEmailItem.hidden = false;
            } else {
                docClientEmail.textContent = '';
                docClientEmailItem.hidden = true;
            }
        }

        renderServicesList(state.services);

        renderClause(docClauseElectric,  '1. Requerimiento Eléctrico (Tomas 110V):', state.clauses.electric);
        renderClause(docClauseStage,     '2. Escenario y Protección:', state.clauses.stage);
        renderClause(docClauseLogistics, '3. Montaje y Pruebas:', state.clauses.logistics);
        renderClause(docClauseTerms,     '4. Políticas de Reserva y Pagos:', state.clauses.terms);

        saveDraft();
    }

    // 5. Smart Paste: Parser Tolerante (Correo Apps Script, Brief Web y WhatsApp)
    function parsePasteText() {
        const raw = pasteInput.value
            .slice(0, 10000)
            .replace(/[\u200B-\u200D\uFEFF\u202A-\u202E]/g, '')
            .trim();

        if (!raw) {
            showToast('Por favor pega primero el texto del correo o resumen.');
            return;
        }

        function extractField(pattern) {
            const match = raw.match(pattern);
            return match && match[1] ? match[1].trim() : null;
        }

        const tipoEvento      = extractField(/(?:Tipo de Evento|Tipo de Celebraci[oó]n|Celebraci[oó]n):\s*([^\n\r]+)/i);
        const fechaEvento     = extractField(/(?:Fecha del Evento|Fecha):\s*([^\n\r]+)/i);
        const horario         = extractField(/(?:Horario Estimado|Horario):\s*([^\n\r]+)/i);
        const duracion        = extractField(/(?:Duraci[oó]n Estimada|Duraci[oó]n del Show|Duraci[oó]n):\s*([^\n\r]+)/i);
        const aforo           = extractField(/(?:Aforo \/ Personas|N[uú]mero Estimado de Personas|Aforo Estimado|Invitados):\s*([^\n\r]+)/i);
        const ciudadRecinto   = extractField(/(?:Ciudad o Recinto|Lugar):\s*([^\n\r]+)/i);
        const empresaExplicit = extractField(/Empresa(?:\s*\/\s*Raz[oó]n Social)?:\s*([^\n\r]+)/i);
        const tipoRecinto     = extractField(/(?:Tipo de Recinto|Tipo de Espacio|Recinto):\s*([^\n\r]+)/i);
        const sistemaAudio    = extractField(/(?:Sistema de Sonido(?:\s*\/\s*Audio)?\s*\(PA\)|Audio \/ PA|Audio):\s*([^\n\r]+)/i);
        const cancionEspecial = extractField(/Canci[oó]n Especial:\s*([^\n\r]+)/i);
        let   nombre          = extractField(/(?:Nombre del Solicitante|Nombre):\s*([^\n\r]+)/i);
        let   telefono        = extractField(/(?:WhatsApp \/ Tel[eé]fono|Tel[eé]fono \/ WhatsApp):\s*([^\n\r]+)/i);
        let   correo          = extractField(/Correo Electr[oó]nico:\s*([^\n\r]+)/i);
        const notas           = extractField(/(?:Notas Adicionales|Notas o Comentarios):\s*([^\n\r]+)/i);
        const contactoWa      = extractField(/Contacto:\s*([^\n\r]+)/i);

        // Respaldo para formato WhatsApp: "• Contacto: Nombre (4771234567)"
        if ((!nombre || !telefono) && contactoWa) {
            const waContactMatch = contactoWa.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
            if (waContactMatch) {
                if (!nombre) nombre = waContactMatch[1].trim();
                if (!telefono) telefono = waContactMatch[2].trim();
            } else if (!nombre) {
                nombre = contactoWa;
            }
        }

        if (telefono) {
            telefono = telefono
                .replace(/\[([^\]]+)\].*/, '$1')
                .replace(/\(Abrir WhatsApp\)/gi, '')
                .replace(/[^\d\s()+-]/g, '')
                .replace(/\(\s*\)/g, '')
                .trim();
        }

        if (correo) {
            correo = correo.replace(/\[([^\]]+)\].*/, '$1').trim();
            if (!EMAIL_REGEX.test(correo)) {
                correo = null;
            }
        }

        let matchedCount = 0;

        if (nombre)   { inputClientName.value = nombre; matchedCount++; }
        if (telefono) { inputClientPhone.value = telefono; matchedCount++; }
        if (correo)   { inputClientEmail.value = correo; matchedCount++; }
        if (tipoEvento) { inputEventType.value = tipoEvento; matchedCount++; }
        if (aforo)    { inputEventGuests.value = aforo; matchedCount++; }
        if (horario)  { inputEventTime.value = horario; matchedCount++; }
        if (duracion) { inputEventDuration.value = duracion; matchedCount++; }

        // Ciudad / Empresa: no asumir que "/" indica empresa porque los usuarios escriben "Ciudad / Salón"
        if (empresaExplicit) {
            inputCompanyName.value = empresaExplicit;
            matchedCount++;
            if (ciudadRecinto) {
                inputEventLocation.value = ciudadRecinto;
                matchedCount++;
            }
        } else if (ciudadRecinto) {
            matchedCount++;
            if (ciudadRecinto.includes('\\')) {
                const parts = ciudadRecinto.split('\\');
                inputEventLocation.value = parts[0].trim();
                inputCompanyName.value   = parts.slice(1).join(' ').replace(/Empresa/i, '').trim();
            } else {
                inputEventLocation.value = ciudadRecinto;
                inputCompanyName.value   = '';
            }
        }

        // Consolidar notas + canción especial + tipo de recinto sin perder información
        const notesParts = [];
        if (notas && !/^(ninguna|no especificada)$/i.test(notas)) {
            notesParts.push(notas);
            matchedCount++;
        }
        if (cancionEspecial && !/^(ninguna|no especificada)$/i.test(cancionEspecial)) {
            notesParts.push(`Canción especial: ${cancionEspecial}`);
            matchedCount++;
        }
        if (tipoRecinto && !/^(no especificado)$/i.test(tipoRecinto)) {
            notesParts.push(`Espacio: ${tipoRecinto}`);
            matchedCount++;
        }
        if (notesParts.length > 0) {
            inputEventNotes.value = notesParts.join(' · ');
        }

        // Ajustar checkbox de Sistema PA si el brief especifica que el recinto ya cuenta con audio
        let paHint = '';
        if (sistemaAudio && chkServicePa) {
            matchedCount++;
            if (/recinto ya cuenta|tiene pa|no requiere pa|pa del recinto/i.test(sistemaAudio)) {
                chkServicePa.checked = false;
                paHint = ' (Audio PA desmarcado según brief)';
            } else if (/lleve equipo|lleva el pa|pa de orion/i.test(sistemaAudio)) {
                chkServicePa.checked = true;
            }
        }

        // Fecha del evento y generación de Folio válido
        let folioDateIso = getLocalISODate();
        if (fechaEvento) {
            matchedCount++;
            const validIso = parseStrictISODate(fechaEvento);
            if (validIso) {
                folioDateIso = fechaEvento;
                const opciones = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
                const fechaLegible = validIso.toLocaleDateString('es-MX', opciones);
                inputEventDate.value = fechaLegible.charAt(0).toUpperCase() + fechaLegible.slice(1);
            } else {
                inputEventDate.value = fechaEvento;
            }
        }

        if (matchedCount === 0) {
            showToast('No se reconocieron campos del brief en el texto pegado.');
            return;
        }

        inputIssueDate.value = getLocalISODate();
        const folioTag = inputCompanyName.value || inputClientName.value || 'CLIENTE';
        inputFolio.value = buildLocalFolio(folioDateIso, folioTag);

        updatePreview();
        showToast(`Propuesta autocompletada (${matchedCount} datos)${paHint}.`);
    }

    // 6. Generador de Mensaje Ejecutivo para WhatsApp (Sincronizado con el PDF)
    function copyTextWithFallback(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
        }
        return legacyCopy(text);
    }

    function legacyCopy(text) {
        return new Promise((resolve, reject) => {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            try {
                const ok = document.execCommand('copy');
                document.body.removeChild(ta);
                if (ok) resolve();
                else reject(new Error('execCommand copy failed'));
            } catch (err) {
                document.body.removeChild(ta);
                reject(err);
            }
        });
    }

    function generateWhatsAppMessage() {
        const state = getProposalState();
        const totalFormatted = formatCurrency(state.payments.total);
        const pay1Formatted  = formatCurrency(state.payments.pay1);
        const pay2Formatted  = formatCurrency(state.payments.pay2);
        const pay3Formatted  = formatCurrency(state.payments.pay3);

        const greetingName = (inputClientName.value || '').trim() || 'amigo';
        const salutation = state.rawCompanyName
            ? `¡Hola ${greetingName}! Un gusto saludarte a ti y al equipo de ${state.rawCompanyName}.`
            : `¡Hola ${greetingName}! Un gusto saludarte.`;

        const servicesBullets = state.services.length > 0
            ? state.services.map(item => `• ${item}`).join('\n')
            : '• Presentación musical en vivo de Orion Live Band (alcance por definir)';

        const riderLines = [];
        if (state.clauses.electric) riderLines.push(`• *Energía:* ${state.clauses.electric.replace(/\n+/g, ' ')}`);
        if (state.clauses.stage)    riderLines.push(`• *Escenario:* ${state.clauses.stage.replace(/\n+/g, ' ')}`);
        if (state.clauses.logistics)riderLines.push(`• *Logística:* ${state.clauses.logistics.replace(/\n+/g, ' ')}`);

        const msg = `${salutation}
Te comparto con mucho gusto la propuesta formal para tu evento con *Orion Live Band*:

📄 *Folio:* ${state.folio} · *Emisión:* ${state.issueDateText} · *Vigencia:* ${state.validity}
📅 *Fecha:* ${state.eventDate}
⏰ *Horario y duración:* ${state.timeAndDuration}
📍 *Lugar:* ${state.eventLocation}
👥 *Aforo estimado:* ${state.eventGuests}
🎉 *Celebración:* ${state.eventType}

🎸 *La experiencia de Orion Live Band incluye:*
${servicesBullets}

💰 *Inversión y Esquema de Pagos:*
• *Costo Total:* ${totalFormatted}
• *1er Pago (40% - Reserva y Agenda):* ${pay1Formatted} (para apartar y asegurar la fecha)
• *2do Pago (30% - Intermedio):* ${pay2Formatted} (a liquidarse 1 semana antes del evento)
• *3er Pago (30% - Saldo Final):* ${pay3Formatted} (el día del evento al término del soundcheck)

⚡ *Requerimientos Técnicos (Rider):*
${riderLines.join('\n')}

📄 _(Te adjunto también el documento formal en PDF con el desglose y las firmas)._

Quedamos a tus órdenes para afinar cualquier detalle y asegurar la fecha en nuestra agenda.`;

        copyTextWithFallback(msg).then(() => {
            showToast('Mensaje para WhatsApp copiado al portapapeles.');
        }).catch(err => {
            console.error('Error al copiar:', err);
            showToast('No se pudo copiar automáticamente. Verifica permisos del navegador.');
        });
    }

    // 7. Persistencia Local (LocalStorage con validación de esquema)
    function saveDraft() {
        const draft = {
            priceTotal:      inputPriceTotal.value,
            folio:           inputFolio.value,
            validity:        inputValidity.value,
            issueDate:       inputIssueDate.value,
            clientName:      inputClientName.value,
            companyName:     inputCompanyName.value,
            eventType:       inputEventType.value,
            eventDate:       inputEventDate.value,
            eventTime:       inputEventTime.value,
            eventDuration:   inputEventDuration.value,
            eventLocation:   inputEventLocation.value,
            eventGuests:     inputEventGuests.value,
            clientPhone:     inputClientPhone.value,
            clientEmail:     inputClientEmail.value,
            eventNotes:      inputEventNotes.value,
            clauseElectric:  clauseElectric.value,
            clauseStage:     clauseStage.value,
            clauseLogistics: clauseLogistics.value,
            clauseTerms:     clauseTerms.value,
            servicesChecked: serviceCheckboxes.map(chk => chk.checked)
        };
        try {
            localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        } catch (e) {
            console.warn('No se pudo guardar borrador local:', e);
        }
    }

    function loadDraft() {
        // Fecha de emisión por defecto: hoy en hora local
        if (inputIssueDate) {
            inputIssueDate.value = getLocalISODate();
        }
        if (!inputFolio.value) {
            inputFolio.value = buildLocalFolio(getLocalISODate(), '');
        }

        try {
            const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
            if (!saved) return;

            const draft = JSON.parse(saved);
            if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
                localStorage.removeItem(DRAFT_STORAGE_KEY);
                return;
            }

            const assignString = (inputEl, val) => {
                if (inputEl && typeof val === 'string') {
                    inputEl.value = val;
                }
            };

            assignString(inputPriceTotal,    draft.priceTotal);
            assignString(inputFolio,         draft.folio);
            assignString(inputValidity,      draft.validity);
            if (typeof draft.issueDate === 'string' && parseStrictISODate(draft.issueDate)) {
                inputIssueDate.value = draft.issueDate;
            }
            assignString(inputClientName,    draft.clientName);
            assignString(inputCompanyName,   draft.companyName);
            assignString(inputEventType,     draft.eventType);
            assignString(inputEventDate,     draft.eventDate);
            assignString(inputEventTime,     draft.eventTime);
            assignString(inputEventDuration, draft.eventDuration);
            assignString(inputEventLocation, draft.eventLocation);
            assignString(inputEventGuests,   draft.eventGuests);
            assignString(inputClientPhone,   draft.clientPhone);
            assignString(inputClientEmail,   draft.clientEmail);
            assignString(inputEventNotes,    draft.eventNotes);
            assignString(clauseElectric,     draft.clauseElectric);
            assignString(clauseStage,        draft.clauseStage);
            assignString(clauseLogistics,    draft.clauseLogistics);
            assignString(clauseTerms,        draft.clauseTerms);

            if (Array.isArray(draft.servicesChecked)) {
                serviceCheckboxes.forEach((chk, idx) => {
                    if (typeof draft.servicesChecked[idx] === 'boolean') {
                        chk.checked = draft.servicesChecked[idx];
                    }
                });
            }
        } catch (e) {
            console.warn('Borrador local corrupto, restaurando estado limpio:', e);
            try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (_) {}
        }
    }

    // 8. Toast Helper
    function showToast(message) {
        if (!toast) return;
        clearTimeout(toastTimer);
        toast.textContent = message;
        toast.classList.add('show');
        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, 3200);
    }

    // 9. Event Listeners
    const allInputs = document.querySelectorAll('.admin-input, .admin-textarea');
    allInputs.forEach(inp => {
        inp.addEventListener('input', updatePreview);
        if (inp.type === 'date') {
            inp.addEventListener('change', updatePreview);
        }
    });

    serviceCheckboxes.forEach(chk => {
        chk.addEventListener('change', updatePreview);
    });

    btnParsePaste.addEventListener('click', parsePasteText);
    btnPrint.addEventListener('click', () => window.print());
    btnCopyWa.addEventListener('click', generateWhatsAppMessage);

    btnReset.addEventListener('click', () => {
        if (!confirm('¿Deseas limpiar el formulario para una nueva cotización?')) return;

        try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (_) {}

        const todayIso = getLocalISODate();
        pasteInput.value         = '';
        inputPriceTotal.value    = '';
        inputFolio.value         = buildLocalFolio(todayIso, '');
        inputValidity.value      = DEFAULT_VALIDITY;
        inputIssueDate.value     = todayIso;
        inputClientName.value    = '';
        inputCompanyName.value   = '';
        inputEventType.value     = '';
        inputEventDate.value     = '';
        inputEventTime.value     = '';
        inputEventDuration.value = '';
        inputEventLocation.value = '';
        inputEventGuests.value   = '';
        inputClientPhone.value   = '';
        inputClientEmail.value   = '';
        inputEventNotes.value    = '';

        clauseElectric.value     = DEFAULT_CLAUSES.electric;
        clauseStage.value        = DEFAULT_CLAUSES.stage;
        clauseLogistics.value    = DEFAULT_CLAUSES.logistics;
        clauseTerms.value        = DEFAULT_CLAUSES.terms;

        serviceCheckboxes.forEach((chk, idx) => {
            chk.checked = DEFAULT_SERVICES_STATE[idx] ?? true;
        });

        updatePreview();
        showToast('Formulario restablecido.');
    });

    // Inicialización
    loadDraft();
    updatePreview();
});

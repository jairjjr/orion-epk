/**
 * ========================================================================
 * ORION LIVE BAND — Google Apps Script Webhook (Envío de Cotizaciones)
 * ========================================================================
 * Este script corre de forma gratuita en tu propia cuenta de Google (Gmail).
 * Recibe el brief de la web y te envía un correo formal con diseño estelar.
 *
 * PASOS PARA ACTIVARLO / ACTUALIZARLO (Toma menos de 2 minutos):
 * 1. Entra a: https://script.google.com/ con tu cuenta jairjjr@gmail.com
 * 2. Abre tu proyecto "Orion Cotizador Backend" (o clic en "Nuevo proyecto").
 * 3. Borra el código anterior y pega TODO este archivo.
 * 4. Clic en "Implementar" > "Administrar implementaciones" (o "Nueva implementación").
 * 5. En Aplicación web configura:
 *    - Ejecutar como: Yo (jairjjr@gmail.com)
 *    - Quién tiene acceso: Cualquier usuario (Anyone)
 * 6. Copia la "URL de la aplicación web" (/exec) y verifica que coincida con
 *    GOOGLE_SCRIPT_WEBAPP_URL en js/cotizador.js.
 * ========================================================================
 */

var MAX_PAYLOAD_LENGTH = 16384;
var EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

function escapeHtml(str) {
  return String(str === undefined || str === null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanSingleLine(val, fallback, maxLen) {
  var text = String(val === undefined || val === null ? "" : val)
    .replace(/[\r\n]+/g, " ")
    .trim();
  if (!text) return fallback;
  return maxLen ? text.slice(0, maxLen) : text;
}

function normalizeWhatsAppDigits(phoneStr) {
  var digits = String(phoneStr || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) return "52" + digits;
  if (digits.length >= 12 && digits.length <= 13 && digits.indexOf("52") === 0) return digits;
  if (digits.length >= 10) return digits;
  return "";
}

function isDuplicateSubmission(email, eventDate) {
  try {
    var cache = CacheService.getScriptCache();
    var key = "quote_" + Utilities.base64EncodeWebSafe(email + "|" + eventDate).slice(0, 64);
    if (cache.get(key)) return true;
    cache.put(key, "1", 60);
  } catch (cacheErr) {
    console.warn("CacheService no disponible:", cacheErr);
  }
  return false;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var data = {};
    if (e && e.postData && e.postData.contents) {
      if (e.postData.contents.length > MAX_PAYLOAD_LENGTH) {
        return jsonResponse({ result: "error", message: "Solicitud demasiado grande." });
      }
      var parsed = JSON.parse(e.postData.contents);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return jsonResponse({ result: "error", message: "Formato de solicitud inválido." });
      }
      data = parsed;
    } else if (e && e.parameter) {
      data = e.parameter;
    } else {
      return jsonResponse({ result: "error", message: "Datos vacíos." });
    }

    // Honeypot anti-bot silencioso
    if (data.website && String(data.website).trim() !== "") {
      return jsonResponse({ result: "success", message: "Cotización enviada con éxito" });
    }

    var clientName    = cleanSingleLine(data["Nombre del Solicitante"] || data.nombre, "Cliente", 120);
    var clientPhone   = cleanSingleLine(data["Teléfono / WhatsApp"] || data.telefono, "No especificado", 30);
    var rawEmail      = cleanSingleLine(data["Correo Electrónico"] || data.email, "", 160);
    var isValidEmail  = EMAIL_REGEX.test(rawEmail);
    var clientEmail   = isValidEmail ? rawEmail : "No especificado";

    var eventDate     = cleanSingleLine(data["Fecha del Evento"] || data.fecha_evento, "Por definir", 40);
    var eventTime     = cleanSingleLine(data["Horario Estimado"] || data.horario_evento, "Por definir", 30);
    var eventDuration = cleanSingleLine(data["Duración del Show"] || data.duracion_servicio, "Por definir", 80);
    var eventType     = cleanSingleLine(data["Tipo de Celebración"] || data.tipo_evento, "Evento", 80);
    var guests        = cleanSingleLine(data["Número Estimado de Personas"] || data.numero_personas, "No especificado", 60);
    var space         = cleanSingleLine(data["Tipo de Espacio"] || data.tipo_espacio, "No especificado", 80);
    var audio         = cleanSingleLine(data["Sistema de Sonido / Audio (PA)"] || data.sistema_audio, "No especificado", 100);
    var specialSong   = cleanSingleLine(data["Canción Especial"] || data.cancion_especial, "Ninguna", 160);
    var city          = cleanSingleLine(data["Ciudad o Recinto"] || data.ciudad_recinto, "No especificada", 180);
    var notes         = String(data["Notas o Comentarios"] || data.notas || "Ninguna").trim().slice(0, 1200) || "Ninguna";

    if (isValidEmail && isDuplicateSubmission(rawEmail.toLowerCase(), eventDate)) {
      return jsonResponse({ result: "success", message: "Cotización recibida previamente" });
    }

    var waDigits = normalizeWhatsAppDigits(clientPhone);
    var phoneHtml = waDigits
      ? "<a href='https://wa.me/" + waDigits + "' style='color:#25D366; text-decoration:none; font-weight:bold;'>" + escapeHtml(clientPhone) + " (Abrir WhatsApp)</a>"
      : "<span style='color:#FFFFFF; font-weight:bold;'>" + escapeHtml(clientPhone) + "</span>";

    var emailHtml = isValidEmail
      ? "<a href='mailto:" + escapeHtml(rawEmail) + "' style='color:#79C0FF; text-decoration:none;'>" + escapeHtml(rawEmail) + "</a>"
      : "<span style='color:#C5D1DE;'>" + escapeHtml(clientEmail) + "</span>";

    var myEmail = "jairjjr@gmail.com";
    var subject = ("✨ [Nueva Cotización Orión] " + eventType + " (" + eventDate + ") - " + clientName)
      .replace(/[\r\n]+/g, " ")
      .slice(0, 180);

    var htmlBody = "" +
      "<div style='background-color:#030508; color:#C5D1DE; font-family:Helvetica, Arial, sans-serif; padding:30px 20px; max-width:620px; margin:0 auto; border-radius:12px; border:1px solid #1F334D;'>" +
        "<div style='text-align:center; padding-bottom:20px; border-bottom:1px solid #1F334D;'>" +
          "<h1 style='color:#FFFFFF; margin:0; font-size:24px; letter-spacing:2px;'>ORION LIVE BAND</h1>" +
          "<p style='color:#79C0FF; margin:5px 0 0 0; font-size:13px; text-transform:uppercase; letter-spacing:1px;'>Nueva Solicitud de Cotización Recibida</p>" +
        "</div>" +

        "<div style='padding:25px 0;'>" +
          "<h2 style='color:#FFFFFF; font-size:18px; margin-top:0;'>Detalles de la Celebración</h2>" +
          "<table style='width:100%; border-collapse:collapse; font-size:14px;'>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394; width:40%;'>Tipo de Evento:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF; font-weight:bold;'>" + escapeHtml(eventType) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Fecha del Evento:</td>" +
              "<td style='padding:10px 0; color:#79C0FF; font-weight:bold;'>" + escapeHtml(eventDate) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Horario Estimado:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF;'>" + escapeHtml(eventTime) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Duración Estimada:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF; font-weight:bold;'>" + escapeHtml(eventDuration) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Aforo / Personas:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF;'>" + escapeHtml(guests) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Tipo de Recinto:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF;'>" + escapeHtml(space) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Sistema de Sonido (PA):</td>" +
              "<td style='padding:10px 0; color:#FFFFFF;'>" + escapeHtml(audio) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Canción Especial:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF; font-style:italic;'>" + escapeHtml(specialSong) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:10px 0; color:#748394;'>Ciudad o Recinto:</td>" +
              "<td style='padding:10px 0; color:#FFFFFF;'>" + escapeHtml(city) + "</td>" +
            "</tr>" +
          "</table>" +

          "<h2 style='color:#FFFFFF; font-size:18px; margin:25px 0 10px 0;'>Datos del Cliente</h2>" +
          "<table style='width:100%; border-collapse:collapse; font-size:14px;'>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:8px 0; color:#748394; width:40%;'>Nombre:</td>" +
              "<td style='padding:8px 0; color:#FFFFFF; font-weight:bold;'>" + escapeHtml(clientName) + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:8px 0; color:#748394;'>WhatsApp / Teléfono:</td>" +
              "<td style='padding:8px 0;'>" + phoneHtml + "</td>" +
            "</tr>" +
            "<tr style='border-bottom:1px solid #0F1B2B;'>" +
              "<td style='padding:8px 0; color:#748394;'>Correo Electrónico:</td>" +
              "<td style='padding:8px 0;'>" + emailHtml + "</td>" +
            "</tr>" +
            "<tr>" +
              "<td style='padding:8px 0; color:#748394;'>Notas Adicionales:</td>" +
              "<td style='padding:8px 0; color:#C5D1DE;'>" + escapeHtml(notes).replace(/\n/g, "<br>") + "</td>" +
            "</tr>" +
          "</table>" +
        "</div>" +

        "<div style='text-align:center; padding-top:20px; border-top:1px solid #1F334D; font-size:12px; color:#5A6978;'>" +
          "Enviado desde el Briefing Web Oficial de Orion Live Band.<br>Responde directo a este correo para contactar al cliente." +
        "</div>" +
      "</div>";

    var mailOptions = { htmlBody: htmlBody };
    if (isValidEmail) {
      mailOptions.replyTo = rawEmail;
    }

    GmailApp.sendEmail(myEmail, subject, "Se ha recibido una nueva cotización de " + clientName, mailOptions);

    return jsonResponse({
      result: "success",
      message: "Cotización enviada con éxito"
    });
  } catch (error) {
    console.error("Error procesando cotización:", error);
    return jsonResponse({
      result: "error",
      message: "No fue posible procesar la solicitud."
    });
  }
}

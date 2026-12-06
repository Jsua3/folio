package folio.correo;

import jakarta.mail.internet.MimeMessage;
import liquid.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

/** Envío de cotizaciones por correo con PDF adjunto — Mailpit en local (§9.2.3; D-106). */
@Service
public class CorreoService {

    private final JavaMailSender sender;
    private final String remitente;

    public CorreoService(JavaMailSender sender,
                         @Value("${app.mail-from:comercial@cumbre.demo}") String remitente) {
        this.sender = sender;
        this.remitente = remitente;
    }

    public void enviarConAdjunto(String para, String asunto, String cuerpo,
                                 String nombreAdjunto, byte[] adjunto) {
        try {
            MimeMessage mensaje = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mensaje, true, "UTF-8");
            helper.setFrom(remitente);
            helper.setTo(para);
            helper.setSubject(asunto);
            helper.setText(cuerpo, false);
            helper.addAttachment(nombreAdjunto, new ByteArrayResource(adjunto), "application/pdf");
            sender.send(mensaje);
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "correo-fallido",
                    "No se pudo enviar el correo. Verifica el servidor de correo e inténtalo de nuevo");
        }
    }
}

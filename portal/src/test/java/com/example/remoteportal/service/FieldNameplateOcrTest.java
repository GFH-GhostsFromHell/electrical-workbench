package com.example.remoteportal.service;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Assumptions;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.util.Base64;
import javax.imageio.ImageIO;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
class FieldNameplateOcrTest {
 @Test void rejectsInvalidAndOversizeInputs(){assertThrows(ResponseStatusException.class,()->FieldNameplateOcr.decode("not image"));assertThrows(ResponseStatusException.class,()->FieldNameplateOcr.decode("a".repeat(2800001)));}
 @Test void readsSyntheticNameplateLocally() throws Exception{
  var image=new BufferedImage(900,300,BufferedImage.TYPE_INT_RGB);var g=image.createGraphics();g.setColor(Color.WHITE);g.fillRect(0,0,900,300);g.setColor(Color.BLACK);g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,48));g.drawString("50 HP",30,70);g.drawString("VOLTAGE: 575",30,145);g.drawString("FLA: 52",30,220);g.dispose();
  var out=new ByteArrayOutputStream();ImageIO.write(image,"png",out);var decoded=FieldNameplateOcr.decode(Base64.getEncoder().encodeToString(out.toByteArray()));assertEquals(900,decoded.getWidth());
  Assumptions.assumeTrue("true".equals(System.getenv("EWB_TEST_LOCAL_OCR")));
  String text=FieldNameplateOcr.recognize(decoded).toUpperCase(java.util.Locale.ROOT);assertTrue(text.contains("50 HP"));assertTrue(text.contains("575"));
 }
}

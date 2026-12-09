package com.example.remoteportal.service;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Local-only OCR. Never treat the result as a verified equipment rating. */
public final class FieldNameplateOcr {
  private FieldNameplateOcr(){}
  private static ResponseStatusException bad(String message){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
  public static BufferedImage decode(String encoded){
    if(encoded==null||encoded.length()>2800000)throw bad("Image must be under 2 MB");
    byte[] bytes;try{bytes=Base64.getDecoder().decode(encoded);}catch(IllegalArgumentException ex){throw bad("Invalid image encoding");}
    if(bytes.length<8||bytes.length>2000000)throw bad("Image must be under 2 MB");
    boolean png=Arrays.equals(Arrays.copyOf(bytes,8),new byte[]{(byte)137,80,78,71,13,10,26,10});
    boolean jpeg=(bytes[0]&255)==255&&(bytes[1]&255)==216&&(bytes[2]&255)==255;
    if(!png&&!jpeg)throw bad("Use JPEG or PNG");
    try(var stream=new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))){
      Iterator<ImageReader> readers=ImageIO.getImageReaders(stream);if(!readers.hasNext())throw bad("Unreadable image");
      ImageReader reader=readers.next();
      try{reader.setInput(stream,true,true);String format=reader.getFormatName().toLowerCase(Locale.ROOT);if(!Set.of("jpeg","png").contains(format))throw bad("Use JPEG or PNG");int width=reader.getWidth(0),height=reader.getHeight(0);if(width<1||height<1||width>4096||height>4096||(long)width*height>8000000L)throw bad("Image dimensions exceed OCR limit");return reader.read(0);}
      finally{reader.dispose();}
    }catch(IOException e){throw bad("Unreadable image");}
  }
  public static String recognize(BufferedImage image){
    Path dir=null;Process process=null;
    try{
      dir=Files.createTempDirectory("ewb-nameplate-");Path input=dir.resolve("normalized.png"),output=dir.resolve("result.txt");
      // Re-encode rather than passing the original file to the OCR executable.
      if(!ImageIO.write(image,"png",input.toFile()))throw new IOException("PNG writer unavailable");
      process=new ProcessBuilder("tesseract",input.toString(),dir.resolve("result").toString(),"-l","eng","--psm","6").redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD).start();
      if(!process.waitFor(15,TimeUnit.SECONDS)){process.destroyForcibly();process.waitFor(2,TimeUnit.SECONDS);throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"OCR timed out");}
      if(process.exitValue()!=0||!Files.isRegularFile(output)||Files.size(output)>24000)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"OCR did not produce bounded text");
      String text=Files.readString(output,StandardCharsets.UTF_8).strip();return text.length()>6000?text.substring(0,6000):text;
    }catch(InterruptedException e){Thread.currentThread().interrupt();throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"OCR interrupted");}
    catch(IOException e){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Local OCR unavailable");}
    finally{if(process!=null&&process.isAlive())process.destroyForcibly();if(dir!=null)try(var files=Files.list(dir)){for(Path p:files.toList())Files.deleteIfExists(p);}catch(IOException ignored){}finally{try{Files.deleteIfExists(dir);}catch(IOException ignored){}}}
  }
}
